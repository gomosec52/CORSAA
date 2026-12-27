import { randomUUID, timingSafeEqual } from 'node:crypto'
import { list, get, put, head, del, BlobPreconditionFailedError } from '@vercel/blob'
import { generateClientTokenFromReadWriteToken } from '@vercel/blob/client'
import { originals, catalog } from '../src/catalog.js'

const root='nagasaki-v1/'
const index=root+'library.json'
const suffix={mp4:'video/mp4',webm:'video/webm'}
const MAX=2*1024**3
class Problem extends Error {
  constructor(code,message){super(message);this.code=code}
}
function check(ok,msg='Проверь поля формы.'){if(!ok)throw new Problem(400,msg)}
function asset(id,ext){return root+'films/'+id+'.'+ext}
function requiredId(id){check(typeof id==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id))}
function text(v,n){check(typeof v==='string'&&v.trim().length<=n);return v.trim()}
function access(req,settings){
  if(!settings.ADMIN_PASSWORD||settings.ADMIN_PASSWORD.length<16||!settings.BLOB_READ_WRITE_TOKEN){
    throw new Problem(503,'Настрой в Vercel переменные ADMIN_PASSWORD (от 16 символов) и BLOB_READ_WRITE_TOKEN. Затем повтори деплой.')
  }
  const supplied=Buffer.from(req.headers.authorization||'')
  const expected=Buffer.from('Bearer '+Buffer.from(settings.ADMIN_PASSWORD).toString('base64'))
  if(supplied.length!==expected.length||!timingSafeEqual(expected,supplied))throw new Problem(401,'Неверный пароль.')
}
const prod={
 async read(){
  const {blobs}=await list({prefix:index,limit:1})
  const current=blobs.find(b=>b.pathname===index)
  const revision=current?.etag || current?.uploadedAt?.getTime()
  const file=current?await get(current.url+'?v='+encodeURIComponent(revision),{access:'public'}):null
  if(!file)return {state:{uploads:[],hidden:[],featured:null},etag:null}
  if(file.statusCode!==200)throw Error('Unable to read library')
  return {state:await new Response(file.stream).json(),etag:current.etag||file.blob.etag}
 },
 async save(state,etag){
  await put(index,JSON.stringify(state),{access:'public',addRandomSuffix:false,contentType:'application/json',cacheControlMaxAge:60,...(etag?{ifMatch:etag}:{allowOverwrite:false})})
 },
 async ticket(pathname,contentType,max){
  const token=await generateClientTokenFromReadWriteToken({pathname,allowedContentTypes:[contentType],maximumSizeInBytes:max,addRandomSuffix:false,allowOverwrite:false,validUntil:Date.now()+3600000})
  return {pathname,token}
 },
 info:head, remove:del
}
export function handler(store=prod,settings=process.env){
 return async function gallery(req,res){
  const reply=(status,data)=>{
    res.setHeader('Content-Type','application/json; charset=utf-8')
    res.setHeader('Cache-Control','private, no-store')
    res.statusCode=status;res.end(JSON.stringify(data))
  }
  try{
   if(req.method==='GET'){
    if(!settings.BLOB_READ_WRITE_TOKEN)return reply(200,{})
    const {state}=await store.read()
    return reply(200,{...state,uploads:state.uploads.filter(x=>!state.hidden.includes(x.id))})
   }
   if(req.method!=='POST')return reply(405,{error:'Метод не поддерживается.'})
   access(req,settings)
   const b=req.body
   check(b&&typeof b==='object')
   if(b.action==='prepare'){
    check(Object.hasOwn(suffix,b.ext)&&Number.isSafeInteger(b.size)&&b.size>0&&b.size<=MAX,'Выбери файл MP4 или WebM размером до 2 ГБ.')
    const id=randomUUID()
    const [video,poster]=await Promise.all([store.ticket(asset(id,b.ext),suffix[b.ext],b.size),store.ticket(asset(id,'jpg'),'image/jpeg',3*1024**2)])
    return reply(200,{id,video,poster})
   }
   const {state,etag}=await store.read()
   if(b.action==='open')return reply(200,state)
   const all=catalog(state,true).items
   const found=all.find(v=>v.id===b.id)
   let remove=null
   if(b.action==='publish'){
     requiredId(b.id)
     check(!found&&Object.hasOwn(suffix,b.ext))
     const title=text(b.title,44),car=text(b.car||'',80)
     check(title&&['edit','film'].includes(b.type)&&Number.isSafeInteger(b.duration)&&b.duration>0&&b.duration<=86400)
     const [video,poster]=await Promise.all([store.info(asset(b.id,b.ext)),store.info(asset(b.id,'jpg'))])
     check(video?.contentType===suffix[b.ext]&&poster?.contentType==='image/jpeg'&&video.size>0&&poster.size>0,'Файлы ещё не загружены.')
     state.uploads.unshift({id:b.id,title,car,type:b.type,duration:b.duration,video:video.url,poster:poster.url})
     if(b.featured)state.featured=b.id
   }else if(b.action==='discard'){
     requiredId(b.id)
     check(!found&&Object.hasOwn(suffix,b.ext))
     await store.remove([asset(b.id,b.ext),asset(b.id,'jpg')])
     return reply(200,{ok:true})
   }else{
     check(found,'Видео не найдено. Обнови страницу.')
     if(b.action==='feature'){
       check(!found.hidden,'Сначала верни видео в галерею.')
       state.featured=found.id
     }else if(b.action==='visibility'){
       check(typeof b.hidden==='boolean')
       state.hidden=state.hidden.filter(id=>id!==found.id)
       if(b.hidden)state.hidden.push(found.id)
     }else if(b.action==='delete'){
       check(!originals.some(v=>v.id===found.id),'Встроенный ролик можно только скрыть.')
       state.uploads=state.uploads.filter(v=>v.id!==found.id)
       state.hidden=state.hidden.filter(id=>id!==found.id)
       remove=[found.video,found.poster]
     }else throw new Problem(400,'Неизвестное действие.')
     if(remove||state.hidden.includes(found.id)){
       if(state.featured===found.id)state.featured=null
     }
   }
   await store.save(state,etag)
   if(remove) {
    try { await store.remove(remove) }
    catch { return reply(200,{...state,warning:'Снято с показа. Проверь удаление файлов в Vercel Blob.'}) }
   }
   return reply(200,state)
  }catch(e){
   if(e instanceof Problem)return reply(e.code,{error:e.message})
   if(e instanceof BlobPreconditionFailedError)return reply(409,{error:'Галерея изменилась. Открой студию заново.'})
   return reply(502,{error:'Не удалось связаться с хранилищем. Проверь подключение Vercel Blob.'})
  }
 }
}
export default handler()

