import { $,icon,make,thumbnail } from './ui'
import './studio.css'
import {catalog,kind,clock,originals} from './catalog'
import { put } from '@vercel/blob/client'

let auth='',busy=false,local=''
const gate=$('#gate'),editor=$('#editor'),file=$('#file'),video=$('video'),slider=$('#frame'),status=$('#upload-message')
const feedback=$('#feedback'),progress=$('progress'),submit=$('#publish')
async function call(action,args={}){
 const result=await fetch('/api/gallery',{method:'POST',headers:{'Authorization':'Bearer '+auth,'Content-Type':'application/json'},body:JSON.stringify({action,...args})})
 if(!(result.headers.get('content-type')||'').includes('json'))throw Error('Студия требует серверную функцию Vercel. Проверь каталог api в проекте.')
 const data=await result.json()
 if(!result.ok)throw Error(data.error||'Не удалось обновить данные.')
 return data
}
function button(label,symbol,fn){
 const btn=make('button',null,'circle')
 btn.title=label;btn.setAttribute('aria-label',label)
 btn.append(icon(symbol));btn.onclick=fn;return btn
}
function draw(state){
 const {items,slides}=catalog(state,true)
 $('#records').replaceChildren(...items.map(v=>{
  const row=make('article')
  const info=make('div')
  info.append(make('strong',v.title),make('p',[kind[v.type],clock(v.duration),v.hidden?'Скрыто':slides[0]?.id===v.id?'На обложке':'В галерее'].join(' · '),'note'))
  const controls=make('div',null,'row-buttons')
  async function change(action){
   if(busy)return
   if(action==='delete'&&!confirm('Удалить «'+v.title+'» вместе с видео и обложкой?'))return
   busy=true;feedback.textContent='Сохранение…'
   try{
    const next=await call(action,{id:v.id,hidden:!v.hidden})
    draw(next);feedback.textContent=next.warning||'Подборка обновлена.'
   }catch(e){feedback.textContent=e.message}
   finally{busy=false}
  }
  if(!v.hidden&&slides[0]?.id!==v.id)controls.append(button('На первый экран','star',()=>change('feature')))
  controls.append(button(v.hidden?'Показать':'Скрыть',v.hidden?'eye':'hide',()=>change('visibility')))
  if(!originals.some(o=>o.id===v.id))controls.append(button('Удалить','trash',()=>change('delete')))
  row.append(thumbnail(v),info,controls)
  return row
 }))
}
gate.onsubmit=async e=>{
 e.preventDefault()
 const msg=$('#login-message')
 msg.textContent=''
 const password=$('#password')
 auth=btoa(String.fromCharCode(...new TextEncoder().encode(password.value)))
 gate.querySelector('button').disabled=true
 try{
  const state=await call('open')
  gate.hidden=true;$('#desk').hidden=false;$('#logout').hidden=false
  draw(state);password.value=''
 }catch(e){auth='';msg.textContent=e.message}
 finally{gate.querySelector('button').disabled=false}
}
$('#logout').onclick=()=>{if(!busy){auth='';location.reload()}}
function clearVideo(){
 video.removeAttribute('src');video.load()
 if(local)URL.revokeObjectURL(local)
 local='';$('#preview').hidden=true;submit.disabled=true
}
function closeForm(){
 clearVideo();editor.reset();editor.hidden=true;$('#add').hidden=false
 status.textContent='';progress.hidden=true
}
$('#add').onclick=()=>{editor.hidden=false;$('#add').hidden=true;feedback.textContent='';file.focus()}
$('#cancel').onclick=()=>{if(!busy)closeForm()}
function valid(f){return f&&f.size>0&&f.size<=2*1024**3&&/\.(mp4|webm)$/i.test(f.name)}
file.onchange=()=>{
 clearVideo();status.textContent=''
 const f=file.files[0]
 if(!valid(f)){status.textContent='Выбери MP4 или WebM до 2 ГБ.';return}
 $('#title').value=f.name.replace(/\.[^.]+$/,'').replaceAll('_',' ').slice(0,44)
 local=URL.createObjectURL(f);video.src=local
}
video.onerror=()=>{if(local){status.textContent='Не удалось прочитать файл. Попробуй MP4 с видео H.264 и звуком AAC.';submit.disabled=true}}
video.onloadedmetadata=()=>{
 if(!isFinite(video.duration)||!video.videoWidth||video.duration>86400){status.textContent='Нужен видеофайл с известной длительностью до 24 часов.';return}
 $('#preview').hidden=false
 slider.max=Math.max(0,video.duration-.08);slider.value=Math.min(1,video.duration*.16)
 video.currentTime=Number(slider.value)
}
video.onloadeddata=video.onseeked=()=>{if(!busy&&local&&!$('#preview').hidden)submit.disabled=false}
slider.oninput=()=>{submit.disabled=true;video.currentTime=Number(slider.value)}
function getCover(){
 const c=document.createElement('canvas')
 const ratio=Math.min(1,1800/Math.max(video.videoWidth,video.videoHeight))
 c.width=Math.round(video.videoWidth*ratio);c.height=Math.round(video.videoHeight*ratio)
 c.getContext('2d').drawImage(video,0,0,c.width,c.height)
 return new Promise((resolve,reject)=>c.toBlob(p=>p?resolve(p):reject(Error('Выбери другой кадр.')),'image/jpeg',.9))
}
editor.onsubmit=async ev=>{
 ev.preventDefault()
 const f=file.files[0]
 if(busy||!valid(f)||video.readyState<2||video.seeking)return
 const ext=f.name.split('.').pop().toLowerCase()
 const title=$('#title').value.trim()
 if(!title){status.textContent='Укажи название.';return}
 busy=true;feedback.textContent=''
 const meta={title,ext,car:$('#car').value.trim(),duration:Math.max(1,Math.round(video.duration)),type:$('#genre').value,featured:$('#pin').checked}
 const fields=editor.querySelectorAll('input,button,select')
 fields.forEach(x=>x.disabled=true)
 progress.value=0;progress.hidden=false;status.textContent='Подготовка обложки…'
 let ticket,committing=false
 try{
  const image=await getCover()
  ticket=await call('prepare',{size:f.size,ext})
  await put(ticket.poster.pathname,image,{access:'public',contentType:'image/jpeg',token:ticket.poster.token})
  status.textContent='Загрузка…'
  await put(ticket.video.pathname,f,{access:'public',token:ticket.video.token,contentType:'video/'+ext,multipart:f.size>8*1024*1024,onUploadProgress:({percentage})=>{
    progress.value=percentage;status.textContent='Загрузка видео · '+Math.floor(percentage)+'%'
  }})
  status.textContent='Публикация…'
  committing=true
  const state=await call('publish',{...meta,id:ticket.id})
  draw(state);closeForm()
  feedback.textContent='Видео опубликовано. '
  const a=make('a','Открыть «'+title+'»');a.href='/?v='+ticket.id;feedback.append(a)
 }catch(error){
  status.textContent=committing?'Проверь галерею перед повторной загрузкой. '+error.message:
   ticket?'Не удалось загрузить файл. Проверь интернет и свободное место в Blob.':error.message
  progress.hidden=true
  if(ticket&&!committing)await call('discard',{id:ticket.id,ext}).catch(()=>{})
 }finally{
  busy=false;fields.forEach(x=>x.disabled=false)
  submit.disabled=!local
 }
}
window.addEventListener('beforeunload',e=>{if(busy){e.preventDefault();e.returnValue=true}})
