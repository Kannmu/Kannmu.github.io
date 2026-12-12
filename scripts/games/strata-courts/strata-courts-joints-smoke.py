"""Check the main-grid kit on real WebGPU and against CPU drawing/collision geometry."""

import argparse
from base64 import b64decode
from collections import Counter
from importlib import import_module
from io import BytesIO
import json
from math import isfinite, sqrt
from pathlib import Path
from urllib.parse import urljoin

from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import expect, sync_playwright

smoke = import_module('strata-courts-smoke')
METRE_EPSILON = .0001

# The same placed words feed the production shader, CPU walking geometry and
# detached renderer. Primitive IDs are discovered by role; distances below
# come from the dimensional specification, not from either intersection code.
FIXTURES = r'''async (route) => {
  const load = file => import(new URL(file, route));
  const [kit, sdf, grid, {NativeLand}, {Explorer, EYE, RADIUS}] = await Promise.all([
    load('kit-catalog.js'), load('sdf-kit.js'), load('world-native-grid.js'),
    load('spatial-native.js'), load('walking.js'),
  ]);
  const {KIT_MODULES} = kit;
  const {SHAPE: K, modules, ops, primitives, distance, primitiveDistance} = sdf;
  const {SIZE, TILE, cellBase, cellIndex, packTile} = grid;
  const DECK=.55, WATER=.42, BED=0, RUN=4/12, RISE=2/12, SHAFT=.42, PLINTH=.58;
  const recipe = a => [...ops.subarray(modules[4*a.id],modules[4*a.id]+modules[4*a.id+1])].map(op => {
    const [x,y,z,kind,hx,hy,hz,arg] = primitives.subarray(op*8,op*8+8);
    return {op,c:[x,y,z],lo:[x-hx,y-hy,z-hz],hi:[x+hx,y+hy,z+hz],kind,arg};
  });
  function pick(name, kind, test) {
    for (const asset of KIT_MODULES) for (const shape of recipe(asset)) {
      if (shape.kind===kind && test(asset,shape)) return {asset,shape};
    }
    throw Error(`Missing authored fixture: ${name}`);
  }
  const slab=pick('full floor slab',K.DRESSED_SLAB,a=>a.role==='court_floor'&&a.faces.slice(0,4).every(f=>f!==0));
  const mass=pick('solid lattice cell',K.BOX,a=>a.role==='solid');
  const pages = new Map(), scenes = {}, rays = [], physics = [];
  const pageAt = cell => {
    const [cx,cy,cz] = cell.map(v=>Math.floor(v/SIZE)), key = `${cx},${cy},${cz}`;
    if (!pages.has(key)) pages.set(key,{cx,cy,cz,detail:true,tiles:new Uint16Array(SIZE**3)});
    return pages.get(key);
  };
  const add = (a, cell, turn=0, mirror=0, micro=0) => {
    const index = cellIndex(...cell.map(v=>(v%SIZE+SIZE)%SIZE));
    const page = pageAt(cell), word = packTile(a.asset.id,turn,micro,mirror);
    if (page.tiles[index]) throw Error(`Duplicate fixture at ${cell}`);
    page.tiles[index] = word;
    // Independent forward D4 transform (don't call the engine's inverse).
    const vector = ([x,y,z]) => {
      if (mirror) x=-x;
      for (let r=0;r<turn;r++) [x,z]=[-z,x];
      return [x,y,z];
    };
    const base=cell.map(cellBase), point=([x,y,z])=>{
      const [u,v,w]=vector([x-2,y,z-2]);
      return [base[0]+u+2,base[1]+v,base[2]+w+2];
    };
    return {base, point, vector, word, cell, page, shape:a.shape};
  };
  const norm = v => { const len=Math.hypot(...v); return v.map(w=>w/len); };
  const cast = (name, f, local, direction, {t,n,weld,floor=false,solid=true,far=8,owner=f}={}) => {
    const origin=f.point(local).map(Math.fround), dir=norm(f.vector(direction));
    const want=owner && {cell:owner.cell,word:owner.word,kind:owner.shape.kind,op:owner.shape.op};
    rays.push({name,origin,dir,solid,far,want,t:t??far,n:n&&f.vector(n),weld,floor});
  };
  const scene = (name, fixtures, eye, look) => {
    const [x,y,z]=look.map((v,i)=>v-eye[i]);
    scenes[name]={pages:[...new Set(fixtures.map(f=>f.page))],
      camera:{position:eye,yaw:Math.atan2(-x,-z),pitch:Math.atan2(y,Math.hypot(x,z))}};
  };

  // Four signed pages meet at a world-space edge. Test exact and off-edge
  // joins, and contrast with a resident but empty neighbor.
  const decks = [-1,0].flatMap(x=>[-1,0].map(z=>add(slab,[x,0,z])));
  const d=decks[3];
  for (const x of [-.03,0,.03,1]) for (const z of [-.03,0,.03,1]) {
    const owner=decks[(x<0?0:2)+(z<0?0:1)];
    cast(`deck ${x},${z}`,d,[x,DECK+2.6,z],[0,-1,0],{t:2.6,n:[0,1,0],floor:true,
      weld:x===0||z===0?3:1,owner});
  }
  const end=add(slab,[1,0,2]);
  cast('exposed slab boundary',end,[0,DECK+1,2],[0,-1,0],{t:1,weld:4});
  scene('deck',decks,d.point([0,DECK+2.6,0]),d.point([0,DECK,0]));

  for (const [label,cell] of [['negative',[-4,-3,-3]],['positive',[4,1,-3]]]) {
    const f=add(mass,cell), p=f.shape;
    for (const [feature,out] of [['face',[-1,0,0]],['edge',[-1,1,0]],['corner',[-1,1,-1]]]) {
      const hit=out.map((v,i)=>v<0?p.lo[i]:v>0?p.hi[i]:p.c[i]);
      const n=norm(out), eye=hit.map((v,i)=>v+n[i]*1.2);
      cast(`${label} ${feature}`,f,eye,n.map(v=>-v),{t:1.2,n});
    }
    cast(`${label} clear miss`,f,[-.2,4.2,2],[1,0,0],{owner:null,far:4.4});
  }

  const vault=pick('closed groin vault',K.GROIN_VAULT,a=>a.section==='cistern_vault'&&!a.uncapped&&!a.pier);
  const arch=add(vault,[-6,0,-4],3,1), crown=3.84;
  cast('open longitudinal passage under closed vault',arch,[2,2,-.4],[0,0,1],{owner:null,far:4.8});
  cast('open transverse passage under closed vault',arch,[-.4,2,2],[1,0,0],{owner:null,far:4.8});
  for (const [x,z] of [[2,2],[2,2.77],[2.77,2],[2.77,2.77]]) {
    const t=crown-1.94+Math.sqrt(1.94**2-Math.min((x-2)**2,(z-2)**2))-2;
    cast(`closed groin intrados ${x},${z}`,arch,[x,2,z],[0,1,0],{t,far:2,n:t>1.8?[0,-1,0]:undefined});
  }
  scene('groin',[arch],arch.point([2,2,2]),arch.point([2,crown,2]));

  const coffer=pick('coffered nave',K.COFFERED_SLAB,a=>a.section==='nave_hi');
  const ceiling=add(coffer,[5,0,-3],2,1);
  cast('coffer rib',ceiling,[1,2,1.5],[0,1,0],{t:1.43,n:[0,-1,0]});
  cast('coffer square recess',ceiling,[1.5,2,1.5],[0,1,0],{t:1.73,n:[0,-1,0]});
  cast('coffer recess wall',ceiling,[1.5,3.55,1.5],[1,0,0],{t:.39,n:[-1,0,0]});
  scene('coffer',[ceiling],ceiling.point([1.5,2,1.5]),ceiling.point([1.5,3.73,1.5]));

  const stepped=pick('north stepped archivolt',K.STEPPED_ARCH_X,(a,p)=>a.section==='arcade'&&p.c[2]<1);
  const portal=add(stepped,[-6,0,3],0,1);
  // The three mouth bands have 1.10, 1.20 and 1.30 m clear half-widths.
  // Even the largest opening leaves a 120 mm crown below the sill above it.
  for (const [j,z] of [.29,.15,.05].entries()) {
    cast(`archivolt ring width z=${z}`,portal,[2,2,z],[1,0,0],{t:1.10+.10*j,n:[-1,0,0],far:1.5});
    cast(`closed archivolt crown z=${z}`,portal,[2,2.3,z],[0,1,0],{t:3.60-.32+.10*j-2.3,n:[0,-1,0]});
  }
  cast('travelling ray catches stepped return',portal,[.75,2,-.15],[0,0,1],{t:.15+.58/6,n:[0,0,-1],far:1});
  const barrel=pick('transverse barrel section',K.BARREL_X,a=>a.section==='gallery');
  const gallery=add(barrel,[-5,0,-4],1,1);
  cast('barrel crown',gallery,[2,2,2],[0,1,0],{t:1.44,n:[0,-1,0]});
  cast('barrel haunch',gallery,[2.8,2,2],[0,1,0],{t:1.44-1.73+Math.sqrt(1.73**2-.8**2)});

  const bridge=pick('straight bridge',K.DRESSED_SLAB,(a,p)=>a.role==='bridge_straight'&&p.lo[1]===0&&p.hi[0]===4&&p.hi[2]===4);
  const rail=recipe(bridge.asset).find(p=>p.kind===K.DRESSED_SLAB&&p.hi[1]>DECK+1e-5);
  for (const [cell,turn,mirror] of [[[-5,-1,6],0,0],[[6,-1,6],1,1]]) {
    const f=add(bridge,cell,turn,mirror);
    for (const [face,n] of grid.FACE.slice(0,4).entries()) for (const s of [.57,3.43]) {
      const [x,,z]=n, edge=v=>2+2.08*v, start=[x?edge(x):s,DECK-.25,z?edge(z):s];
      cast(`straight bridge deck ${face}/${s}`,f,start,n.map(v=>-v),{far:.18,t:.08,n});
      start[1]=DECK+.35;
      if (bridge.asset.anchorMask&1<<face) cast(`open bridge end ${face}/${s}`,f,start,n.map(v=>-v),{far:.18,owner:null});
      else {
        const shape=recipe(bridge.asset).find(p=>p.kind===rail.kind&&p.hi[1]>DECK+1e-5&&
          (x?Math.abs((x>0?p.hi[0]:p.lo[0])-(x>0?4:0))<1e-6:
             Math.abs((z>0?p.hi[2]:p.lo[2])-(z>0?4:0))<1e-6));
        cast(`bridge parapet ${face}/${s}`,f,start,n.map(v=>-v),{far:.18,t:.08,n,owner:{...f,shape}});
      }
    }
  }

  const flight=[1,2,3,4].map(phase=>pick(`flight phase ${phase}`,phase===3?K.BOX:K.STAIR_GENTLE,
    a=>a.flight===phase&&a.faces[1]===1&&a.faces[3]===1));
  const pad=socket=>pick('landing pad',K.DRESSED_SLAB,(a,p)=>a.role==='platform_in'&&a.faces[0]===socket&&p.lo[1]===0);
  const ft=pad(kit.STAIR_FOOT_IN), tp=pad(kit.STAIR_TOP_IN);
  const placements=[[-3,0,4],[4,0,4],[1,0,-6],[0,-1,8],[-9,0,4],[10,0,4],[-1,0,-9],[0,-1,14]];
  for (const [k,cell] of placements.entries()) {
    const turn=k%4,mirror=k>>2,f=add(flight[0],cell,turn,mirror),
      place=(a,delta,r=turn)=>add(a,f.vector(delta).map((v,i)=>cell[i]+v),r,mirror),
      back=place(flight[1],[0,0,-1]), head=place(flight[2],[0,1,0]), crown=place(flight[3],[0,1,-1]),
      foot=place(ft,[0,0,1]), top=place(tp,[0,1,-2],(turn+2)%4);
    const tread=(i,z,label,checkNormal=true)=>{
      // Above the low half's treads but below the doorway lintel in its
      // head cell; the high half intentionally crosses the y=4 owner plane.
      const eye=i<12?3.7:DECK+5, h=DECK+(i+1)*RISE;
      cast(`${k} ${label}`,f,[2,eye,z],[0,-1,0],{t:eye-h,n:checkNormal?[0,1,0]:undefined,floor:true,
        owner:i<12?f:h<4?back:crown});
    };
    for (let i=0;i<24;i++) tread(i,4-(i+.5)*RUN,`tread ${i}`);
    // Neither side of a riser may be silently stretched into a ramp. Include
    // the horizontal bay transition at i=12 and the overhead cell at i>=21.
    for (let i=1;i<24;i++) for (const side of [-1,1]) {
      tread(i-Number(side>0),4-i*RUN+side*.00018,`riser ${i} side ${side}`,false);
    }
    for (const [key,p] of [['foot',foot],['top',top]]) {
      cast(`${k} ${key} landing`,p,[2,DECK+1.6,2],[0,-1,0],{t:1.6,n:[0,1,0],floor:true});
    }
    if (!k) scene('stairs',[f,back,head,crown,foot,top],f.point([2,DECK+1.65,5.2]),f.point([2,DECK+1.9,-1.9]));
    physics.push([`flight D4=${k} stand-up ascent`,land=>{
      const [x,y,z]=f.point([2,DECK+EYE,5.35]),[u,,w]=f.vector([0,0,-1]),
        explorer=new Explorer(land,{x,y,z,yaw:Math.atan2(-u,-w),pitch:0});
      const end=f.point([2,DECK+4,-5.7]), startZ=z, startX=x;
      for(let j=0;j<600&&((explorer.x-startX)*u+(explorer.z-startZ)*w)<10.3;j++) {
        explorer.update(1/120,{side:0,forward:1,run:false,crouch:false});
      }
      for(let j=0;j<120;j++)explorer.update(1/120,{side:0,forward:0,run:false,crouch:false});
      const rise=explorer.footY-(y-EYE),travel=(explorer.x-startX)*u+(explorer.z-startZ)*w;
      return {ok:Math.abs(rise-4)<1e-4&&travel>=10.3&&explorer.grounded&&!explorer.pending&&!explorer.crouched,rise,travel,end};
    }]);
  }

  const basement=pick('sparse monolith base',K.MONOLITH_PIER,a=>a.section==='cistern_lo'&&a.pier&&
    a.faces.slice(0,4).every(f=>f===6||f===17));
  const capital=pick('sparse monolith capital',K.MONOLITH_PIER,a=>a.section==='cistern_vault'&&a.pier&&!a.uncapped);
  for (const [k,turn,mirror] of Array.from({length:8},(_,k)=>[k,k%4,k>>2])) {
    const f=add(basement,[-10+k*3,0,-15],turn,mirror,k&3), cap=add(capital,[-10+k*3,1,-15],turn,mirror,k&3);
    const cx=.72,cz=.72, h=3.47, r=Math.sqrt(SHAFT**2+2*SHAFT*.55*(h-(3.52-.19)));
    for (const [key,p,y,radius,n] of [['base',f,.13,PLINTH,[1,0,0]],['shaft',f,2,SHAFT,[1,0,0]],
      ['capital',cap,h,r,norm([1,-SHAFT*.55/r,0])]]) {
      cast(`pier D4=${k} ${key}`,p,[cx+.95,y,cz],[-1,0,0],{t:.95-radius,n});
      if (!k) scene(`column-${key}`,[f,cap],p.point([cx+.95,y,cz]),p.point([cx,y,cz]));
    }
    cast(`pier D4=${k} welded storey join`,cap,[cx+.95,0,cz],[-1,0,0],{t:.95-SHAFT,n:[1,0,0],weld:3});
    for (const [name,dx,hit] of [['blocked',-.026,true],['clear',.026,false]]) {
      const [u,v,w]=f.point([cx+SHAFT+RADIUS+dx,2,cz]);
      physics.push([`pier ${k} capsule ${name}`, land => {
        const clearance=land.clearance(u,w,v-.28,v+.28);
        return {ok:Number.isFinite(clearance)&&(hit?clearance<-.015:clearance>.015),clearance};
      }]);
    }
  }

  const water=pick('pool with approach bank',K.WATER,a=>a.section==='court_water'&&a.faces[0]===1);
  const pool=add(water,[-5,0,-1],1,1), bedShape=recipe(water.asset).find(p=>p.kind===K.BED);
  const wet=pool.point([2,WATER,2]), bed=pool.point([2,BED,2]);
  cast('pool water interface',pool,[2,WATER+.8,2],[0,-1,0],{t:.8,solid:false,n:[0,1,0]});
  cast('solid trace ignores pool water',pool,[2,WATER+.8,2],[0,-1,0],
    {t:.8+WATER-BED,n:[0,1,0],floor:true,owner:{...pool,shape:bedShape}});
  for (const [z,y] of [[.7,.55],[1.13,.275]]) {
    const shape=recipe(water.asset).find(p=>Math.abs(p.hi[1]-y)<1e-5&&p.lo[2]<z&&z<p.hi[2]);
    cast(`navigable bank ${z}`,pool,[2,1.5,z],[0,-1,0],{t:1.5-y,n:[0,1,0],floor:true,owner:{...pool,shape}});
  }
  scene('water',[pool],pool.point([2,WATER+1.25,2]),wet);
  physics.push(['walkable bed and non-solid water', land => {
    const [x,y,z]=wet, surface=land.waterSurface(x,y-.05,z), floor=land.floor(x,z,y+.7,0,bed[1]-.1);
    const clear=land.clear(x,y+.01,z,y+.45);
    return {ok:Math.abs(surface-y)<1e-4&&Math.abs(floor-bed[1])<1e-4&&clear,surface,floor,clear};
  }]);

  const oculus=pick('open oculus in a groin vault',K.OCULUS_VAULT,a=>a.section==='cistern_oculus'&&!a.pier);
  const open=add(oculus,[-6,0,-6],2,1);
  for (const [x,z] of [[2,2],[2.97,2],[2,1.03],[2.97,2.97]]) {
    cast(`oculus clear square ${x},${z}`,open,[x,.05,z],[0,1,0],{owner:null,far:4.1});
  }
  cast('coincident groin intrados beside oculus',open,[.8,2,2],[0,1,0],{t:1.84,n:[0,-1,0]});
  cast('oculus inner edge blocks horizontal ray',open,[2,3.91,2],[1,0,0],{t:.98,n:[-1,0,0],far:1.2});

  // The CPU collision traversal deliberately stops at an unloaded district.
  // Install explicit empty ray volumes where fixtures begin outside a bay.
  for (const {origin,dir,far} of rays) for (let t=0;t<=far+2;t+=1) {
    pageAt(origin.map((v,i)=>Math.floor((v+dir[i]*Math.min(far,t))/TILE+.5)));
  }
  const land=new NativeLand(); for (const c of pages.values()) land.install(c);
  const cpu = (a,hit) => {
    const col=land.raycast(...a.origin,...a.dir,a.far,false,false,!a.solid)??null;
    const floor=a.floor ? land.floor(a.origin[0],a.origin[2],a.origin[1],0,a.origin[1]-a.far) : null;
    if (!hit.word) return {col,floor};
    const local=a.origin.map((o,i)=>o+a.dir[i]*hit.t-cellBase(hit.cell[i]));
    const water=hit.kind===K.WATER, [u,w]=sdf.recipeXZ(local[0],local[2],hit.word);
    return {col,floor,atHit:distance(hit.word,...local,water),
      atOp:primitiveDistance(hit.op,u,local[1],w,hit.word)};
  };
  window.jointFixtures = {pages,scenes,rays,cpu,physics:physics.map(([name,run])=>({name,...run(land)}))};
}'''

