import { N,TILE,WIDTH,coord } from './land.js';
import { poseOf } from './notebook.js';

// A map square comes from the highest visible stone, not the random seed.
// Folds therefore change both the walkable surface and its paper map.
export function chart(land,cx,cz) {
  let s='';
  for(let z=0;z<N;z++)for(let x=0;x<N;x++){
    const h=land.floor(cx*WIDTH+(x+.5)*TILE,cz*WIDTH+(z+.5)*TILE);
    s+=Math.min(15,Math.round(h??0)).toString(16);
  }
  return s;
}
export function survey(book,land,cx,cz,refresh=false){
  const key=coord(cx,cz);
  if(!land.chunks.has(key)||(!refresh && book.charts[key]))return;
  if(!book.charts[key] && Object.keys(book.charts).length>=1024)delete book.charts[Object.keys(book.charts)[0]];
  book.charts[key]=chart(land,cx,cz);
}
export function mark(book,name,position){
  const pose=poseOf(position);if(!pose||book.marks.length>=48)return false;
  const label=name.trim().slice(0,32)||`${Math.round(pose.x)}, ${Math.round(pose.z)}`;
  book.marks.push({name:label,pose});return true;
}
const ns='http://www.w3.org/2000/svg';
const paper=['#e3ede4','#c5dfd1','#acccbb','#92b8a9','#78a396','#68968c','#4d827c','#3e7470'];
export function drawMap(svg,book,position,label){
  svg.replaceChildren();
  const p=position||{x:WIDTH/2,z:WIDTH/2,yaw:0};
  const cx=Math.floor(p.x/WIDTH),cz=Math.floor(p.z/WIDTH), ox=(cx-4)*N,oz=(cz-2)*N;
  const paths=paper.map(()=>'');
  // Only the five-by-nine area around this visit is painted, even for old books.
  for(let dz=-2;dz<=2;dz++)for(let dx=-4;dx<=4;dx++){
    const gx=cx+dx,gz=cz+dz,s=book.charts[coord(gx,gz)];if(!s)continue;
    for(let i=0;i<N*N;i++){const x=gx*N+i%N-ox,z=gz*N+Math.floor(i/N)-oz;
      paths[parseInt(s[i],16)>>1]+=`M${x} ${z}h1v1h-1z`;}
  }
  svg.setAttribute('viewBox',`0 0 ${9*N} ${5*N}`);svg.setAttribute('aria-label',`${label}: ${Object.keys(book.charts).length}`);
  const add=(tag,attrs)=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);svg.append(el);return el;};
  paths.forEach((path,i)=>{if(path)add('path',{d:path,fill:paper[i],'shape-rendering':'crispEdges'});});
  for(const m of book.marks){const x=m.pose.x/TILE-ox,z=m.pose.z/TILE-oz;add('circle',{cx:x,cy:z,r:.65,fill:'#a74830',stroke:'#fff','stroke-width':.22});}
  if(position)add('path',{d:'M0 -1.35 .98 1.05 0 .64 -.98 1.05Z',fill:'#143c40',stroke:'#fff','stroke-width':.22,transform:`translate(${p.x/TILE-ox} ${p.z/TILE-oz}) rotate(${-p.yaw*180/Math.PI})`});
}
