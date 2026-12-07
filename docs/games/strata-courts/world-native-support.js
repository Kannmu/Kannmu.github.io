import {LIT_FACADES,exteriorVolume,domainFor,hasBit,SAFE_SKELETON,EXTENSION_OPEN,EXTENSION_OUTWARD,extensionFor,BYTE_ROWS,ARC_ROWS,SPARSE_ROWS,STATES,WORDS} from './world-native-rules.js';
import {V_VOID,V_MASS,V_CISTERN} from './kit-catalog.js';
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
const trafficState=Uint8Array.from(STATES,s=>s.flight!==0||s.section==='platform');
const profiles=STATES.map(s=>({closed:s.faces.slice(0,4).filter(f=>f===1).length,
  narrow:s.faces.slice(0,4).filter(f=>f===5).length,through:Number(!!(s.ports&1&&s.ports&4))+Number(!!(s.ports&2&&s.ports&8))}));
// Quantize only the choice of a cached prior, never the gradient field or the
// support masks. CW region boundaries do not change architectural weights.
export const prior=field=>(x,y,z)=>{
  const key=field.styleBand(x,y,z);
  let value=bins.get(key);if(value)return value;
  const [enclosure,verticality,hydro,axiality]=[6,4,2,0].map(shift=>(((key>>shift)&3)+.5)/4);
  const w=Float64Array.from(STATES,s=>{
    const {closed,narrow,through}=profiles[s.id];
    const skin=s.skin===27?22+32*enclosure:s.skin===28?2+5*(1-enclosure):s.airMask?.045+.07*axiality:1;
    const gallery=skin*Math.pow(.035+.09*enclosure,closed)*Math.pow(.10+.38*enclosure,narrow)*(1+.72*axiality*through);
    switch(s.section){
      case 'mass':case 'air':case 'undercroft':return 1;
      case 'bridge_arch':return 16;case 'dome':case 'dome_oculus':return 8+8*verticality;
      case 'bridge':return s.approach?29:16;case 'bridge_portal':return s.faces.includes(163)?13:6;
      case 'gallery':case 'arcade':case 'open_hall':return s.role==='cloister'?skin*(.48+1.25*enclosure):gallery;
      case 'water':return (s.seatFace===null?1:.45)*(1+.9*hydro)*Math.pow(.1,closed);
      case 'court_floor':case 'court_water':return skin*16*Math.pow(.1,closed);
      case 'skylight':return 4+4*verticality;
      case 'nave_lo':case 'nave_hi':return s.terminal?.18+.42*(1-axiality):.85+7*axiality**2;
      case 'cistern_lo':case 'cistern_vault':return (1.7+4.4*hydro)*(s.pier?1.9:1);
      case 'cistern_oculus':return 65;
      case 'atrium_lo':case 'atrium_mid':case 'atrium_hi':return s.role.startsWith('loggia_')?1.4+3.1*verticality:skin*(.12+.86*verticality**2);
      case 'flight':case 'platform':return s.bridgeLanding?35:s.outdoor?10:s.wide?100:s.sharedLanding?2:1;
      default:throw Error(`Missing architectural prior: ${s.section}`);
    }
  });value={w,wl:Float64Array.from(w,n=>n*Math.log(n)),wallChance:.07+.11*enclosure};bins.set(key,value);return value;
};
export function* structuralWave({lengths,locked,seed,origin,weights,volumeAt,clearAt,apertureAt,stats,boundary,skeleton,active,prelocked}){
  const [nx,ny,nz]=lengths,n=nx*ny*nz,neighbors=new Int16Array(n*6).fill(-1),initial=new Uint32Array(n*WORDS),siteWeights=new Array(n);
  for(let i=0;i<n;i++){
    if(active&&!active[i])continue;const x=i%nx,z=Math.floor(i/nx)%nz,y=Math.floor(i/(nx*nz)),o=i*WORDS;
    const X=origin[0]+x,Y=origin[1]+y,Z=origin[2]+z,v=volumeAt(X,Y,Z);let air=0,solid=0,wet=0;
    for(let d=0;d<4;d++){
      const f=FACE[d],b=volumeAt(X+f[0],Y,Z+f[2]);
      if(exteriorVolume(b))air|=1<<d;if(b===V_MASS)solid|=1<<d;if(b===V_CISTERN)wet|=1<<d;
    }
    const allowed=domainFor(v,air,solid,volumeAt(X,Y+1,Z)===V_VOID,wet);siteWeights[i]=weights(X,Y,Z);initial.set(allowed,o);
    const apertures=apertureAt?.(X,Y,Z)??0;if(apertures){const lit=LIT_FACADES[apertures];for(let k=0;k<WORDS;k++)initial[o+k]&=lit[k];}
    if(v===V_VOID&&clearAt?.(X,Y,Z)){initial.fill(0,o,o+WORDS);initial[o]=1;}
    if(skeleton)for(let k=0;k<WORDS;k++)initial[o+k]&=SAFE_SKELETON[k];
    const fixed=prelocked?.[i]??-1;if(fixed>=0){if(!hasBit(initial.subarray(o,o+WORDS),fixed))throw Error(`Volume mismatch at ${X},${Y},${Z}`);initial.fill(0,o,o+WORDS);initial[o+(fixed>>>5)]=1<<(fixed&31);}
    const nb=[z?i-nx:-1,x+1<nx?i+1:-1,z+1<nz?i+nx:-1,x?i-1:-1,y+1<ny?i+nx*nz:-1,y?i-nx*nz:-1];
    for(let d=0;d<6;d++){const j=nb[d];if(j>=0&&(!active||active[j])){neighbors[6*i+d]=j;continue;}
      const s=locked(x,y,z,d);
      const [dx,dy,dz]=FACE[d];
      // Only the owner chooses these cells. Every outbound request must admit
      // a witness in the later owner, including beyond an overlapping boss.
      const neighbor=volumeAt(X+dx,Y+dy,Z+dz),row=s>=0?ARC_ROWS[s][OPPOSITE[d]]:boundary?EXTENSION_OUTWARD[d][v][neighbor]:null;
      if(s<0&&boundary&&d<4&&(apertures&1<<d)){const openRow=EXTENSION_OPEN[OPPOSITE[d]][neighbor][v];for(let k=0;k<WORDS;k++)initial[o+k]&=openRow[k];}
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
  const potential=new Uint16Array(ny);
  const lower=new Uint32Array(WORDS);for(const s of STATES)if(s.walkPorts&16)lower[s.id>>>5]|=1<<(s.id&31);
  function opportunity(y){const available=potential[Math.max(0,Math.min(ny-1,y))];return Math.min(3.2,Math.max(.60,Math.sqrt(nx*nz/(1+available))));}
  function choose(i,r){let total=0,traffic=0,last=0;const {w}=siteWeights[i];const x=i%nx,z=Math.floor(i/nx)%nz,y=Math.floor(i/(nx*nz));let same=0,adj=0;
    const o=i*WORDS;
    for(let p=0;p<used[i];p++){const j=live[o+p];for(let b=domain[o+j];b;b&=b-1){const id=32*j+lowIndex(b);if(trafficState[id])traffic+=w[id];else total+=w[id];}}
    if(traffic)for(let dz=-3;dz<=3;dz++)for(let dx=-3;dx<=3;dx++)if(Math.abs(dx)+Math.abs(dz)<=3&&x+dx>=0&&x+dx<nx&&z+dz>=0&&z+dz<nz)for(let dy=-1;dy<=1;dy++){
      if(y+dy<0||y+dy>=ny)continue;const q=i+dx+dz*nx+dy*nx*nz;if(count[q]!==1||!STATES[only[q]].flight)continue;
      if(dy)adj+=1/(1+Math.abs(dx)+Math.abs(dz));else same+=1/(1+Math.abs(dx)+Math.abs(dz));
    }
    const bias=Math.exp(Math.min(.9,.65*adj)-Math.min(5,5*same));
    // Normalise a family's mass after propagation: one remaining orientation
    // must not become hundreds of times likelier just because all ordinary
    // neighbours had very small prior weight. No slots or realised quotas.
    const scale=traffic&&total?total/traffic*.28*bias:1;
    const adjusted=scale*opportunity(y);total+=traffic*adjusted;
    let t=r*total;for(let p=0;p<used[i];p++){const j=live[o+p];for(let b=domain[o+j];b;b&=b-1){last=32*j+lowIndex(b);if((t-=w[last]*(trafficState[last]?adjusted:1))<=0)return last;}}return last;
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
  // Construct from the same certified request classes imposed on the earlier
  // owners. Fixed flange overlaps are requests too, and retain their words.
  const completion=new Int16Array(n).fill(-1),passage=new Uint8Array(n),wallCandidates=new Uint8Array(n);
  for(let i=0;i<n;i++){
    if(!siteWeights[i]||(prelocked?.[i]??-1)>=0)continue;
    const x=i%nx,z=Math.floor(i/nx)%nz,y=Math.floor(i/(nx*nz));
    const v=volumeAt(origin[0]+x,origin[1]+y,origin[2]+z);
    passage[i]=!exteriorVolume(v)&&v!==V_MASS;
    if((i&31)===31)yield;
  }
  for(let i=0;i<n;i++){
    if(!passage[i])continue;
    const x=i%nx,z=Math.floor(i/nx)%nz,y=Math.floor(i/(nx*nz));
    for(const d of [1,2]){
      const j=neighbors[6*i+d];if(j<0||!passage[j])continue;
      // Hash each free edge from its world-space west or north endpoint.
      const chance=(siteWeights[i].wallChance+siteWeights[j].wallChance)/2;
      if(unit(at(seed,origin[0]+x,origin[1]+y,origin[2]+z,0xbace+d))<chance){
        wallCandidates[i]|=1<<d;wallCandidates[j]|=1<<OPPOSITE[d];
      }
    }
    if((i&31)===31)yield;
  }
  function keepOpen(i,j,d){
    if(!(wallCandidates[i]&1<<d))return true;
    // Only close a passage if an adjacent square offers a permanent detour.
    // All three detour edges were ineligible for closing in the first pass.
    for(const side of d&1?[0,2]:[1,3]){
      const a=neighbors[6*i+side],b=neighbors[6*j+side];
      if(passage[a]&&passage[b]&&!(wallCandidates[i]&1<<side)&&!(wallCandidates[a]&1<<d)&&!(wallCandidates[j]&1<<side))return false;
    }
    return true;
  }
  for(let i=0;i<n;i++){
    if(!siteWeights[i])continue;
    const fixed=prelocked?.[i]??-1;
    if(fixed>=0){completion[i]=fixed;continue;}
    const x=i%nx,z=Math.floor(i/nx)%nz,y=Math.floor(i/(nx*nz));
    const X=origin[0]+x,Y=origin[1]+y,Z=origin[2]+z,v=volumeAt(X,Y,Z);
    let air=0,solid=0,wet=0,open=0;
    for(let d=0;d<4;d++){
      const [dx,,dz]=FACE[d],neighbor=volumeAt(X+dx,Y,Z+dz),j=neighbors[6*i+d];
      const id=j<0?locked(x,y,z,d):prelocked?.[j]??-1;
      if(exteriorVolume(neighbor))air|=1<<d;
      if(neighbor===V_MASS)solid|=1<<d;
      if(neighbor===V_CISTERN)wet|=1<<d;
      const openRequest=(apertureAt?.(X,Y,Z)??0)&1<<d|| (id<0?keepOpen(i,j,d):hasBit(EXTENSION_OPEN[d][v][neighbor],id));
      if(openRequest)open|=1<<d;
    }
    completion[i]=extensionFor(v,air,solid,wet,open);
    if((i&31)===31)yield;
  }
  // Validate against the original domain, which includes every external lock,
  // material requirement, overlap and outbound contract. Check internal arcs
  // separately. If the kit or ownership changes, surface a proof violation.
  for(let i=0;i<n;i++){
    if(!siteWeights[i])continue;
    const id=completion[i];
    if(!hasBit(initial.subarray(i*WORDS,(i+1)*WORDS),id))throw Error(`Invalid extension domain at ${origin} site ${i}`);
    for(let d=0;d<6;d++){
      const j=neighbors[6*i+d];
      if(j>=0&&!hasBit(ARC_ROWS[id][d],completion[j]))throw Error(`Invalid extension edge at ${origin} site ${i} direction ${d}`);
    }
    if((i&31)===31)yield;
  }
  stats.completions++;
  return completion;
}