READBACK = r'''async (route) => {
  const {SDFWorld} = await import(new URL('sdf-gpu.js',route));
  const adapter = await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
  if (!adapter) throw Error('No WebGPU adapter');
  const device = await adapter.requestDevice();
  const {pages,rays,cpu,physics}=jointFixtures;
  const world = new SDFWorld(device, {catalog:await import(new URL('sdf-kit.js',route))});
  const B=GPUBufferUsage, make=(size,usage)=>device.createBuffer({size,usage});
  const count=rays.length, stride=12, size=count*stride*4;
  const input=make(count*8*4,B.STORAGE|B.COPY_DST), output=make(size,B.STORAGE|B.COPY_SRC);
  const read=make(size,B.COPY_DST|B.MAP_READ);
  try {
    for (const c of pages.values()) world.install(c);
    device.queue.writeBuffer(input,0,new Float32Array(rays.flatMap(a=>[...a.origin,a.far,...a.dir,+a.solid])));
    const url=new URL('sdf-scene.wgsl',route);
    const response=await fetch(url,{signal:AbortSignal.timeout(10000)});
    if (!response.ok) throw Error(`${url.pathname}: HTTP ${response.status}`);
    const module=device.createShaderModule({label:'Joint readback',code:`${await response.text()}
      struct Ray { o:vec4f, d:vec4f }
      struct Result { hit:vec4f, n:vec4f, cell:vec4i }
      @group(0) @binding(20) var<storage,read> rays:array<Ray>;
      @group(0) @binding(21) var<storage,read_write> results:array<Result>;
      @compute @workgroup_size(32) fn check(@builtin(global_invocation_id) id:vec3u){
        if(id.x>=arrayLength(&rays)){return;}
        let a=rays[id.x]; let d=normalize(a.d.xyz); let h=trace(a.o.xyz,d,a.o.w,a.d.w!=0.);
        if(h.word==0u){results[id.x].hit=vec4f(h.t,-1.,0.,0.);return;}
        let s=dressed(shapes[h.op],h.word);
        let p=h.q+s.c.xyz;let edge=min(p,4.-p)<vec3f(.0008);let clip=clipAxes(s,h.q,edge);
        let reverse=inverseWord(h.word);let u=turn(p,reverse);var weld=0u;
        for(var i=0u;i<3u;i++){if(clip[i]){weld=max(weld,clipJoin(h,p,u,reverse,s.c.w==7.,i,edge[i]));}}
        results[id.x].hit=vec4f(h.t,s.c.w,density(s,h.q,vec3<bool>(false)),f32(h.word));
        results[id.x].n=vec4f(normal(h,d),f32(weld));
        results[id.x].cell=vec4i(h.cell,i32(h.op));
      }`});
    const errors=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error');
    if(errors.length) throw Error(errors.map(e=>`${e.lineNum}:${e.linePos} ${e.message}`).join('\n'));
    const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'check'}});
    const bindings=[0,1,2,4,5].map(binding=>({binding,resource:world.res[binding]}));
    bindings.push({binding:20,resource:{buffer:input}},{binding:21,resource:{buffer:output}});
    const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:bindings});
    const encoder=device.createCommandEncoder(), pass=encoder.beginComputePass({label:'joint readback'});
    pass.setPipeline(pipeline); pass.setBindGroup(0,group); pass.dispatchWorkgroups(Math.ceil(count/32)); pass.end();
    encoder.copyBufferToBuffer(output,0,read,0,size); device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const raw=read.getMappedRange(), f=new Float32Array(raw), i=new Int32Array(raw);
    const cases=rays.map((a,n)=>{
      const j=n*stride, hit={t:f[j],kind:f[j+1],residual:f[j+2],word:f[j+3],
        n:Array.from(f.subarray(j+4,j+7)),weld:f[j+7],cell:Array.from(i.subarray(j+8,j+11)),op:i[j+11]};
      return {a,hit,cpu:cpu(a,hit)};
    });
    const {vendor,architecture,description}=adapter.info;
    return {adapter:{vendor,architecture,description},cases,physics};
  } finally {
    if (read.mapState==='mapped') read.unmap();
    world.destroy(); input.destroy(); output.destroy(); read.destroy(); device.destroy();
  }
}'''

