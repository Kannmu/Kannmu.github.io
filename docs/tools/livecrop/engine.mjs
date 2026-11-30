// LiveCrop Lite 1.0.0. The same descriptor is used by train.py on Niu-Lab.
export const SIDE = 96, VERSION = '1.0.0';
const D = 128, H = 24, C = 8, STRIDE = (SIDE+1)*C;
const MODEL = 'model-v1-dd37f4e0.bin';
const DIGEST = 'dd37f4e06fa6e9fd2fb72117e392dad1a9105d0642e2e8fe6385ff31f27374da';
export function unpack(buffer) {
  const v = new DataView(buffer);
  if (v.byteLength !== 6762 || v.getUint32(0) !== 0x4c434c31 || v.getUint16(4,true)!==D || v.getUint16(6,true)!==H) throw Error('model');
  const f = new Float32Array((v.byteLength-8)/2);
  for (let k=0;k<f.length;k++) {
    const n=v.getUint16(8+2*k,true), e=(n>>>10)&31, m=n&1023;
    if (e===31) throw Error('model');
    f[k]=(n&0x8000?-1:1)*(e?2**(e-15)*(1+m/1024):m*2**-24);
  }
  let at=0; const part=n=>f.subarray(at,at+=n);
  return {mean:part(D),scale:part(D),w:part(D*H),bias:part(H),out:part(H),last:part(1)[0]};
}
let loading;
export function loadModel() {
  return loading ??= (async()=>{
    const res=await fetch(new URL(MODEL,import.meta.url));
    if(!res.ok) throw Error('model');
    const buf=await res.arrayBuffer();
    if(globalThis.crypto?.subtle){
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf)),n=>n.toString(16).padStart(2,'0')).join('');
      if(hash!==DIGEST) throw Error('model');
    }
    return unpack(buf);
  })().catch(e=>{loading=null;throw e;});
}

export function makeTable(rgba) {
  const N=SIDE*SIDE;
  if(rgba.length!==4*N) throw Error('pixels');
  const lum=new Float64Array(N), mean=[0,0,0], table=new Float64Array((SIDE+1)*STRIDE);
  for(let i=0;i<N;i++){
    const a=i*4; for(let c=0;c<3;c++)mean[c]+=rgba[a+c];
    lum[i]=(.299*rgba[a]+.587*rgba[a+1]+.114*rgba[a+2])/255;
  }
  for(let c=0;c<3;c++)mean[c]/=N*255;
  const row=new Float64Array(C), channels=new Float64Array(C);
  for(let y=0;y<SIDE;y++){
    row.fill(0);
    for(let x=0;x<SIDE;x++){
      const i=y*SIDE+x, a=i*4, r=rgba[a]/255,g=rgba[a+1]/255,b=rgba[a+2]/255;
      const dx=x===0?lum[i+1]-lum[i]:x===SIDE-1?lum[i]-lum[i-1]:(lum[i+1]-lum[i-1])/2;
      const dy=y===0?lum[i+SIDE]-lum[i]:y===SIDE-1?lum[i]-lum[i-SIDE]:(lum[i+SIDE]-lum[i-SIDE])/2;
      const contrast=(Math.abs(r-mean[0])+Math.abs(g-mean[1])+Math.abs(b-mean[2]))/3;
      channels[0]=lum[i]; channels[1]=Math.max(r,g,b)-Math.min(r,g,b);channels[2]=r-g;channels[3]=b-g;
      channels[4]=Math.abs(dx);channels[5]=Math.abs(dy);channels[6]=contrast;channels[7]=Math.min(1,4*(channels[4]+channels[5])+contrast);
      const j=(y+1)*STRIDE+(x+1)*C;
      for(let c=0;c<C;c++){row[c]+=channels[c];table[j+c]=row[c]+table[j+c-STRIDE];}
    }
  }
  return table;
}

export function scoreBox(model, table, box, geo=true) {
  const [l,t,r,b]=box, v=new Float32Array(D);
  const edge=(a,b,k)=>Math.max(0,Math.min(SIDE,Math.floor((a+(b-a)*k/4)*SIDE+.5)));
  for(let y=0;y<4;y++)for(let x=0;x<4;x++){
    const x0=Math.min(SIDE-1,edge(l,r,x)),y0=Math.min(SIDE-1,edge(t,b,y));
    const x1=Math.max(x0+1,edge(l,r,x+1)),y1=Math.max(y0+1,edge(t,b,y+1));
    const area=(x1-x0)*(y1-y0);
    for(let c=0;c<C;c++){
      const i=(y*4+x)*C+c;
      const sum=table[y1*STRIDE+x1*C+c]-table[y0*STRIDE+x1*C+c]-table[y1*STRIDE+x0*C+c]+table[y0*STRIDE+x0*C+c];
      v[i]=(sum/area-model.mean[i])*model.scale[i];
    }
  }
  let s=model.last;
  for(let j=0;j<H;j++){
    let a=model.bias[j];for(let i=0;i<D;i++)a+=model.w[j*D+i]*v[i];
    s+=Math.max(a,0)*model.out[j];
  }
  return geo?s+12*Math.sqrt((r-l)*(b-t))-8*Math.hypot(l+r-1,t+b-1):s;
}
export function pixelBox(box,width,height) {
  const [l,t,r,b]=box;
  const x=Math.min(width-1,Math.max(0,Math.round(l*width))),y=Math.min(height-1,Math.max(0,Math.round(t*height)));
  return {x,y,width:Math.max(1,Math.min(width,Math.round(r*width))-x),height:Math.max(1,Math.min(height,Math.round(b*height))-y)};
}
function overlap(a,b){
  const inter=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
  return inter/((a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-inter);
}
export function suggest(model, pixels, width, height, ratio=1) {
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||Math.min(width,height)<1||!Number.isFinite(ratio)||ratio<0)throw Error('dimensions');
  const table=makeTable(pixels),relative=(ratio||width/height)*height/width;
  const mw=Math.min(1,relative),mh=Math.min(1,1/relative),candidates=[],seen=new Set();
  const positions=[.5,.25,.75,0,1];
  for(const z of [1,.90,.80,.70])for(const v of positions)for(const u of positions){
    const w=z*mw,h=z*mh,x=u*(1-w),y=v*(1-h),box=[x,y,x+w,y+h];
    const rect=pixelBox(box,width,height),key=[rect.x,rect.y,rect.width,rect.height].join(':');
    if(seen.has(key))continue;seen.add(key);
    candidates.push({box,rect,score:scoreBox(model,table,box)});
  }
  candidates.sort((a,b)=>b.score-a.score);
  const choices=[];for(const item of candidates){if(choices.every(p=>overlap(p.box,item.box)<.81))choices.push(item);if(choices.length===3)break;}
  return {choices,candidates:candidates.length};
}
export async function infer(pixels,w,h,ratio){return suggest(await loadModel(),pixels,w,h,ratio);}
