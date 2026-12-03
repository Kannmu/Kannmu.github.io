// Each level stores the farthest covered depth. A sky sample (zero) prevents
// rejection; padding non-power-of-two input with sky is conservative as well.
export async function compileOcclusion(d) {
  return Promise.all([true,false].map(base => {
    const module=d.createShaderModule({label:'Reverse-Z minimum reduction',code:`
      @group(0) @binding(0) var src:${base?'texture_depth_2d':'texture_2d<f32>'};
      @group(0) @binding(1) var dst:texture_storage_2d<r32float,write>;
      @compute @workgroup_size(8,8) fn reduce(@builtin(global_invocation_id) id:vec3u){
        if any(id.xy>=textureDimensions(dst)){return;}let dim=textureDimensions(src);var d=1.;
        let step=${base?'1u':'2u'};let start=id.xy*step;
        for(var y=0u;y<step;y++){for(var x=0u;x<step;x++){
          let p=start+vec2u(x,y);${base?'if any(p>=dim){d=0.;continue;}':''}
          d=min(d,textureLoad(src,min(p,dim-1u),0)${base?'':'.x'});
        }}textureStore(dst,id.xy,vec4f(d));}`});
    const C=GPUShaderStage.COMPUTE;
    const layout=d.createBindGroupLayout({entries:[{binding:0,visibility:C,texture:{sampleType:base?'depth':'unfilterable-float'}},
      {binding:1,visibility:C,storageTexture:{format:'r32float'}}]});
    return d.createComputePipelineAsync({label:base?'Exact hardware depth':'2x2 reverse-Z min',layout:d.createPipelineLayout({bindGroupLayouts:[layout]}),compute:{module,entryPoint:'reduce'}});
  }));
}
const dirs=[[0,0,-1],[1,0,0],[0,0,1],[-1,0,0],[0,1,0],[0,-1,0]];
const opposite=[2,3,0,1,5,4];
const key=(x,y,z)=>`${x},${y},${z}`;
export const chunkKey=s=>key(s.cx,s.cy??0,s.cz);
export function neighbor(map,s,x,y,z){
  if ((x|y|z)<0 || x>7 || y>7 || z>7) s=map.get(key(s.cx+(x>>3),(s.cy??0)+(y>>3),s.cz+(z>>3)));
  return s?.tiles[((y&7)<<6)|((z&7)<<3)|(x&7)]??0;
}
export function hiddenFaces(map,s,cell,code,sealed){
  let mask=0;const r=(code>>8)&3;
  for(let face=0;face<6;face++){
    const side=face<4?(face+r)&3:face;const d=dirs[side];
    const adj=neighbor(map,s,(cell&7)+d[0],(cell>>6)+d[1],((cell>>3)&7)+d[2]);
    const other=opposite[side], local=other<4?(other-((adj>>8)&3)+4)&3:other;
    if((sealed[(adj&255)-1]??0)&(1<<local))mask|=1<<face;
  }
  return mask;
}
// Flood directed entry faces, not just chunks. Missing chunks are transparent:
// leaving residency can re-enter from any exterior face, never hiding a real wall.
export function reachable(map,position){
  const t=position.map(v=>Math.floor(v/4)),center=map.get(key(...t.map(v=>Math.floor(v/8))));
  if(!center)return null;
  const cell=(t[0]&7)|((t[2]&7)<<3)|((t[1]&7)<<6),queue=[],entered=new Map(),seen=new Set([center]);
  const enqueue=(s,f)=>{const bits=entered.get(s)??0;if(!(bits&(1<<f))){entered.set(s,bits|1<<f);queue.push([s,f]);seen.add(s);}};
  const adj=(s,f)=>{const d=dirs[f];return map.get(key(s.cx+d[0],(s.cy??0)+d[1],s.cz+d[2]));};
  let escaped=false;
  const exit=(s,f)=>{const n=adj(s,f);if(n)enqueue(n,opposite[f]);else escaped=true;};
  const start=center.portalCells?.[cell]??63;
  for(let f=0;f<6;f++)if(start&(1<<f))exit(center,f);
  let exterior=false;
  for(let j=0;j<queue.length || (escaped&&!exterior);j++){
    if(escaped&&!exterior){exterior=true;for(const s of map.values())for(let f=0;f<6;f++)if(!adj(s,f))enqueue(s,f);}
    if(j>=queue.length)break;
    const [s,from]=queue[j]; const mask=s.connectivity??32767;
    for(let a=0,bit=0;a<6;a++)for(let b=a+1;b<6;b++,bit++)if((a===from||b===from)&&(mask&(1<<bit)))exit(s,a===from?b:a);
  }
  return seen;
}