# Use the shipped render and texture-copy code, not a parallel test renderer.
CAPTURE = r'''async (route) => {
  const {createCaptureRenderer}=await import(new URL('city-view.js',route));
  const {compileSDF}=await import(new URL('sdf-gpu.js',route));
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
  const device=await adapter.requestDevice();
  const pipes=await compileSDF(device,await import(new URL('sdf-kit.js',route)));
  const renderer=await createCaptureRenderer({device,pipes});
  let current;
  window.snapJoint=async (name,mode) => {
    const {pages,camera}=jointFixtures.scenes[name];
    const width=161,height=129;
    if (current!==name) {
      // A deliberately isolated flight has no surrounding architecture.
      // Declare that air explicitly for the 36 m gathers and 56 m solar
      // paths. Missing pages must never be treated as certified skylight.
      const resident=pages.slice();
      if(name==='stairs'){
        const [x,y,z]=camera.position.map(v=>Math.floor((v+2)/32));
        for(let cy=y-2;cy<=y+2;cy++)for(let cz=z-2;cz<=z+2;cz++)for(let cx=x-2;cx<=x+2;cx++){
          if(!pages.some(p=>p.cx===cx&&p.cy===cy&&p.cz===cz))resident.push({cx,cy,cz,tiles:new Uint16Array(512)});
        }
      }
      renderer.load({camera,width,height,far:16,mobile:false,frames:8},resident);
      current=name;
    }
    const start=strataSmoke.submissions.length;
    const {rgba,render}=await renderer.render(mode);
    const submissions=strataSmoke.submissions.slice(start);
    const rgbaBytes=new Uint8Array(rgba.buffer,rgba.byteOffset,rgba.byteLength);
    return {width,height,rgba:rgbaBytes.toBase64(),render,submissions,ray:await renderer.probe()};
  };
  window.closeJoints=()=>renderer.close();
}'''


