import { buffer, BUCKETS } from './gpu-raster-atlas.js';
import { chunkKey, compileOcclusion, hiddenFaces, reachable } from './gpu-raster-hiz.js';
import { vertex, cull } from './gpu-raster-wgsl.js';
import { previewComposite, primerFragment } from './city-material.js';

export const MULTI='chromium-experimental-multi-draw-indirect';
const pow2=n=>2**Math.ceil(Math.log2(Math.max(1,n)));
const resource=r=>r instanceof GPUBuffer?{buffer:r}:r;
const bind=(d,layout,rs)=>d.createBindGroup({layout,entries:rs.map(([binding,r])=>({binding,resource:resource(r)}))});
const all=(d,p,rs)=>bind(d,p.getBindGroupLayout(0),rs.map((r,i)=>[i,r]));
const depthState=depthCompare=>({format:'depth32float',depthWriteEnabled:true,depthCompare});
export async function compilePrimer(d,format){
  const module=d.createShaderModule({label:'Packed LOD2 startup',code:vertex+primerFragment});
  const primer=await d.createRenderPipelineAsync({label:'Immediate shared geometry',layout:'auto',vertex:{module,entryPoint:'pull',constants:{PRIMER:true}},fragment:{module,entryPoint:'prime',targets:[{format}]},primitive:{cullMode:'back'},depthStencil:depthState('greater-equal')});
  return {primer};
}
export async function compileRaster(d,format){
  const c=d.createShaderModule({label:'Chunk visibility and meshlet collection',code:cull});
  const v=d.createShaderModule({label:'32-bit triangle visibility',code:vertex});
  const f=d.createShaderModule({label:'Visibility material resolve',code:previewComposite});
  const C=GPUShaderStage.COMPUTE;
  const cullLayout=d.createPipelineLayout({bindGroupLayouts:[d.createBindGroupLayout({entries:[
    'uniform','storage','read-only-storage','storage','storage','storage','storage',null,'storage',
  ].map((type,binding)=>({binding,visibility:C,...(type?{buffer:{type}}:{texture:{sampleType:'unfilterable-float'}})}))})]});
  const compute=entryPoint=>d.createComputePipelineAsync({label:entryPoint,layout:cullLayout,compute:{module:c,entryPoint}});
  const surface=cullMode=>d.createRenderPipelineAsync({label:`Hardware visibility (${cullMode})`,layout:'auto',vertex:{module:v,entryPoint:'pull'},fragment:{module:v,entryPoint:'visibilityPixel',targets:[{format:'r32uint'}]},primitive:{cullMode},depthStencil:depthState('greater')});
  const compose=entryPoint=>d.createRenderPipelineAsync({label:entryPoint,layout:'auto',vertex:{module:f,entryPoint:'screen'},fragment:{module:f,entryPoint,targets:[{format}]}});
  const [single,chunks,counters,solid,inspect,reduction,preview,wire]=await Promise.all([compute('collect'),compute('chunks'),compute('counters'),surface('back'),surface('none'),compileOcclusion(d),compose('shade'),compose('inspectPixel')]);
  const winners=await d.createComputePipelineAsync({label:'Recover pixel-visible pages',layout:'auto',compute:{module:c,entryPoint:'winners'}});
  const neighbors=await d.createComputePipelineAsync({label:'Dirty cell boundary masks',layout:'auto',compute:{module:c,entryPoint:'neighborMasks'}});
  return {single,chunks,counters,solid,inspect,reduction,preview,wire,winners,neighbors};
}
const strides=2064, statsBytes=48;
const cmdTemplate=()=>{
  const a=new Uint32Array(40);for(let i=0;i<9;i++)a.set([BUCKETS[i%3]*3,0,i*192,0],4*i);
  a.set([0,1,1,0],36);return a;
};
export class Raster {
  constructor(d,pipes,atlas){
    this.d=d;this.p=pipes;this.atlas=atlas;this.slots=[];this.ids=new Map();this.byKey=new Map();this.costs=new WeakMap();this.changed=new Set();
    this.bank=0;this.epoch=2;this.frameNumber=0;this.sequence=0;this.published=0;this.readback=[];this.recount=true;this.resetHistory=true;
    const U=GPUBufferUsage;this.u=buffer(d,'Floating-origin camera',272,U.UNIFORM|U.COPY_DST);
    this.ripples=new Float64Array(32); this.ripples.fill(-1e9); this.rippleIndex=0;
    this.cameraWords=new Float32Array(68); this.cameraFlags=new Uint32Array(this.cameraWords.buffer);
    this.resizeSlots(8);
  }
  prepareIndirect(){if(this.args)return;const d=this.d,U=GPUBufferUsage,t=cmdTemplate();
    this.args=buffer(d,'History A/B, newly exposed draw commands and dispatch',160,U.STORAGE|U.INDIRECT|U.COPY_SRC|U.COPY_DST,t);
    this.reset=buffer(d,'Empty meshlet commands',160,U.COPY_SRC,t);
    this.dispatch=buffer(d,'Nonempty-cell indirect dispatch',16,U.INDIRECT|U.COPY_DST);
    this.stats=buffer(d,'Visibility counters',statsBytes,U.STORAGE|U.COPY_SRC|U.COPY_DST);
    this.readback=Array.from({length:3},()=>buffer(d,'15-frame visibility snapshot',statsBytes,U.MAP_READ|U.COPY_DST));
  }
  resizeSlots(n){this.world?.destroy();this.work?.destroy();this.capacity=n;const U=GPUBufferUsage;
    this.world=buffer(this.d,'Sparse cell and portal records',n*strides*4,U.STORAGE|U.COPY_DST);
    this.adjacency?.destroy();this.adjacency=buffer(this.d,'Dense sealed-face lookup and changed chunks',n*521*4,U.STORAGE|U.COPY_DST);
    this.work=buffer(this.d,'Surviving chunk workgroups',n*8*8,U.STORAGE);
    this.bindDirty=true;for(const s of this.ids.keys())this.changed.add(s);
  }
  markNeighbors(s){this.changed.add(s);for(const [x,y,z] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){
    const n=this.byKey.get(`${s.cx+x},${(s.cy??0)+y},${s.cz+z}`);if(n)this.changed.add(n);
  }}
  install(s){if(this.ids.has(s))return;if(!(s.tiles instanceof Uint16Array)||s.tiles.length!==512)throw Error('Expected compact 8x8x8 cells');
    let ix=this.slots.indexOf(null);if(ix<0)ix=this.slots.length;if(ix>=this.capacity)this.resizeSlots(this.capacity*2);
    this.slots[ix]=s;this.generations??=[];this.generations[ix]=((this.generations[ix]??0)+1)&4095;this.ids.set(s,ix);this.byKey.set(chunkKey(s),s);this.markNeighbors(s);this.recount=true;
  }
  drop(s){const ix=this.ids.get(s);if(ix===undefined)return;this.markNeighbors(s);this.changed.delete(s);this.byKey.delete(chunkKey(s));this.ids.delete(s);this.slots[ix]=null;
    this.d.queue.writeBuffer(this.world,ix*strides*4,new Uint32Array(16));while(this.slots.length&&!this.slots.at(-1))this.slots.pop();this.recount=true;
  }
  setAtlas(a){this.atlas.destroy();this.atlas=a;this.costs=new WeakMap();this.recount=this.bindDirty=true;for(const s of this.ids.keys())this.changed.add(s);}
  prepareChunk(s){const a=this.atlas,data=new Uint32Array(2048),sizes=[0,0,0],min=[8,8,8],max=[0,0,0];let n=0,stamps=0,water=false;
    const cells=s.indices;
    for(let j=0;j<(cells?.length??512);j++){
      const i=cells?cells[j]:j,code=s.tiles[i],id=(code&255)-1;if(id<=0)continue;const cost=a.costs[id];if(!cost)throw Error(`Missing module ${id}`);
      const mask=!this.p.single?hiddenFaces(this.byKey,s,i,code,a.sealed):0;
      data.set([i,code,mask,stamps],4*n++);
      for(let b=0;b<3;b++)sizes[b]+=cost[b];
      if(!s.skyline)stamps+=cost[3];water||=a.water[id];
      const p=[i&7,i>>6,(i>>3)&7];for(let d=0;d<3;d++){min[d]=Math.min(min[d],p[d]);max[d]=Math.max(max[d],p[d]+1);}
    }
    const c={data:data.subarray(0,n*4),n,sizes,stamps,water,min:s.bounds?.subarray(0,3)??min,max:s.bounds?.subarray(3)??max,base:0};this.costs.set(s,c);return c;
  }
  coarseList(s,slot,c,out,frame){let triangles=0,instances=0;const a=this.atlas;
    for(let j=0;j<c.n;j++){const i=c.data[j*4],word=c.data[j*4+1],mask=c.data[j*4+2];
      if(frame){const p=[s.cx*32+4*(i&7)+2-frame.position[0],(s.cy??0)*32+4*(i>>6)+2-frame.position[1],s.cz*32+4*((i>>3)&7)+2-frame.position[2]];
        const dot=b=>p[0]*b[0]+p[1]*b[1]+p[2]*b[2];const z=dot(frame.forward),r=3.56;
        if(z+r<frame.near||Math.abs(dot(frame.right))>z*frame.tanX+r*Math.hypot(1,frame.tanX)||Math.abs(dot(frame.up))>z*frame.tanY+r*Math.hypot(1,frame.tanY)||Math.hypot(...p)>frame.fogFar+r)continue;
      }
      const o=((word&255)-1)*12+8,start=a.levels[o],n=a.levels[o+1];let any=false;
      for(let k=0;k<n;k++){const p=start+k;const m=a.pageMeta[p];const face=(m&15)|((m&16)<<1)|((m&32)>>1);if(mask&face)continue;
        out[a.pageBuckets[p]].push(slot*512+j,p|(2<<24));triangles+=a.pages[p*2+1]/3;any=true;
      }if(any)instances++;
    }return [triangles,instances];
  }
  updateWorld(frame){
    const topology=this.recount;
    if(topology){let stamps=0;const caps=[0,0,0];
      for(const [s,slot] of this.ids){let c=this.costs.get(s);const dirty=this.changed.has(s)||!c;
        if(dirty){c=this.prepareChunk(s);if(c.n)this.d.queue.writeBuffer(this.world,(slot*strides+16)*4,c.data);
          if(this.p.single){const adj=new Uint32Array(520);let f=0;
            for(const [x,y,z] of [[0,0,-1],[1,0,0],[0,0,1],[-1,0,0],[0,1,0],[0,-1,0]]){
              const n=this.byKey.get(`${s.cx+x},${(s.cy??0)+y},${s.cz+z}`);adj[f++]=n?this.ids.get(n)+1:0;}
            for(let t=0;t<512;t++){const code=s.tiles[t];adj[8+t]=code|((this.atlas.sealed[(code&255)-1]??0)<<16);}
            this.d.queue.writeBuffer(this.adjacency,slot*520*4,adj);
          }}
        if(c.base!==stamps||dirty)c.invalid=this.epoch;
        c.base=stamps;stamps+=c.stamps;for(let b=0;b<3;b++)caps[b]+=c.sizes[b];
      }
      const required=caps.map(n=>Math.max(1,n));
      if(!this.caps||required.some((n,b)=>n>this.caps[b])){
        this.caps=required.map(pow2);this.offsets=[0,this.caps[0],this.caps[0]+this.caps[1]];this.stride=this.caps.reduce((a,b)=>a+b);
        const size=this.stride*3*8;if(size>this.d.limits.maxStorageBufferBindingSize||this.stride*3>=2**26)throw Error('Resident visibility list exceeds device limits');
        this.list?.destroy();this.list=buffer(this.d,'Two temporal page lists and newly exposed pages',size,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST);this.bindDirty=this.resetHistory=true;
      }
      if(!this.stamp||this.stamp.size<stamps*8){this.stamp?.destroy();this.stamp=buffer(this.d,'Page generation and LOD history',pow2(stamps)*8,GPUBufferUsage.STORAGE);this.bindDirty=true;}
      this.neighborCount=this.changed.size;if(this.p.single&&this.neighborCount)this.d.queue.writeBuffer(this.adjacency,this.capacity*520*4,Uint32Array.from(this.changed,s=>this.ids.get(s)));
      this.changed.clear();this.recount=false;
    }
    const cell=frame.position.map(v=>Math.floor(v/4)).join(',');
    if(topology||cell!==this.cellKey){this.pvs=reachable(this.byKey,frame.position);this.cellKey=cell;}
    const origin=frame.origin;
    if(topology||cell!==this.headerKey||!origin.every((v,i)=>v===this.origin?.[i])){
      this.headerKey=cell;this.origin=origin.slice();const h=new Uint32Array(16),f=new Float32Array(h.buffer);
      for(const [s,slot] of this.ids){const c=this.costs.get(s);const active=+(this.pvs===null||this.pvs.has(s));const pos=[s.cx*32-origin[0],(s.cy??0)*32-origin[1],s.cz*32-origin[2]];
        if(!topology&&c.active===active&&pos.every((v,i)=>v===c.pos?.[i]))continue;
        c.active=active;c.pos=pos;f.set(pos);h.set([c.n,c.base,this.generations[slot],+!!s.skyline,active,...c.min,...c.max,c.invalid??0],3);this.d.queue.writeBuffer(this.world,slot*strides*4,h);
      }
    }
  }
  resize(width,height,force=false){if(!force&&this.width===width&&this.height===height)return;this.clearImages();this.width=width;this.height=height;
    const T=GPUTextureUsage,make=(label,format)=>this.d.createTexture({label,format,size:[width,height],usage:T.RENDER_ATTACHMENT|T.TEXTURE_BINDING|T.COPY_SRC});
    this.depth=make('Infinite reverse-Z', 'depth32float');this.views={depth:this.depth.createView()};if(!this.p.single)return;
    this.visibility=make('Visible meshlet and triangle','r32uint');this.views.visibility=this.visibility.createView();
    const w=pow2(width),h=pow2(height),levels=1+Math.log2(Math.max(w,h));
    this.hiz=this.d.createTexture({label:'Hardware visibility minimum-depth pyramid',format:'r32float',size:[w,h],mipLevelCount:levels,usage:T.STORAGE_BINDING|T.TEXTURE_BINDING});this.views.hiz=this.hiz.createView();
    this.mips=[];let src=this.views.depth;for(let i=0;i<levels;i++){
      const dst=this.hiz.createView({baseMipLevel:i,mipLevelCount:1}),pipe=this.p.reduction[+(i>0)];this.mips.push({pipe,group:all(this.d,pipe,[src,dst]),x:Math.ceil(Math.max(1,w>>i)/8),y:Math.ceil(Math.max(1,h>>i)/8)});src=dst;
    }this.bindDirty=this.resetHistory=true;
  }
  clearImages(){for(const r of [this.depth,this.visibility,this.hiz])r?.destroy();}
  groups(){if(!this.bindDirty)return;const d=this.d,w=[this.u,this.world,this.atlas.geometry,this.list];
    this.renderGroups=[this.p.solid,this.p.inspect].map(p=>all(d,p,w));
    this.cullGroup=all(d,this.p.single,[...w,this.args,this.stamp,this.work,this.views.hiz,this.stats]);
    this.neighborGroup=bind(d,this.p.neighbors.getBindGroupLayout(0),[[1,this.world],[10,this.adjacency]]);
    this.winnerGroup=bind(d,this.p.winners.getBindGroupLayout(0),[...w,this.args,this.stamp].map((r,i)=>[i,r]).concat([[9,this.views.visibility]]));
    const inputs=[...w,this.views.visibility,this.views.depth].map((r,i)=>[i,r]);const groups=new WeakMap();
    this.views.getSurfaceGroup=layout=>{let g=groups.get(layout);if(!g){g=bind(d,layout,inputs);groups.set(layout,g);}return g;};
    this.previewGroups=[this.p.preview,this.p.wire].map(p=>this.views.getSurfaceGroup(p.getBindGroupLayout(1)));
    this.bindDirty=false;
  }
  addRipple(x,y,z,time) {
    this.ripples.set([x,y,z,time],4*(this.rippleIndex++&7));
  }
  frameData(frame,inspection){this.updateWorld(frame);const a=this.cameraWords,u=this.cameraFlags;
    a.set([...frame.eye,frame.time,...frame.right,frame.lodScale,...frame.up,0,...frame.forward,0,frame.tanX,frame.tanY,frame.near,frame.far,this.width,this.height,frame.sky,8]);
    u.set([this.slots.length,this.bank,+inspection,this.epoch],24);a.set([frame.origin[0]%256,frame.origin[2]%256,frame.fogFar,+!!this.exact],28);u.set([...this.offsets,this.stride],32);
    for(let i=0;i<32;i+=4){
      const age=frame.time-this.ripples[i+3];
      a[36+i]=this.ripples[i]-frame.origin[0]; a[37+i]=this.ripples[i+1]-frame.origin[1];
      a[38+i]=this.ripples[i+2]-frame.origin[2]; a[39+i]=age;
    }
    this.d.queue.writeBuffer(this.u,0,a);
  }
  prime(enc,target,frame,inspection){this.frameData(frame,inspection);const out=[[],[],[]];let triangles=0,visibleInstances=0;
    for(const [s,slot] of this.ids){const [tri,n]=this.coarseList(s,slot,this.costs.get(s),out,frame);triangles+=tri;visibleInstances+=n;}
    for(let b=0;b<3;b++)if(out[b].length)this.d.queue.writeBuffer(this.list,this.offsets[b]*8,Uint32Array.from(out[b]));
    const p=this.p.primer,pass=enc.beginRenderPass({label:'First coarse district',colorAttachments:[{view:target,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}],depthStencilAttachment:{view:this.views.depth,depthClearValue:0,depthLoadOp:'clear',depthStoreOp:'store'}});
    pass.setPipeline(p);pass.setBindGroup(0,all(this.d,p,[this.u,this.world,this.atlas.geometry,this.list]));pass.draw(3,1,1728);let calls=1,padded=1;
    for(let b=0;b<3;b++)if(out[b].length){calls++;padded+=BUCKETS[b]*out[b].length/2;pass.draw(3*BUCKETS[b],out[b].length/2,b*192);}pass.end();
    return {calls,activeDraws:calls,apiCalls:calls,worldSubmissions:calls-1,triangles:triangles+1,submittedTriangles:padded,visibleInstances,occlusionCulled:0,frustumCulled:0,lod0:0,lod1:0,lod2:visibleInstances,source:'startup-submission'};
  }
  encode(enc,frame,inspection){this.prepareIndirect();this.frameNumber++;this.epoch++;if(inspection!==this.inspection)this.resetHistory=true;this.inspection=inspection;
    const old=this.lastFrame;this.exact=!this.recount&&!this.resetHistory&&old&&frame.position.every((v,i)=>v===old.position[i])&&frame.forward.every((v,i)=>v===old.forward[i])&&frame.right.every((v,i)=>v===old.right[i])&&['near','far','fogFar','tanX','tanY','lodScale'].every(k=>frame[k]===old[k]);
    this.lastFrame={...frame,position:[...frame.position],forward:[...frame.forward],right:[...frame.right]};
    this.frameData(frame,inspection);this.groups();const args=this.args,next=1-this.bank;
    if(this.resetHistory){enc.copyBufferToBuffer(this.reset,0,args,0,144);this.resetHistory=false;
      // Do not match any previous page after a streamed slot/LOD atlas has changed.
      this.epoch++;this.d.queue.writeBuffer(this.u,27*4,Uint32Array.of(this.epoch));}
    enc.copyBufferToBuffer(this.reset,next*48,args,next*48,48);enc.copyBufferToBuffer(this.reset,96,args,96,48);enc.copyBufferToBuffer(this.reset,144,args,144,16);enc.clearBuffer(this.stats);
    const mode=+inspection;this.apiCalls=0;this.logicalDraws=0;
    const draw=(pass,bank)=>{const offset=bank*48;
      if(this.d.features.has(MULTI)&&typeof pass.multiDrawIndirect==='function'){pass.multiDrawIndirect(args,offset,3);this.apiCalls++;}else{for(let b=0;b<3;b++)pass.drawIndirect(args,offset+b*16);this.apiCalls+=3;}this.logicalDraws+=3;
    };
    const render=(early)=>{let loadOp=early?'clear':'load';const pass=enc.beginRenderPass({label:early?'A: previous visibility in current camera':'B: newly exposed triangles',colorAttachments:[{view:this.views.visibility,loadOp,storeOp:'store',clearValue:[0,0,0,0]}],depthStencilAttachment:{view:this.views.depth,depthLoadOp:loadOp,depthStoreOp:'store',depthClearValue:0}});
      pass.setPipeline(mode?this.p.inspect:this.p.solid);pass.setBindGroup(0,this.renderGroups[mode]);draw(pass,early?this.bank:2);pass.end();};
    if(this.neighborCount){const np=enc.beginComputePass({label:'Dirty six-neighbour face masks'});np.setPipeline(this.p.neighbors);np.setBindGroup(0,this.neighborGroup);np.dispatchWorkgroups(this.neighborCount*8);np.end();this.neighborCount=0;}
    render(true);
    let cp=enc.beginComputePass({label:'Build current-camera conservative Hi-Z'});for(const m of this.mips){cp.setPipeline(m.pipe);cp.setBindGroup(0,m.group);cp.dispatchWorkgroups(m.x,m.y);}cp.end();
    cp=enc.beginComputePass({label:'Portal, frustum and occluded chunks'});cp.setPipeline(this.p.chunks);cp.setBindGroup(0,this.cullGroup);if(this.slots.length)cp.dispatchWorkgroups(Math.ceil(this.slots.length/64));cp.end();
    enc.copyBufferToBuffer(args,144,this.dispatch,0,16);
    cp=enc.beginComputePass({label:'Compact surviving meshlets and missed pages'});cp.setPipeline(this.p.single);cp.setBindGroup(0,this.cullGroup);cp.dispatchWorkgroupsIndirect(this.dispatch,0);cp.setPipeline(this.p.counters);cp.dispatchWorkgroups(1);cp.end();
    render(false);cp=enc.beginComputePass({label:'Record pixel-visible meshlets'});cp.setPipeline(this.p.winners);cp.setBindGroup(0,this.winnerGroup);cp.dispatchWorkgroups(Math.ceil(this.width/8),Math.ceil(this.height/8));cp.end();
    this.bank=next;this.visibilityMode='hardware-two-phase';
  }
  preview(enc,target){const i=+this.inspection,p=i?this.p.wire:this.p.preview,pass=enc.beginRenderPass({label:'Resolve visible triangles',colorAttachments:[{view:target,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}]});pass.setPipeline(p);pass.setBindGroup(1,this.previewGroups[i]);pass.draw(3);pass.end();}
  snapshot(enc,onStats,compositeCalls,compositeTriangles){if((this.frameNumber-1)%15)return;const b=this.readback.find(b=>b.mapState==='unmapped');if(!b)return;
    enc.copyBufferToBuffer(this.stats,0,b,0,statsBytes);const seq=++this.sequence,calls=this.logicalDraws+compositeCalls,apiCalls=this.apiCalls+compositeCalls,worldSubmissions=this.apiCalls,visibilityMode=this.visibilityMode;
    return ()=>b.mapAsync(GPUMapMode.READ).then(()=>{const [visibleInstances,frustumCulled,occlusionCulled,lod0,lod1,lod2,tri,padded,activeDraws,backfaceCulled]=new Uint32Array(b.getMappedRange());b.unmap();if(this.dead||seq<=this.published)return;this.published=seq;
      onStats({visibleInstances,frustumCulled,occlusionCulled,backfaceCulled,lod0,lod1,lod2,triangles:tri+compositeTriangles,submittedTriangles:padded+compositeTriangles,activeDraws:activeDraws+compositeCalls,calls,apiCalls,source:'gpu-readback',visibilityMode,worldSubmissions});}).catch(e=>{if(!this.dead&&!this.lost)console.warn('Visibility readback',e);});
  }
  destroy(){this.dead=true;this.clearImages();this.atlas.destroy();for(const b of [this.u,this.world,this.adjacency,this.work,this.args,this.reset,this.dispatch,this.stats,this.stamp,this.list,...this.readback])b?.destroy();this.ids.clear();this.byKey.clear();this.slots.length=0;}
}
