import { FORMS, formOf, H } from './land.js';
import { getMarchingSurface } from './core/marchingCubes.js';
import { STRUCTURAL_MODULES } from './core/catalog.js';

export const DEFAULT_SEED='white-city-7319', MAX_EDITS=2048;
export const seedName=value=>(value||'').trim().slice(0,48)||DEFAULT_SEED;
const empty=()=>({v:1,pose:null,prints:{},charts:{},marks:[],edits:[],history:[],sun:'morning'});
export const saveKey=seed=>'kannmu:foldlight:v1:'+seed;
export function poseOf(p) {
  if(!p || !['x','y','z','yaw','pitch'].every(k=>Number.isFinite(p[k])))return null;
  if(Math.abs(p.x)>3e6 || Math.abs(p.z)>3e6 || p.y<.9 || p.y>25 || Math.abs(p.pitch)>1.55)return null;
  return Object.fromEntries(['x','y','z','yaw','pitch'].map(k=>[k,Math.round(p[k]*10000)/10000]));
}
const vertex=k=>typeof k==='string'&&/^-?\d{1,6},[0-2],-?\d{1,6}$/.test(k)&&Number(k.split(',')[1])<H;
export function unpack(raw) {
  const blank=empty(); let b;try{b=JSON.parse(raw);}catch{return blank;}
  if(b?.v!==1)return blank;
  blank.pose=poseOf(b.pose);blank.sun=['morning','noon','dusk'].includes(b.sun)?b.sun:'morning';
  blank.edits=Array.isArray(b.edits)?[...new Set(b.edits.filter(vertex))].slice(0,MAX_EDITS):[];
  blank.history=Array.isArray(b.history)?b.history.filter(vertex).slice(-32):[];
  if(b.charts && typeof b.charts==='object')for(const [key,chart] of Object.entries(b.charts).slice(-1024)){
    if(/^-?\d{1,5},-?\d{1,5}$/.test(key)&&typeof chart==='string'&&/^[0-9a-f]{49}$/.test(chart))blank.charts[key]=chart;
  }
  if(Array.isArray(b.marks))for(const m of b.marks.slice(0,48)){const pose=poseOf(m?.pose);if(pose && typeof m.name==='string')blank.marks.push({name:m.name.slice(0,32),pose});}
  for(const f of FORMS){const r=b.prints?.[f],p=poseOf(r?.pose);if(p && Number.isInteger(r.mask) && r.mask>0 && r.mask<255 && formOf(r.mask)===f)blank.prints[f]={mask:r.mask,pose:p};}
  return blank;
}
export function readBook(seed){try{return unpack(localStorage.getItem(saveKey(seed)));}catch{return empty();}}
export function writeBook(seed,book){try{localStorage.setItem(saveKey(seed),JSON.stringify(book));return true;}catch{return false;}}
export function collect(book,mask,pose){const f=formOf(mask),p=poseOf(pose);if(!p||!FORMS.includes(f)||book.prints[f])return false;book.prints[f]={mask,pose:p};return true;}

// Draw the actual dictionary surface as a small two-colour ink print. Sort
// its triangles back-to-front under a fixed isometric camera.
const svgNS='http://www.w3.org/2000/svg';
export function stamp(form,found) {
  const mask=found?.mask??STRUCTURAL_MODULES.find(m=>formOf(m)===form);
  const {positions:p,normals:n}=getMarchingSurface(mask), polygons=[];
  for(let i=0;i<p.length;i+=9){
    const facing=n[i]*.73+n[i+1]*.79+n[i+2]*1.18;if(Math.abs(facing)<.02)continue;
    let depth=0;const points=[];
    for(let j=i;j<i+9;j+=3){const [x,y,z]=p.slice(j,j+3);points.push(`${(28+(x-.5)*22-(z-.5)*14).toFixed(2)},${(23+(x-.5)*6+(z-.5)*10+(.5-y)*23).toFixed(2)}`);depth+=x*.73+y*.79+z*1.18;}
    polygons.push({depth,points:points.join(' '),light:Math.sign(facing)*(n[i+1]*.56-n[i]*.24+n[i+2]*.27)});
  }
  const svg=document.createElementNS(svgNS,'svg');svg.setAttribute('viewBox','0 0 56 46');svg.setAttribute('aria-hidden','true');
  for(const p of polygons.sort((a,b)=>a.depth-b.depth)){const el=document.createElementNS(svgNS,'polygon');el.setAttribute('points',p.points);const l=Math.round((found?42:70)+p.light*(found?30:19));const c=`hsl(${found?'156 29%':'130 6%'} ${l}%)`;el.setAttribute('fill',c);el.setAttribute('stroke',c);el.setAttribute('stroke-width','.55');svg.append(el);}
  return svg;
}