def shot(page):
    return Image.open(BytesIO(page.locator('canvas').first.screenshot())).convert('RGB')


def report(images, target):
    target.mkdir(parents=True, exist_ok=True)
    for name, image in images.items():
        slug = '-'.join(name.lower().replace(':', '').split())
        image.save(target / f'{slug}.png')


def near(actual, target, epsilon):
    return isinstance(actual, (float, int)) and isfinite(actual) and abs(actual - target) < epsilon


def validate_readbacks(result):
    failures, groups = [], Counter()
    error, residual = 0., 0.
    for case in result['cases']:
        a, hit, cpu = (case[k] for k in ('a', 'hit', 'cpu'))
        name, want, col = a['name'], a['want'], cpu.get('col')
        valid = near(hit['t'], a['t'], METRE_EPSILON)
        if want:
            valid &= all(hit[k] == want[k] for k in ('kind', 'op', 'word', 'cell'))
            valid &= all(near(v, 0, METRE_EPSILON) for v in (hit['residual'], cpu.get('atHit'), cpu.get('atOp')))
            valid &= near(sqrt(sum(n*n for n in hit['n'])), 1, .003) if all(isinstance(n, (int, float)) for n in hit['n']) else False
            residual = max(residual, abs(hit['residual'] or 0))
            valid &= bool(col) and near(col['distance'], a['t'], METRE_EPSILON)
            valid &= bool(col) and all(col[k] == want[k] for k in ('kind', 'op', 'word'))
            valid &= bool(col) and [col['gx'], col['gy'], col['gz']] == want['cell']
            if col and hit['t'] is not None:
                error = max(error, abs(hit['t'] - col['distance']))
                valid &= near(hit['t'], col['distance'], METRE_EPSILON)
        else:
            valid &= hit['word'] == 0 and hit['kind'] == -1 and col is None
        if a.get('n') is not None:
            valid &= all(near(v, n, .003) for v, n in zip(hit['n'], a['n']))
        if a.get('weld') is not None:
            valid &= hit['weld'] == a['weld']
        if a['floor']:
            valid &= hit['t'] is not None and near(cpu.get('floor'), a['origin'][1] - hit['t'], METRE_EPSILON)
        if not valid:
            failures.append(case)
        groups['stairs/landings' if any(k in name for k in ('tread', 'riser', 'landing')) else
               'piers' if name.startswith('pier') else 'other surfaces'] += 1
    failures.extend(p for p in result['physics'] if not p['ok'])
    for failure in failures[:20]:
        print('FAIL', json.dumps(failure, ensure_ascii=True), flush=True)
    assert not failures, f'{len(failures)} geometry/collision failures; max CPU/GPU delta {error:.8f} m'
    print(f"WebGPU {result['adapter']}: {dict(groups)}, {len(result['physics'])} collision checks; "
          f"max CPU/GPU depth delta {error:.8f} m, max GPU field residual {residual:.8f} m.", flush=True)


