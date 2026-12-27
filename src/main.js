import {$,icon,make,thumbnail} from './ui'
import {catalog,kind,clock} from './catalog'
const player=$('#player'), hero=$('#hero'), video=$('video')
let items=[],slides=[],index=0,filter='all',active,toastTimer
const urlFor=id=>location.origin+'/'+(id?'?v='+encodeURIComponent(id):'')
function notify(message) {
  clearTimeout(toastTimer)
  const toast=$('#toast')
  ;(document.querySelector('dialog[open]')||document.body).append(toast)
  toast.textContent=message
  toast.classList.add('visible')
  toastTimer=setTimeout(()=>{toast.classList.remove('visible'); document.body.append(toast)},2200)
}
async function share(id) {
 const url=urlFor(id)
 try {
   await navigator.clipboard.writeText(url)
   notify(id?'Ссылка на видео скопирована':'Ссылка на сайт скопирована')
 }catch{
   const box=$('#manual')
   const field=box.querySelector('input')
   field.value=url;box.showModal();field.select()
 }
}
$('#site-share').onclick=()=>share()
$('#movie-share').onclick=()=>share(active.id)
$('#about-open').onclick=()=>$('#about').showModal()
document.querySelectorAll('dialog').forEach(box=>{
 box.querySelectorAll('.close').forEach(btn=>btn.onclick=()=>box.close())
 box.addEventListener('click',ev=>{
   if(ev.target!==box)return
   const r=box.getBoundingClientRect()
   if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom) box.close()
 })
})
function show(n) {
 if(!slides.length&&$('#watch').disabled)return
 hero.hidden=!slides.length
 if(!slides.length)return
 index=(n+slides.length)%slides.length
 const v=slides[index]
 const image=$('#poster')
 if(image.getAttribute('src')!==v.poster)image.src=v.poster
 hero.dataset.slide=v.id
 $('#title').textContent=v.title
 $('#title').classList.toggle('long',v.title.length>8)
 $('#title').classList.toggle('longer',v.title.length>16)
 $('#car').textContent=v.car||kind[v.type]
 $('#runtime').textContent=kind[v.type]+'   ·   '+clock(v.duration)
 $('#watch').onclick=()=>watch(v)
 $('.slide-nav').hidden=slides.length<2
 $('#steps').replaceChildren(...slides.map((item,i)=>{
   const btn=make('button')
   btn.setAttribute('aria-label','Показать '+item.title)
   btn.setAttribute('aria-pressed',i===index)
   btn.onclick=()=>show(i)
   return btn
 }))
}
$('#prev').onclick=()=>show(index-1)
$('#next').onclick=()=>show(index+1)
let swipe
hero.addEventListener('touchstart',ev=>swipe=ev.changedTouches[0],{passive:true})
hero.addEventListener('touchend',ev=>{
 if(!swipe)return
 const delta=ev.changedTouches[0].clientX-swipe.clientX
 if(Math.abs(delta)>55 && Math.abs(ev.changedTouches[0].clientY-swipe.clientY)<50)show(index+(delta>0?-1:1))
 swipe=null
},{passive:true})
function render() {
 const selected=items.filter(v=>filter==='all'||v.type===filter)
 $('#grid').replaceChildren(...selected.map(v=>{
  const item=make('button',undefined,'movie')
  const cover=make('div',undefined,'thumb')
  const play=make('span',undefined,'play-small');play.append(icon('play'))
  cover.append(thumbnail(v),play,make('span',clock(v.duration),'badge'))
  item.append(cover,make('strong',v.title),make('span',v.car||kind[v.type],'note'))
  item.onclick=()=>watch(v)
  return item
 }))
 if(!selected.length)$('#grid').append(make('p','Здесь пока нет видео.','note'))
 $('#filters').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.type===filter))
}
$('#filters').onclick=e=>{
 const type=e.target.closest('button')?.dataset.type
 if(type){filter=type;render()}
}
function watch(v,fromLink=false) {
 if(!v)return
 const list=items.filter(x=>filter==='all'||x.type===filter)
 const rotation=list.includes(v)?list:items
 const next=rotation[(rotation.findIndex(x=>x.id===v.id)+1)%rotation.length]
 active=v
 if(!fromLink){
   if(player.open)history.replaceState(history.state,'',urlFor(v.id))
   else history.pushState({player:true},'',urlFor(v.id))
 }
 $('#movie-title').textContent=v.title
 $('#movie-car').textContent=[v.car,kind[v.type],clock(v.duration)].filter(Boolean).join(' · ')
 $('#skip').hidden=!next||next.id===v.id
 $('#skip span').textContent='Далее · '+(next?.title||'')
 $('#skip').onclick=()=>watch(next)
 $('#play-error').hidden=true
 video.poster=v.poster;video.src=v.video
 if(!player.open)player.showModal()
 if(!fromLink)video.play().catch(()=>{})
}
$('#again').onclick=()=>{video.currentTime=0;video.play().catch(()=>{})}
video.onerror=()=>{if(video.hasAttribute('src'))$('#play-error').hidden=false}
player.onclose=()=>{
 video.pause();video.removeAttribute('src');video.removeAttribute('poster');video.load()
 if(new URL(location.href).searchParams.get('v')){
   if(history.state?.player) history.back()
   else history.replaceState({},'',urlFor())
 }
 active=null
}
function checkURL(ready=true) {
 const id=new URL(location.href).searchParams.get('v')
 const v=items.find(i=>i.id===id)
 if(v&&v.id!==active?.id)watch(v,true)
 if(!id&&player.open)player.close()
 if(id&&!v&&ready){notify('Видео больше не доступно');history.replaceState({},'',urlFor())}
}
window.onpopstate=()=>checkURL()
document.addEventListener('keydown',e=>{
 if(e.altKey||e.metaKey||e.ctrlKey||e.target.matches('input,textarea'))return
 if(player.open){
  if(e.target===video||e.target.matches('button'))return
  if(e.key===' '){e.preventDefault();video.paused?video.play():video.pause()}
 }else if(!document.querySelector('dialog[open]')&&hero.getBoundingClientRect().bottom>0){
   if(e.key==='ArrowRight')show(index+1)
   if(e.key==='ArrowLeft')show(index-1)
 }
})
function start(state,ready) {
 const data=catalog(state)
 items=data.items;slides=data.slides; $('#watch').disabled=false
 show(0);render();checkURL(ready)
}
$('#car').textContent='Lamborghini Aventador Roadster';$('#title').textContent='Corsa';$('#runtime').textContent='Фильм   ·   1:00'
$('#watch').disabled=true;$('.slide-nav').hidden=true
fetch('/api/gallery',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(state=>{
 start(state,true)
}).catch(()=>{
 start({},false)
 $('#library-error').hidden=false
 $('#library-error').textContent='Показана встроенная подборка. Обнови страницу, чтобы проверить новые работы.'
})
