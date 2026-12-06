export const TAU = Math.PI * 2;
export const wrap = a => (a % TAU + TAU) % TAU;
export const delta = a => wrap(a + Math.PI) - Math.PI;
export const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
export const clean = s => typeof s === 'string' ? Array.from(s.normalize('NFC').replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu, ' ').trim().replace(/\s+/gu, ' ')).slice(0, 64).join('') : '';
export const split = s => [...new Set(s.split(/[\r\n,，、]+/u).map(clean).filter(Boolean))];
export function library({ meals, scenes }) {
  const food = Object.entries(meals).flatMap(([tags, words]) => words.split('|').map(name => ({ name, tags })));
  return scenes.map(([id, title, words]) => ({ id, title, entries: words ? words.split('|').map(name => ({ name, tags: '' })) : food }));
}
export const filterPool = (scene, filters) => scene.entries
  .filter(entry => scene.id !== 'delivery' || filters.every(tag => entry.tags.includes(tag)))
  .map(entry => entry.name);

export function choices(pool, n, random = Math.random) {
  const a = [...new Set(pool)];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n).map(n => ({ n, w: 1 }));
}
export function fresh(pool,n,previous=[]) {
  const old=new Set(previous), unique=[...new Set(pool)];
  const unused=choices(unique.filter(x=>!old.has(x)),n);
  return [...unused,...choices(unique.filter(x=>old.has(x)),Math.max(0,n-unused.length))];
}
export function valid(x) {
  if (!x || x.v !== 1 || !Array.isArray(x.items) || x.items.length < 2 || x.items.length > 12) return null;
  if (x.items.some(i => !i || !clean(i.n) || !Number.isFinite(i.w) || i.w < 0.001 || i.w > 10000)) return null;
  const items = x.items.map(({ n, w }) => ({ n: clean(n), w }));
  if (new Set(items.map(i => i.n)).size !== items.length) return null;
  const bag=Array.isArray(x.bag)&&x.bag.length<=4000?[...new Set(x.bag.map(clean).filter(Boolean))]:[];
  return {v:1, title:clean(x.title), scene:typeof x.scene === 'string' ? x.scene.slice(0,24) : '', items,...(bag.length>=2?{bag}:{})};
}
export function hashPack(dial) {
  const {v,title,scene,items}=dial; // Share the visible wheel; a pasted private word bag stays on this device.
  const bytes = new TextEncoder().encode(JSON.stringify({v,title,scene,items}));
  return '#dial=' + btoa(Array.from(bytes, b=>String.fromCharCode(b)).join('')).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
export function hashRead(hash) {
  if (!/^#dial=[\w-]{1,9500}$/.test(hash)) return null;
  try { const bytes = Uint8Array.from(atob(hash.slice(6).replace(/-/g,'+').replace(/_/g,'/')), ch=>ch.charCodeAt(0)); return valid(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))); } catch { return null; }
}
export function geometry(items) {
  const sum = items.reduce((a,i)=>a+i.w,0); let a = 0;
  return items.map(({w,n},i) => {const start=a; a = i===items.length-1 ? TAU : a + w/sum*TAU; return {start,end:a,mid:(start+a)/2,n,w}; });
}
export const atPointer = (arcs,rotation) => { const p=wrap(-rotation); return Math.max(0,arcs.findIndex(a=>p < a.end)); };
export function adjustBoundary(items,index,change) {
  const left=(index+items.length-1)%items.length, right=index; const total=items.reduce((a,i)=>a+i.w,0);
  const min=Math.min(total*.025,items[left].w,items[right].w);
  const d=clamp(change/TAU*total, min-items[left].w,items[right].w-min);
  items[left].w+=d; items[right].w-=d; return d/total*TAU;
}