def uniform(image, color, tolerance=1):
    return all(abs(v - c) <= tolerance for values, c in zip(image.getextrema(), color) for v in values)


def op_color(op):
    bits = (op*0x9e3779b1 + 0x85ebca6b) & 0xffffffff
    bits = ((bits ^ (bits >> 16))*0x7feb352d) & 0xffffffff
    bits ^= bits >> 15
    return tuple(round(.23*255 + .71*((bits >> k) & 255)) for k in (0,8,16))


def capture_passes(mode, atrous_steps=4):
    if 1 <= mode <= 7:
        return ['inspect']
    if 8 <= mode <= 14 or 20 <= mode <= 23:
        return ['inspectDetail']
    if mode == 18:
        return ['primary', 'inspectScreen']
    prefix = ['primary', *smoke.CACHE_PASSES]
    if mode == 24:
        return prefix + ['inspectScreen']
    if mode in (17, 19, 25):
        return prefix + ['traceGI', 'inspectScreen']
    prefix += ['traceWater', 'traceLighting', 'traceGI', 'svgfTemporal']
    if mode == 26:
        return prefix + ['inspectScreen']
    prefix += [f'svgfAtrous{2**i}' for i in range(atrous_steps)]
    return prefix + (smoke.LIT_SUFFIX if mode == 0 else ['inspectScreen'])


