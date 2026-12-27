export const originals = [
  ['midnight','Midnight','Nissan Silvia S15 & Toyota Supra','edit',13],
  ['ignition','Ignition Chrome','Lamborghini Aventador','edit',12],
  ['veloce','Veloce','Lamborghini Aventador Roadster','film',60],
  ['nightshot','Nightshot','Lamborghini Aventador','edit',15],
  ['prisma','Prisma II','Lamborghini Aventador Roadster','edit',13],
  ['corsa','Corsa','Lamborghini Aventador Roadster','film',60],
].map(([id,title,car,type,duration])=>({id,title,car,type,duration,poster:'/covers/'+id+'.jpg',video:'/films/'+id+'.mp4'}))

export const kind = {film:'Фильм', edit:'Эдит'}
export function clock(sec) {return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')}
export function catalog(state={},admin=false) {
  const items=[...(state.uploads||[]),...originals].map(v=>({...v,hidden:!!state.hidden?.includes(v.id)}))
  const visible=items.filter(v=>!v.hidden)
  const shortlist=[state.featured||'corsa','corsa','midnight','veloce',...visible.map(v=>v.id)]
  const slides=[...new Set(shortlist)].map(id=>visible.find(v=>v.id===id)).filter(Boolean).slice(0,3)
  return {items:admin?items:visible,slides}
}
