// Column bases of the 24 proper rotations. Opposite faces are adjacent indices.
export const FACE = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
export const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const unit = v => { const n=Math.hypot(...v)||1; return v.map(x=>x/n); };
export const local = (basis,v) => basis.map(a=>dot(a,v));
export const global = (basis,v) => [0,1,2].map(i=>basis[0][i]*v[0]+basis[1][i]*v[1]+basis[2][i]*v[2]);
const faceIndex = v => FACE.findIndex(f=>dot(f,v)===1);
export const ROT=[];
for(const up of FACE) for(const x of FACE) if(!dot(x,up)) ROT.push([x,up,cross(x,up)]);
export const CELL=6, SIDE=8;
export const families=['landing','gallery','veranda','shoji','colonnade','tea-room','roofed'];
const paths=[[5],[5,4],[5,0],[5,0,1],[5,4,0,1]];
export const modules=[{family:'void',ports:[]}];
for(const family of families) for(const path of paths) modules.push({family,ports:path.map(f=>[f,2])});
modules.push({family:'turnstair',ports:[[5,2],[2,5]]},{family:'twist',ports:[[5,2],[4,0]]},{family:'inversion',ports:[[5,2],[4,3]]});
// The same face signature means exactly the same deck and handrail section,
// including its up vector. Closed faces contain no boundary geometry.
export const states=[], labels=[], byUp=FACE.map(()=>[]), hinges=[];
for(let id=0;id<modules.length;id++) for(let r=0;r<(id?24:1);r++) {
  const basis=ROT[r], sig=Array(6).fill(0), up=faceIndex(basis[1]);
  for(const [f,u] of modules[id].ports) sig[faceIndex(global(basis,FACE[f]))]=1+faceIndex(global(basis,FACE[u]));
  const k=states.length; states.push({id,r,up,word:id|(r<<6),ports:sig}); labels.push(sig);
  if(id>=36) hinges.push(k); else if(id) byUp[up].push(k);
}
export const unpack = word=>({id:word&63,rot:(word>>>6)&31,light:(word>>>11)&255,variation:word>>>19});
export function hash(x,y,z,seed=0){
  let h=Math.imul(x,0x1f123bb5)^Math.imul(y,0x5f356495)^Math.imul(z,0x2c1b3c6d)^seed;
  h=Math.imul(h^(h>>>16),0x7feb352d); h=Math.imul(h^(h>>>15),0x846ca68b);return (h^(h>>>16))>>>0;
}
export function seedNumber(text){let h=2166136261; for(const c of text) h=Math.imul(h^c.codePointAt(0),16777619); return h>>>0;}
// Randomly oriented, band-limited 3-D waves. Long wavelengths set weights,
// not boundaries. The GPU samples these same coefficients outside fine coverage.
export function waves(seed){return Array.from({length:12},(_,i)=>{
  const n=k=>hash(i,k,37,seed)/4294967296, dir=unit([n(0)*2-1,n(1)*2-1,n(2)*2-1]);
  return [...dir.map(x=>x*(.055+.084*n(3))),n(4)*6.283185];
});}
export function fieldAt(w,x,y,z){
  const wv=w.map(a=>Math.sin(a[0]*x+a[1]*y+a[2]*z+a[3]));
  const density=Math.max(.003,Math.min(.99,.48+.32*(wv[0]+wv[1]+wv[2])+.15*wv[3]));
  const g=[wv[4]+.57*wv[5],wv[6]+.57*wv[7],wv[8]+.57*wv[9]];
  let axis=0; for(let i=1;i<3;i++)if(Math.abs(g[i])>Math.abs(g[axis]))axis=i;
  const up=axis*2+(g[axis]<0?1:0), height=[x,y,z][axis];
  // Neighbouring timbers share an eave rhythm without forcing sealed levels.
  const terrace=.57+.43*Math.cos(height*2.08+wv[10]+wv[11]);
  return {density:density*(.28+.72*terrace),up,sheet:true,style:wv[10]+wv[11]};
}
