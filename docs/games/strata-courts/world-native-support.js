import {domainFor,hasBit,SAFE_OUTWARD_MASK,BYTE_ROWS,ARC_ROWS,SPARSE_ROWS,STATES,WORDS} from './world-native-rules.js';
import {FACE,OPPOSITE} from './world-native-grid.js';
import {at,unit} from './world-native-hash.js';
const lowIndex=b=>31-Math.clz32(b&-b);
const stamp=new Uint32Array(SPARSE_ROWS.length);let epoch=0;
function project(src,atWord,d,out,live,used){
  out.fill(0);const now=++epoch,table=BYTE_ROWS[d];
  for(let n=0;n<used;n++){const w=live[atWord+n];for(let v=src[atWord+w],g=4*w;v;v>>>=8,g++){
    const group=table[g];for(let b=group.lut[v&255];b;b&=b-1){const id=group.row[lowIndex(b)];if(stamp[id]===now)continue;stamp[id]=now;const row=SPARSE_ROWS[id];for(let k=0;k<row.length;k+=2)out[row[k]]|=row[k+1];}
  }}
}
const bins=new Map();
export const prior=field=>(x,y,z,flange)=>{
  const style=field.styleField(x,y,z).map(f=>Math.min(3,Math.floor(f*4)));let key=flange?2:((y&7)===1||(y&7)===6)?1:0;for(const b of style)key=key*4+b;const wing=field.wing(x,z);key=key*2+Number(wing);let result=bins.get(key);
  if(!result){const w=Float64Array.from(STATES,s=>{
    const r=s.role,k={court_wall:0,court_lintel:1,court_arch:2,corridor:3}[r],mod=k===undefined?1:Math.exp(.75*(style[k]-1.5));
    const walls=s.faces.slice(0,4).filter(f=>f===1).length;
    const exits=s.faces.slice(0,4).filter(f=>f===2).length;
    const branch=exits===0?.0001:exits===1?.018:Math.pow(.075,walls);
    const ring=!flange&&((y&7)===1||(y&7)===6);
    const base=r==='air'?1:r==='bridge_straight'?12:r==='bridge_portal'?7:r==='court_wall'?2.65:r==='court_lintel'?3.4:r==='court_arch'?.42*Math.pow(.055,walls):r==='corridor'?branch:r.startsWith('stair_')||r.startsWith('platform_')?((flange?1.05:ring?.45:.11)*(wing?1.7:.09)):s.requiresSky?105:r.includes('tall')?1.7:r==='arch_hall'?3.2*branch:r==='rect_hall'?12*branch:1;
    return base*mod*(s.sharedLanding?4.8:1);});result={w,wl:Float64Array.from(w,n=>n*Math.log(n))};bins.set(key,result);
  }return result;
};
export function* structuralWave({lengths,locked,seed,origin,weights,volumeAt,clearSky,stats,boundary,active,prelocked}){
  const [nx,ny,nz]=lengths,n=nx*ny*nz,neighbors=new Int16Array(n*6).fill(-1),initial=new Uint32Array(n*WORDS),siteWeights=new Array(n);
  for(let i=0;i<n;i++){
    if(active&&!active[i])continue;const x=i%nx,z=Math.floor(i/nx)%nz,y=Math.floor(i/(nx*nz)),o=i*WORDS;
    const X=origin[0]+x,Y=origin[1]+y,Z=origin[2]+z,v=volumeAt(X,Y,Z);let air=0,solid=0;
    for(let d=0;d<4;d++){const f=FACE[d],b=volumeAt(X+f[0],Y,Z+f[2]);if(b===0)air|=1<<d;if(b===1)solid|=1<<d;}
    const allowed=domainFor(v,air,solid,volumeAt(X,Y+1,Z)===0);siteWeights[i]=weights(X,Y,Z,!!active);initial.set(allowed,o);
    const fixed=prelocked?.[i]>=0?prelocked[i]:v===0&&clearSky?.(X,Y,Z)?0:-1;if(fixed>=0){if(!hasBit(allowed,fixed))throw Error(`Volume mismatch at ${X},${Y},${Z}`);initial.fill(0,o,o+WORDS);initial[o+(fixed>>>5)]=1<<(fixed&31);}
    const nb=[z?i-nx:-1,x+1<nx?i+1:-1,z+1<nz?i+nx:-1,x?i-1:-1,y+1<ny?i+nx*nz:-1,y?i-nx*nz:-1];
    for(let d=0;d<6;d++){const j=nb[d];if(j>=0&&(!active||active[j])){neighbors[6*i+d]=j;continue;}
      const s=locked(x,y,z,d),row=s>=0?ARC_ROWS[s][OPPOSITE[d]]:boundary?SAFE_OUTWARD_MASK[d]:null;
      if(row)for(let k=0;k<WORDS;k++)initial[o+k]&=row[k];
    }
  }
  const domain=new Uint32Array(initial.length),entropy=new Float64Array(n).fill(Infinity),sums=new Float64Array(n),count=new Uint16Array(n),only=new Int16Array(n).fill(-1),jitter=new Float64Array(n);
  const queue=new Int16Array(n+1),pending=new Uint8Array(n),out=new Uint32Array(WORDS);let front=0,tail=0,trail=[],record=false;
  function enqueue(i){if(!pending[i]){queue[tail]=i;tail=(tail+1)%queue.length;pending[i]=1;}}
  const live=new Uint16Array(domain.length),used=new Uint16Array(n);
  function measure(i,rebuild=true){
    const {w,wl}=siteWeights[i],o=i*WORDS;let k=0,s=0,sl=0,id=-1,nw=0;
    for(let p=0,end=rebuild?WORDS:used[i];p<end;p++){
      const j=rebuild?p:live[o+p],bits=domain[o+j];if(!bits)continue;live[o+nw++]=j;
      for(let b=bits;b;b&=b-1){id=32*j+lowIndex(b);k++;s+=w[id];sl+=wl[id];}
    }
    used[i]=nw;count[i]=k;sums[i]=s;only[i]=id;entropy[i]=k>1?Math.log(s)-sl/s+jitter[i]:Infinity;
  }
  function intersect(i,mask){let changed=false;const o=i*WORDS;for(let p=0;p<used[i];p++){const j=live[o+p],v=domain[o+j],a=(v&mask[j])>>>0;if(v===a)continue;if(record)trail.push(o+j,v);domain[o+j]=a;changed=true;}if(changed){measure(i,false);enqueue(i);}return count[i]>0;}
  function ac(){while(front!==tail){const i=queue[front];front=(front+1)%queue.length;pending[i]=0;for(let d=0;d<6;d++){
    const j=neighbors[i*6+d];if(j<0)continue;stats.propagations++;
    if(count[i]===1){if(!intersect(j,ARC_ROWS[only[i]][d]))return false;}
    else{project(domain,i*WORDS,d,out,live,used[i]);if(!intersect(j,out))return false;}
  }}return true;}
  function resetQueue(){front=tail=0;pending.fill(0);}
  function undo(mark){const dirty=new Set();while(trail.length>mark){const v=trail.pop(),p=trail.pop();domain[p]=v;dirty.add(Math.floor(p/WORDS));}resetQueue();for(const i of dirty)measure(i);}
  // Reweight only legal observations. Repel competing flights on one
  // storey and favour a flight that continues an adjacent storey's route.
  const rates=new Float64Array(STATES.length),potential=new Uint16Array(ny);
  const lower=new Uint32Array(WORDS);for(const s of STATES)if(s.walkPorts&16)lower[s.id>>>5]|=1<<(s.id&31);
  function opportunity(y){const available=potential[Math.max(0,Math.min(ny-1,y))];return Math.min(3.2,Math.max(.60,Math.sqrt(nx*nz/(1+available))));}
  function choose(i,r){let total=0,traffic=0,last=0;const {w}=siteWeights[i];const x=i%nx,z=Math.floor(i/nx)%nz,y=Math.floor(i/(nx*nz));let same=0,adj=0;
    for(let dz=-3;dz<=3;dz++)for(let dx=-3;dx<=3;dx++)if(Math.abs(dx)+Math.abs(dz)<=3&&x+dx>=0&&x+dx<nx&&z+dz>=0&&z+dz<nz)for(let dy=-1;dy<=1;dy++){
      if(y+dy<0||y+dy>=ny)continue;const q=i+dx+dz*nx+dy*nx*nz;if(count[q]!==1||!STATES[only[q]].role.startsWith('stair_'))continue;
      if(dy)adj+=1/(1+Math.abs(dx)+Math.abs(dz));else same+=1/(1+Math.abs(dx)+Math.abs(dz));
    }
    const bias=Math.exp(Math.min(.9,.65*adj)-Math.min(5,5*same));
    for(let j=0;j<WORDS;j++)for(let b=domain[i*WORDS+j];b;b&=b-1){const id=32*j+lowIndex(b),role=STATES[id].role;const flight=role.startsWith('stair_')||role.startsWith('platform_');rates[id]=w[id];if(flight)traffic+=w[id];else total+=w[id];}
    // Normalise a family's mass after propagation: one remaining orientation
    // must not become hundreds of times likelier just because all ordinary
    // neighbours had very small prior weight. No slots or realised quotas.
    const scale=traffic&&total?total/traffic*(active?.21:((Y=>Y===1||Y===6)((origin[1]+y)&7)?.29:.11))*bias:1;
    const adjusted=scale*opportunity(y);total+=traffic*adjusted;
    let t=r*total;for(let j=0;j<WORDS;j++)for(let b=domain[i*WORDS+j];b;b&=b-1){last=32*j+lowIndex(b);const role=STATES[last].role;if((t-=rates[last]*(role.startsWith('stair_')||role.startsWith('platform_')?adjusted:1))<=0)return last;}return last;
  }
  const salt=at(seed,...origin,0x57f9),blank=new Uint32Array(WORDS),limit=128;
  for(let attempt=0;attempt<5;attempt++){
    if(attempt)stats.restarts++;domain.set(initial);record=false;trail=[];resetQueue();let serial=0,backs=0;
    for(let i=0;i<n;i++)if(siteWeights[i]){jitter[i]=unit(at(salt,i,attempt,0,199))*1e-8;measure(i);if(!count[i])throw Error(`Empty locked domain at ${origin} site ${i}`);enqueue(i);}
    if(!ac())throw Error(`Incompatible lower-dimensional interfaces at ${origin}`);
    potential.fill(0);for(let i=0;i<n;i++)if(siteWeights[i]&&lower.some((v,j)=>v&domain[i*WORDS+j]))potential[Math.floor(i/(nx*nz))]++;
    record=true;const stack=[];
    while(true){
      let best=-1,min=Infinity;for(let i=0;i<n;i++)if(entropy[i]<min){min=entropy[i];best=i;}
      if(best<0)return only.slice();
      const s=choose(best,unit(at(salt,attempt,serial++,best,193)));
      stack.push([trail.length,best,s]);blank.fill(0);blank[s>>>5]=1<<(s&31);stats.observations++;
      let ok=intersect(best,blank)&&ac();
      while(!ok&&stack.length&&backs<limit){const [mark,i,id]=stack.pop();undo(mark);stats.backtracks++;backs++;blank.fill(0xffffffff);blank[id>>>5]&=~(1<<(id&31));ok=intersect(i,blank)&&ac();}
      if(!ok)break;
      if((serial&15)===0)yield;
    }
  }
  throw Error(`Local WFC retry budget at ${origin} (${lengths})`);
}
