import {ALL,OPEN_CEILING,BYTE_ROWS,ARC_ROWS,SPARSE_ROWS,STATES,WORDS} from './world-native-rules.js';
import {materialField} from './world-native-macro.js';
import {OPPOSITE,FACE} from './world-native-grid.js';
import {at,unit} from './world-native-hash.js';
const lowIndex=b=>31-Math.clz32(b&-b);
const stamp=new Uint32Array(SPARSE_ROWS.length);let epoch=0;
function project(src,atWord,d,out,live,used){
  out.fill(0);const now=++epoch,table=BYTE_ROWS[d];
  for(let n=0;n<used;n++){const w=live[atWord+n];for(let v=src[atWord+w],g=4*w;v;v>>>=8,g++){
    const group=table[g];for(let b=group.lut[v&255];b;b&=b-1){const id=group.row[lowIndex(b)];if(stamp[id]===now)continue;stamp[id]=now;const row=SPARSE_ROWS[id];for(let k=0;k<row.length;k+=2)out[row[k]]|=row[k+1];}
  }}
}
const traits=STATES.map(s=>{
  const n=[0,0,0,0];for(const k of s.corners)n[k]++;
  let coherence=0;for(let i=0;i<8;i++)for(const d of [1,2,4])if(!(i&d)&&s.corners[i]===s.corners[i|d]&&s.corners[i]!==1)coherence+=d===4?.71:.68;
  return {n,role:s.role,coherence};
});
export function prior(fields){
  const [court,arcade,cistern,terrace]=fields,logs=[-.27+1.35*(court-.5),.05,.38+1.25*(arcade-.5),-.18+1.8*(cistern-.5)];
  const w=new Float64Array(STATES.length),wl=new Float64Array(w.length);
  for(let i=0;i<w.length;i++){
    const {n,role,coherence}=traits[i];let l=coherence;for(let j=0;j<4;j++)l+=n[j]*logs[j];
    const f=role==='stair'||role==='landing'?.32+1.05*terrace:role==='lantern'||role==='skylight'?.06:role==='vault'?2:role==='arcade'||role==='enfilade'?2+2*arcade:role==='loggia'?2+2*court:role==='waterhall'?2+3*cistern:1;
    w[i]=Math.exp(l)*f;wl[i]=w[i]*Math.log(w[i]);
  }
  const measured=ids=>{let sum=0,sl=0,count=0;for(let i=0;i<w.length;i++)if(ids[i>>>5]&(1<<(i&31))){sum+=w[i];sl+=wl[i];count++;}return {sum,count,H:Math.log(sum)-sl/sum};};
  return {w,wl,measured};
}
// Queue-based arc consistency on a single rectangular feature. Recording
// changed words instead of whole boards bounds the cost of a failed choice.
const envelopeCache=new Map(),cornerMasks=new Uint8Array(8);
function envelope(material,x,y,z,boundary){
  // Four bits per corner, four seats and one throat bit fit an exact Number.
  let key=0,allInside=true,needsSeats=true;
  for(let q=0;q<8;q++){
    const m=cornerMasks[q]=material(x+(q&1),y+(q>>2),z+(q>>1&1));
    key=key*16+m;if(m!==2)allInside=false;if(q<4&&!(m&9))needsSeats=false;
  }
  let seats=0;
  if(needsSeats)for(let d=0;d<4;d++){
    const [dx,,dz]=FACE[d];for(let q=0;q<4;q++)if(!(material(x+dx+(q&1),y,z+dz+(q>>1))&9)){seats|=1<<d;break;}
  }
  const throat=!boundary||allInside;
  key=key*32+2*seats+Number(throat);
  let bits=envelopeCache.get(key);if(!bits){bits=new Uint32Array(WORDS);
    for(const s of STATES)if(!(s.anchorMask&~seats)&&(throat||s.faces[4]<256&&s.faces[5]<256)&&s.corners.every((k,q)=>cornerMasks[q]&(1<<k)))bits[s.id>>>5]|=1<<(s.id&31);
    if(envelopeCache.size>=8192)envelopeCache.delete(envelopeCache.keys().next().value);
    envelopeCache.set(key,bits);
  }return bits;
}
export function* structuralWave({lengths,locked,seed,origin,weights,stats,boundary}){
  const material=boundary===undefined?null:materialField(seed);
  const [nx,ny,nz]=lengths,n=nx*ny*nz,neighbors=new Int16Array(n*6).fill(-1),initial=new Uint32Array(n*WORDS);
  for(let i=0;i<n;i++){
    const x=i%nx,z=Math.floor(i/nx)%nz,y=Math.floor(i/(nx*nz)),o=i*WORDS;
    initial.set(material?envelope(material,origin[0]+x,origin[1]+y,origin[2]+z,boundary):ALL,o);const nb=[z?i-nx:-1,x+1<nx?i+1:-1,z+1<nz?i+nx:-1,x?i-1:-1,y+1<ny?i+nx*nz:-1,y?i-nx*nz:-1];
    for(let d=0;d<6;d++){neighbors[6*i+d]=nb[d];if(nb[d]>=0)continue;const s=locked(x,y,z,d);if(s<0)continue;const row=ARC_ROWS[s][OPPOSITE[d]];for(let w=0;w<WORDS;w++)initial[o+w]&=row[w];}
  }
  const {w,wl}=weights,domain=new Uint32Array(initial.length),entropy=new Float64Array(n),sums=new Float64Array(n),count=new Uint16Array(n),only=new Uint16Array(n),jitter=new Float64Array(n);
  const queue=new Int16Array(n+1),pending=new Uint8Array(n),out=new Uint32Array(WORDS);let front=0,tail=0,trail=[],record=false;
  function enqueue(i){if(!pending[i]){queue[tail]=i;tail=(tail+1)%queue.length;pending[i]=1;}}
  const live=new Uint16Array(domain.length),used=new Uint16Array(n),base=boundary&&ny===1?OPEN_CEILING:ALL;
  let baseMeasure;const baseWords=[];for(let j=0;j<WORDS;j++)if(base[j])baseWords.push(j);
  function measure(i,rebuild=true){
    const o=i*WORDS;let k=0,s=0,sl=0,id=0,nw=0;
    for(let p=0,end=rebuild?WORDS:used[i];p<end;p++){
      const j=rebuild?p:live[o+p],bits=domain[o+j];if(!bits)continue;live[o+nw++]=j;
      for(let b=bits;b;b&=b-1){id=32*j+lowIndex(b);k++;s+=w[id];sl+=wl[id];}
    }
    used[i]=nw;count[i]=k;sums[i]=s;only[i]=id;entropy[i]=k>1?Math.log(s)-sl/s+jitter[i]:Infinity;
  }
  function intersect(i,mask){let changed=false;const o=i*WORDS;for(let p=0;p<used[i];p++){const j=live[o+p],v=domain[o+j],a=(v&mask[j])>>>0;if(v===a)continue;if(record)trail.push(o+j,v);domain[o+j]=a;changed=true;}if(changed){measure(i,false);enqueue(i);}return count[i]>0;}
  function ac(){while(front!==tail){const i=queue[front];front=(front+1)%queue.length;pending[i]=0;for(let d=0;d<6;d++){
    const j=neighbors[i*6+d];if(j<0)continue;stats.propagations++;
    if(count[j]===1&&count[i]>1)continue;
    if(count[i]===1){if(!intersect(j,ARC_ROWS[only[i]][d]))return false;}
    else{project(domain,i*WORDS,d,out,live,used[i]);if(!intersect(j,out))return false;}
  }}return true;}
  function resetQueue(){front=tail=0;pending.fill(0);}
  function undo(mark){const dirty=new Set();while(trail.length>mark){const v=trail.pop(),p=trail.pop();domain[p]=v;dirty.add(Math.floor(p/WORDS));}resetQueue();for(const i of dirty)measure(i);}
  function choose(i,r){let t=r*sums[i],last=0;for(let j=0;j<WORDS;j++)for(let b=domain[i*WORDS+j];b;b&=b-1){last=32*j+lowIndex(b);if((t-=w[last])<=0)return last;}return last;}
  const salt=at(seed,...origin,0x57f9),blank=new Uint32Array(WORDS),limit=128;
  for(let attempt=0;attempt<5;attempt++){
    if(attempt)stats.restarts++;domain.set(initial);record=false;trail=[];resetQueue();let serial=0,backs=0;
    for(let i=0;i<n;i++){
      jitter[i]=unit(at(salt,i,attempt,0,199))*1e-8;
      const o=i*WORDS;let whole=true;for(let j=0;j<WORDS;j++)if(initial[o+j]!==base[j]){whole=false;break;}
      if(whole){baseMeasure??=weights.measured(base);used[i]=baseWords.length;live.set(baseWords,o);sums[i]=baseMeasure.sum;count[i]=baseMeasure.count;entropy[i]=baseMeasure.H+jitter[i];if(base!==ALL)enqueue(i);}
      else{measure(i);if(!count[i])throw Error(`Empty locked domain at ${origin} site ${i}`);enqueue(i);}
    }
    if(!ac())throw Error(`Incompatible lower-dimensional interfaces at ${origin}`);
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
