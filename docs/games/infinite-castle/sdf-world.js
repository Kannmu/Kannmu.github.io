import {FACE, ROT, horizontal, WALK, HALL, states, labels, byWord, hash, fieldAt} from './sdf-lattice.js';
import {collapse} from './sdf-collapse.js';

const cells=Array.from({length:512},(_,i)=>[i&7,(i>>3)&7,i>>6]);
const inside=p=>p.every(v=>v>=0&&v<8);
const offset=(p,d)=>p.map((v,k)=>v+d[k]);
const links=cells.map((p,i)=>FACE.flatMap((d,f)=>inside(offset(p,d))?[[f,i+d[f>>1]*(1<<(3*(f>>1))),f^1]]:[]));
const choices=new Map();
function options(family,ports,required){
  const key=`${family}:${ports}:${required}`;
  if(choices.has(key))return choices.get(key);
  const degree=ports.filter(Boolean).length;
  const list=[];
  for(let i=0;i<states.length;i++){
    const state=states[i];
    if(family==='walk'?!['bridge','gallery'].includes(state.family):state.family!==family)continue;
    if(state.ports.every((v,f)=>v===ports[f]||(!v&&!(required&(1<<f)))) &&
       state.ports.filter(Boolean).length>=Math.min(degree,Math.max(2,degree-1)))list.push(i);
  }
  choices.set(key,list);return list;
}
const mod=(n,d)=>(n%d+d)%d;
// Border signatures come from the same field on either side, even when two
// workers start concurrently. Received solved faces are the authoritative check.
export function solveChunk(seed,w,bx,by,bz,borders=[]){
  const fields=new Map(),types=new Map();
  const key=(x,y,z)=>`${x},${y},${z}`;
  function field(x,y,z){
    const k=key(x,y,z);
    if(!fields.has(k))fields.set(k,fieldAt(w,x,y,z));
    return fields.get(k);
  }
  function kind(x,y,z){
    const k=key(x,y,z);
    if(types.has(k))return types.get(k);
    const here=field(x,y,z);
    let family=here.density<0?'void':here.hall?'hall':'walk',rotation=0;
    const column=hash(x,0,z,seed);
    if(mod(x+(seed&7),7)===2&&mod(z+(seed>>>4&7),7)===3){
      family='pillar';
    }else if(mod(x+(seed&7),4)===1&&mod(z+(seed>>>4&7),4)===2){
      const level=y-mod(y+(column&1),2);
      rotation=(column>>>4)&3;
      const forward=ROT[rotation][2], nx=x-forward[0],nz=z-forward[2];
      if([level,level+1].every(h=>field(x,h,z).density>.025&&field(nx,h,nz).density>.025) &&
         !(mod(nx+(seed&7),7)===2&&mod(nz+(seed>>>4&7),7)===3))family=y===level?'stair-foot':'stair-head';
    }
    const info={family,rotation};types.set(k,info);return info;
  }
  const weights=[],words=[],domains=[];
  let rng=hash(bx,by,bz,seed);
  const random=()=>{rng=(Math.imul(1664525,rng)+1013904223)>>>0;return rng/4294967296;};
  for(const [i,p] of cells.entries()){
    const position=[p[0]+8*bx,p[1]+8*by,p[2]+8*bz], [x,y,z]=position;
    const {family,rotation}=kind(x,y,z),ports=Array(6).fill(0);
    let required=0;
    if(family==='void'||family==='pillar'||family.startsWith('stair')){
      domains.push([states.findIndex(s=>s.family===family&&s.r===(family.startsWith('stair')?rotation:0))]);
    }else{
      for(const f of horizontal){
        const other=kind(...offset(position,FACE[f]));
        const stair=other.family.startsWith('stair');
        if(other.family==='void'||other.family==='pillar'||(stair && !ROT[other.rotation][2].every((v,k)=>v===FACE[f][k])))continue;
        ports[f]=family==='hall'&&other.family==='hall'?HALL:WALK;
        if(stair||ports[f]===HALL||!inside(offset(p,FACE[f])))required|=1<<f;
      }
      domains.push(ports.some(Boolean)?options(family,ports,required):[0]);
    }
    const h=hash(x,y,z,seed+89);
    words[i]=((h>>>8)&255)<<11|(h&8191)<<19;
    weights[i]=field(x,y,z).density;
  }
  for(const [i,face,oppositeWord] of borders){
    const socket=byWord.get(oppositeWord&255).ports[face^1];
    domains[i]=domains[i].filter(s=>labels[s][face]===socket);
  }
  const picks=collapse({domains,links,labels,random,weight(i,s){
    const state=states[s],degree=state.ports.filter(Boolean).length;
    return (degree===1?.06:degree===2?1:2.4)*(state.family==='gallery'?(weights[i]>.18?1.7:.28):1);
  }});
  if(!picks)throw Error(`Incompatible sockets at page ${bx},${by},${bz}`);
  return Uint32Array.from(picks,(s,i)=>s?states[s].word|words[i]:0);
}
