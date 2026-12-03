import {FACE,states,labels,byUp,hinges,hash,fieldAt} from './sdf-lattice.js';
import {collapse} from './sdf-collapse.js';
const N=8, allLinks=Array.from({length:512},(_,i)=>{
  const p=[i&7,(i>>3)&7,i>>6];return FACE.flatMap((f,k)=>{const a=k>>1;return p[a]+f[a]<0||p[a]+f[a]>7?[]:[[k,i+f[a]*(1<<(3*a)),k^1]];});
});
const choices=new Map();
function alternatives(up,required,allowed){
  const key=(up<<12)|(required<<6)|allowed;if(choices.has(key))return choices.get(key);
  const list=[],seen=new Set();if(!required)list.push(0);
  for(const s of byUp[up]){const mask=labels[s].reduce((m,v,i)=>m|(!!v<<i),0);if((mask&required)!==required||(mask&allowed)!==mask)continue;
    const k=states[s].id*64+mask;if(!seen.has(k)){list.push(s);seen.add(k);}}
  choices.set(key,list);return list;
}
export function solveChunk(seed,w,bx,by,bz){
  let rng=hash(bx,by,bz,seed);const random=()=>{rng=(rng+0x6d2b79f5)|0;let t=Math.imul(rng^(rng>>>15),1|rng);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296;};
  const table=new Map(), joint=new Map();const key=(x,y,z)=>(x+3)+16*(y+3)+256*(z+3);
  function info(x,y,z){const k=key(x,y,z);if(!table.has(k))table.set(k,fieldAt(w,bx*N+x,by*N+y,bz*N+z));return table.get(k);}
  function hinge(x,y,z){const k=key(x,y,z);if(joint.has(k))return joint.get(k);
    const gx=bx*N+x,gy=by*N+y,gz=bz*N+z,h=hash(gx,gy,gz,seed+7);let s=0;
    if(((gx+gy+gz)%3+3)%3===1&&h%5===0&&info(x,y,z).density>.12){
      const neighbors=FACE.map(f=>info(x+f[0],y+f[1],z+f[2]));
      for(let j=0;j<hinges.length;j++){const v=hinges[(j+h%hinges.length)%hinges.length];if(labels[v].every((u,f)=>!u||(neighbors[f].sheet&&neighbors[f].up+1===u))){s=v;break;}}
    }joint.set(k,s);return s;
  }
  const domains=[],weights=[],lights=[];
  for(let i=0;i<512;i++){const x=i&7,y=(i>>3)&7,z=i>>6,gx=bx*N+x,gy=by*N+y,gz=bz*N+z,here=info(x,y,z),special=hinge(x,y,z);
    const h=hash(gx,gy,gz,seed+89);lights[i]=((h>>>8)&255)<<11|(h&8191)<<19;
    weights[i]=here;
    if(special){domains.push([special]);continue;}if(!here.sheet){domains.push([0]);continue;}
    let must=0,may=0;
    for(let f=0;f<6;f++){const d=FACE[f],nx=x+d[0],ny=y+d[1],nz=z+d[2],next=info(nx,ny,nz),j=hinge(nx,ny,nz),bit=1<<f;
      if(j){if(labels[j][f^1]===here.up+1){must|=bit;may|=bit;}continue;}
      if((f>>1)===(here.up>>1)||!next.sheet||here.up!==next.up)continue;
      const edge=hash(Math.min(gx,gx+d[0]),Math.min(gy,gy+d[1]),Math.min(gz,gz+d[2]),seed+1237*(1+(f>>1)))/4294967296;
      const density=.5*(here.density+next.density);const fixed=edge<density*density*.88;
      if(fixed)must|=bit;
      const reach=.008+.135*density; if(fixed||((nx|ny|nz)>=0&&Math.max(nx,ny,nz)<8&&edge<density*.76+reach))may|=bit;
    }domains.push(alternatives(here.up,must,may));
  }
  const picks=collapse({domains,links:allLinks,labels,random,weight(i,s){const a=weights[i];if(!s)return 1+20*(1-a.density);const fam=Math.floor((states[s].id-1)/5);const fav=Math.min(6,Math.max(0,Math.floor((a.style+2)*1.75)));return (.35+1.6*a.density)*(fam===fav?4.5:1);}});
  if(!picks)throw Error('Unsatisfiable castle sockets');
  // A sealed two-room island has no continuation. Keep every component with
  // an outgoing socket; its neighbour is solved independently, in any order.
  const visited=new Uint8Array(512);
  for(let i=0;i<512;i++){if(visited[i]||!picks[i])continue;const component=[i];visited[i]=1;let extendsOutside=false;
    for(let n=0;n<component.length;n++){const j=component[n],p=[j&7,(j>>3)&7,j>>6];for(let f=0;f<6;f++){
      if(!labels[picks[j]][f])continue;const axis=f>>1,step=FACE[f][axis];if(p[axis]+step<0||p[axis]+step>=8){extendsOutside=true;continue;}
      const next=j+step*(1<<(axis*3));if(!visited[next]){visited[next]=1;component.push(next);}}}
    if(!extendsOutside&&component.length<7)for(const j of component)picks[j]=0;
  }
  return Uint32Array.from(picks,(s,i)=>s?states[s].word|lights[i]:0);
}