def render_fixtures(page, route, images):
    page.evaluate(CAPTURE, route)
    observed_modes = set()

    def grab(name, mode, label=None):
        r = page.evaluate('([fixture,mode])=>snapJoint(fixture,mode)', [name,mode])
        pic = Image.frombytes('RGBA', (r['width'],r['height']), b64decode(r['rgba'])).convert('RGB')
        render = r['render']
        expected = capture_passes(mode)
        rounds = 8 if mode in (0,15,16,17,19,24,25,26) else 1
        assert r['submissions'] == [expected] * rounds + [[]], (mode, r['submissions'])
        assert render['passes'] == expected and render['mode'] == mode, (mode, render)
        assert render['internalSize'] == [161,129] and render['convergenceFrames'] == rounds, render
        assert render['historyReprojected'] == ('svgfTemporal' in expected and rounds > 1), render
        if 'traceGI' in expected:
            assert render['giSize'] == [161,129] and render['gbufferBytes'] > 0, render
        if 'cacheSelect' in expected:
            assert 0 < render['cacheBudget'] <= render['cacheCapacity'] and render['cacheBytes'] > 0, render
        if render['gpuPassMs'] is not None:
            assert set(render['gpuPassMs']) == set(expected), render
            assert render['gpuFrameMs'] >= max(render['gpuPassMs'].values()) >= 0, render
        assert r['ray']['status'] == 'hit' and near(r['ray']['residual'], 0, METRE_EPSILON), (name,mode,r['ray'])
        if mode == 0:
            assert all(r == g == b for r,g,b in pic.getdata()), (name, pic.getextrema())
        observed_modes.add(mode)
        images[label or f'{name} {mode}'] = pic
        return pic, r['ray']

    def center(pic):
        return pic.getpixel((pic.width//2,pic.height//2))

    try:
        normals, ray = grab('deck',2,'deck normals')
        assert uniform(normals,(128,255,128)), normals.getextrema()
        assert all(near(v,n,.003) for v,n in zip(ray['normal'],(0,1,0))), ray
        solids, ray = grab('deck',6,'deck solid IDs')
        assert uniform(solids,op_color(ray['op']+1)), (ray,solids.getextrema())
        primitive, _ = grab('deck',8,'deck primitive family')
        assert uniform(primitive,(170,179,194)), primitive.getextrema()
        weld, _ = grab('deck',12,'deck weld')
        colors = set(weld.getdata())
        assert center(weld) == (34,223,177), center(weld)
        assert colors == {(34,223,177),(133,143,160)}, colors
        print(f'WebGPU: all {normals.width*normals.height:,} deck pixels retain the upward normal and slab primitive.', flush=True)
        grab('water',0,'lit neutral water')
        deck, _ = grab('deck',1,'deck geometry')
        cells, _ = grab('deck',3,'deck cell boundaries')
        assert ImageStat.Stat(ImageChops.difference(deck,cells)).mean[0] > .1
        ids, _ = grab('deck',5,'deck module IDs')
        assert len({ids.getpixel((x,y)) for x in (60,100) for y in (45,85)}) == 4
        for name, target in [('base',(101,140,255)),('shaft',(34,223,177)),('capital',(255,209,102))]:
            image, hit = grab(f'column-{name}',23)
            assert center(image) == target, (name,center(image),hit)
        for name, target in [('groin',(243,224,108)),('coffer',(197,123,237))]:
            image, hit = grab(name,8,f'{name} primitive family')
            assert center(image) == target, (name,center(image),hit)
        lighting = {}
        for mode in (0,4,7,9,10,11,13,14,15,16,17,18,19,20,21,22,24,25,26):
            name = {14:'deck',21:'water',22:'column-shaft'}.get(mode,'stairs')
            image, hit = grab(name,mode)
            if mode == 0:
                assert ImageStat.Stat(image.convert('L')).stddev[0] > 7, image.getextrema()
            elif mode == 4:
                lo, hi = image.convert('L').getextrema()
                assert lo < 35 and hi > 220, (lo,hi)
            elif mode == 21:
                assert center(image) != (48,52,59), (center(image),hit)
            elif mode in (24,25,26):
                values = Counter(image.getdata())
                # Exclude no-hit and a zero-valued ramp sample. A distinctive
                # background alone is not evidence that a lighting field ran.
                assert len(values.keys() - {(24,24,24), (35,36,68)}) >= 8, (mode,values.most_common(10))
                lighting[mode] = image.tobytes()
        assert len(set(lighting.values())) == 3, 'Cache, raw GI and variance are not independent image fields'
        assert observed_modes == set(range(27)), observed_modes
        print('WebGPU: all 27 diagnostic views produced real readbacks and the expected compute pass sequences.', flush=True)
    finally:
        page.evaluate('closeJoints()')


def verify_game(page, route, mobile, images, shots):
    requests = []
    page.on('request', lambda req: requests.append(req.url))
    mode = 'coverage' if mobile else 'geometry'
    query = {'seed':'sun-court','inspect':mode}
    if not mobile:
        query['debug'] = '1'
    page.goto(smoke.safe_url(route + ('zh/' if mobile else ''), **query))
    page.locator('#game:is([data-state=ready],[data-state=error])').wait_for(state='attached',timeout=90000)
    expect(page.locator('#game')).to_have_attribute('data-state','ready')
    expect(page.locator('html')).to_have_attribute('lang','zh-CN' if mobile else 'en')
    expect(page.locator('#inspect-sdf')).to_have_value(mode)
    modes = smoke.check_modes(page)
    assert not any('diagnostics.min.js' in url for url in requests)
    assert not page.evaluate('Boolean(window.strataCourtsDiagnostics)')
    page.locator('#start-game').click()
    page.wait_for_function('strataSmoke.frames.some(f => f.completionMs !== null)')
    expected = capture_passes(modes[mode])
    assert page.evaluate('expected => strataSmoke.frames.every(f => f.passes.join() === expected.join())', expected)
    pic = shot(page)
    assert ImageStat.Stat(pic.convert('L')).stddev[0] > 10
    images['generated world: ' + ('mobile' if mobile else 'desktop')] = pic
    if not mobile:
        page.keyboard.press('b')
        expect(page.locator('#inspect-sdf')).to_have_value('normals')
        page.keyboard.press('v')
        expect(page.locator('#inspect-sdf')).to_have_value('lit')
        page.keyboard.press('v')
        expect(page.locator('#inspect-sdf')).to_have_value('normals')
        page.keyboard.press('Shift+b')
        expect(page.locator('#inspect-sdf')).to_have_value('geometry')
    page.keyboard.press('Escape')
    expect(page.locator('#pause-menu')).to_be_visible()
    if mobile:
        page.locator('#diagnostics-toggle').check()
    expect(page.locator('#game-diagnostics')).to_be_visible()
    expect(page.locator('#diagnostics-export')).to_be_enabled(timeout=30000)
    assert any('diagnostics.min.js?v=' in url for url in requests)
    assert not any('/shared/frame-capture.mjs' in url or '/games/shared/game-runtime.mjs' in url for url in requests), requests
    n = page.evaluate('strataSmoke.frameCount')
    page.locator('#inspect-sdf').select_option('weld')
    expect(page.locator('#game')).to_have_attribute('data-inspect-view', 'weld')
    page.wait_for_function("n=>strataSmoke.frames.some(f=>f.number>n && f.completionMs!==null && f.passes.join()==='inspectDetail')", arg=n)
    expect(page.locator('#inspect-legend')).to_contain_text('跨单元相接' if mobile else 'Cross-cell continuation')
    page.locator('#diagnostics-probe').click()
    expect(page.locator('#diagnostics-status')).to_have_text('已取样中心射线。' if mobile else 'Center ray sampled.')
    page.locator('#diagnostics-world summary').click()
    expect(page.locator('#diagnostics-world')).to_contain_text('构建用时' if mobile else 'Build time')
    page.locator('#diagnostics-render summary').click()
    expect(page.locator('#diagnostics-render')).to_contain_text('inspectDetail')
    page.evaluate('''() => {
      const create = URL.createObjectURL;
      globalThis.strataDownloadMimes = [];
      URL.createObjectURL = function(blob) {
        strataDownloadMimes.push(blob.type);
        return create.call(this, blob);
      };
    }''')
    with page.expect_download() as downloaded:
        page.locator('#diagnostics-export').click()
    download = downloaded.value
    assert download.suggested_filename == 'strata-courts-diagnostics.json'
    assert page.evaluate('strataDownloadMimes') == ['application/json']
    text = download.path().read_bytes().decode('utf-8')
    assert text == page.evaluate("text => JSON.stringify(JSON.parse(text), null, 2) + '\\n'", text)
    snapshot = json.loads(text)
    assert snapshot['seed'] == 'sun-court' and snapshot['view'] == {'key':'weld','id':modes['weld']}, snapshot['view']
    ray = snapshot['ray']
    assert ray['status'] in ('hit','miss') and ray['steps'] > 0, ray
    assert snapshot['render']['mode'] == modes['weld'] and len(snapshot['pose']['cameraMeters']) == 3
    assert snapshot['scene']['districts']
    if ray['status'] == 'hit':
        assert snapshot['tileMatch'] is True and list(snapshot['model']['cell'].values()) == ray['cell'], snapshot['model']
    timing = snapshot['world']['district'].get('timingMs')
    assert (timing is None if mobile else timing['total'] >= 0), timing
    expect(page.locator('#resume-game')).to_be_in_viewport()
    if shots:
        shots.mkdir(parents=True,exist_ok=True)
        page.screenshot(path=shots/('diagnostics-zh-mobile.png' if mobile else 'diagnostics-en-desktop.png'))
    page.locator('#diagnostics-toggle').uncheck()
    expect(page.locator('#game-diagnostics')).to_be_hidden()
    page.locator('#inspect-sdf').select_option('lit')
    page.locator('#resume-game').click()
    passes = page.wait_for_function("strataSmoke.frames.findLast(f=>f.completionMs!==null && f.passes.at(-1)==='resolve')?.passes").json_value()
    smoke.check_lit_passes(passes)
    smoke.assert_guards(page)


def verify_capture(page, route):
    page.goto(smoke.safe_url(route, seed='sun-court', debug=1, capture=1))
    page.wait_for_function("window.strataCourtsDiagnostics && document.querySelector('#game').dataset.state === 'ready'",
                           timeout=90000)
    result = page.evaluate('''async () => {
      const api=window.strataCourtsDiagnostics;
      const before=await api.describe();
      try {
        const camera={...before.camera,pitch:-Math.PI/2};
        const {sceneId}=await api.prepare({width:161,height:129,radius:0,camera,frames:6});
        const options={sceneId,mode:'lit'};
        const [first, report, primitive, again]=await Promise.all([
          api.capture(options),api.inspect({sceneId}),api.capture({sceneId,mode:'primitive'}),api.capture(options),
        ]);
        return {width:first.width,height:first.height,png:primitive.png,same:first.png===again.png,
          different:first.png!==primitive.png,modes:before.modes,render:first.render,
          unchanged:JSON.stringify(before.camera)===JSON.stringify((await api.describe()).camera),report};
      } finally { await api.close(); }
    }''')
    assert (result['width'],result['height']) == (161,129) and result['same'] and result['different'] and result['unchanged']
    assert {m['key']: m['id'] for m in result['modes']} == smoke.check_modes(page), result['modes']
    render = result['render']
    smoke.check_lit_passes(render['passes'])
    assert render['convergenceFrames'] == 6 and render['historyReprojected'], render
    im = Image.open(BytesIO(b64decode(result['png']))).convert('RGB')
    assert im.size == (161,129) and im.getpixel((80,64)) != (24,24,24)
    snapshot = result['report']
    ray = snapshot['ray']
    assert ray['status'] == 'hit' and snapshot['tileMatch'] is True, ray
    assert near(ray['residual'], 0, METRE_EPSILON) and any(s[3] == ray['primitive'] for s in snapshot['model']['solids']), snapshot['model']
    assert list(snapshot['model']['cell'].values()) == ray['cell']
    assert snapshot['world']['district']['solidReferences'] > 0
    smoke.assert_guards(page)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('--chromium', help='Path to a local Chromium executable')
    parser.add_argument('--shots', type=Path, help='Directory for screenshots')
    checks = parser.add_mutually_exclusive_group()
    checks.add_argument('--readback-only', action='store_true', help='Run trace and collision checks only')
    checks.add_argument('--game-only', action='store_true', help='Run the published pages, diagnostic download and capture checks only')
    args = parser.parse_args()
    base = args.base.rstrip('/') + '/'
    route = urljoin(base, 'games/strata-courts/')
    errors, images = [], {}
    with sync_playwright() as pw:
        browser = smoke.launch_chromium(pw,args.chromium)
        try:
            if not args.game_only:
                with smoke.guarded_context(browser, viewport={'width':721,'height':449}, reduced_motion='reduce') as ctx:
                    page = ctx.new_page()
                    smoke.watch_errors(page,errors)
                    fixture_url = smoke.safe_url(urljoin(base,'__strata-joints'))
                    page.route(fixture_url, lambda r:r.fulfill(content_type='text/html',body='<!doctype html>'))
                    page.goto(fixture_url)
                    page.evaluate(FIXTURES,route)
                    validate_readbacks(page.evaluate(READBACK,route))
                    smoke.assert_guards(page)
                    assert not errors, errors
                    if args.readback_only:
                        return
                    render_fixtures(page,route,images)
                    smoke.assert_guards(page)
            assert not errors, errors
            for mobile in (False,True):
                size = {'width':390,'height':720} if mobile else {'width':1080,'height':768}
                with smoke.guarded_context(browser, viewport=size, has_touch=mobile, reduced_motion='reduce') as ctx:
                    page = ctx.new_page()
                    smoke.watch_errors(page,errors)
                    verify_game(page,route,mobile,images,args.shots)
            with smoke.guarded_context(browser, viewport={'width':390,'height':720}, reduced_motion='reduce') as ctx:
                page = ctx.new_page()
                smoke.watch_errors(page,errors)
                verify_capture(page,route)
        except Exception:
            if errors:
                print('Browser errors:', *errors, sep='\n', flush=True)
            raise
        finally:
            browser.close()
    assert not errors, errors
    if args.shots:
        report(images,args.shots)
    print('WebGPU: desktop/mobile diagnostics, live export and deterministic detached capture passed.')


if __name__ == '__main__':
    main()
