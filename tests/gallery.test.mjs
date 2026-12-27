import {test} from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { handler } from '../api/gallery.js'
import {catalog, originals} from '../src/catalog.js'

const admin=randomUUID()
const settings={ADMIN_PASSWORD:admin,BLOB_READ_WRITE_TOKEN:'offline-test-double'}
function mock(){
 let state={uploads:[],hidden:[],featured:null},revision=0
 const removed=[]
 const store={
   read:async()=>({state:structuredClone(state),etag:revision}),
   save:async(data,etag)=>{assert.equal(etag,revision);state=structuredClone(data);revision++},
   ticket:async(pathname,type,size)=>({pathname,type,size}),
   info:async p=>({url:'https://media.example/'+p,size:128,contentType:p.endsWith('.jpg')?'image/jpeg':'video/mp4'}),
   remove:async files=>{removed.push(...files)}
 }
 const send=async(body,key=admin,env=settings)=>{
   let status,data
   const res={setHeader(){},end(s){status=this.statusCode;data=JSON.parse(s)}}
   await handler(store,env)({method:body?'POST':'GET',body,headers:{authorization:'Bearer '+Buffer.from(key).toString('base64')}},res)
   return {status,data}
 }
 return {send,removed}
}
test('Gallery is public without Blob, writes fail closed',async()=>{
 const {send}=mock()
 const {data,status}=await send(null,'',{})
 assert.equal(status,200);assert.equal(catalog(data).items.length,6)
 assert.equal((await send({action:'open'},'',{})).status,503)
 for(const action of ['prepare','open','visibility','feature','publish','delete','discard'])assert.equal((await send({action},'wrong')).status,401)
})
test('Public files include metadata at the front and intact JPEG posters',()=>{
 assert.equal(catalog().slides[0].id,'corsa')
 for(const v of originals){
  const buf=readFileSync('public'+v.video)
  assert.ok(buf.length>1e6)
  assert.ok(buf.indexOf('moov')>0 && buf.indexOf('moov')<buf.indexOf('mdat'))
  assert.equal(readFileSync('public'+v.poster).readUInt16BE(0),0xffd8)
 }
})
test('Direct file slots, publish, feature, hide, restore and delete',async()=>{
 const {send,removed}=mock()
 const {data:slot}=await send({action:'prepare',ext:'mp4',size:850e6})
 assert.equal(slot.video.size,850e6)
 assert.equal(slot.video.type,'video/mp4')
 assert.equal(slot.poster.type,'image/jpeg')
 const id=slot.id
 const req={action:'publish',id,ext:'mp4',duration:50,title:'Тест',car:'S15',type:'edit',featured:true}
 assert.equal((await send(req)).status,200)
 assert.equal((await send(req)).status,400)
 assert.equal(catalog((await send()).data).slides[0].id,id)
 assert.equal((await send({action:'visibility',hidden:true,id})).status,200)
 assert.equal((await send()).data.uploads.length,0)
 assert.equal((await send({action:'open'})).data.uploads.length,1)
 await send({action:'visibility',hidden:false,id})
 await send({action:'feature',id:'midnight'})
 assert.equal(catalog((await send()).data).slides[0].id,'midnight')
 await send({action:'delete',id})
 assert.equal(removed.length,2)
 assert.equal(catalog((await send()).data).items.length,6)
})
test('Bundled films cannot be deleted and upload requests are bounded',async()=>{
 const {send}=mock()
 for(const bad of [{action:'delete',id:'corsa'},{action:'prepare',size:10,ext:'exe'},{action:'prepare',size:3e9,ext:'mp4'},{action:'discard',id:'unknown',ext:'mp4'}])assert.equal((await send(bad)).status,400)
 await send({action:'visibility',hidden:true,id:'corsa'})
 assert.equal(catalog((await send()).data).items.length,5)
 assert.equal(catalog((await send()).data).slides[0].id,'midnight')
})
