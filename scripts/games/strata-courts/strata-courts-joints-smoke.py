"""Check the main-grid kit on real WebGPU and against CPU drawing/collision geometry."""

import argparse
from base64 import b64decode
from collections import Counter
from importlib import import_module
from io import BytesIO
import json
from math import isfinite, sqrt
from pathlib import Path
from urllib.parse import urlencode, urljoin

from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import expect, sync_playwright

MONITOR = '''
window.passes = []; let events = [];
const begin = GPUCommandEncoder.prototype.beginComputePass;
GPUCommandEncoder.prototype.beginComputePass = function(d) {
  events.push(d?.label || '?'); return begin.call(this, d);
};
const submit = GPUQueue.prototype.submit;
GPUQueue.prototype.submit = function(...args) {
  const value = submit.apply(this, args); passes.push(events.join('/')); events = []; return value;
};
GPURenderPassEncoder.prototype.draw = GPURenderPassEncoder.prototype.drawIndexed =
  () => { throw Error('Unexpected mesh draw'); };
Element.prototype.requestPointerLock = () => { throw Error('Unexpected pointer lock'); };
'''

# The same fixtures feed the production shader, CPU land and detached renderer.
# Recipes are discovered by geometry and role, never by asset or operation ID.
FIXTURES = r'''async (route) => {
  const load = file => import(new URL(file, route));
  const [kit, sdf, grid, {NativeLand}, {RADIUS}] = await Promise.all([
    load('kit-catalog.js'), load('sdf-kit.js'), load('world-native-grid.js'),
    load('spatial-native.js'), load('walking.js'),
  ]);
  const {KIT_MODULES, KIT_DECK, KIT_WATER, KIT_WATER_BED} = kit;
  const {SHAPE: K, modules, ops, primitives, distance, primitiveDistance} = sdf;
  const {SIZE, TILE, cellBase, cellIndex, packTile} = grid;
  const definition = op => {
    const [x,y,z,kind,hx,hy,hz,arg] = primitives.subarray(op*8,op*8+8);
    return {op, c:[x,y,z], lo:[x-hx,y-hy,z-hz], hi:[x+hx,y+hy,z+hz], kind, arg};
  };
  const recipe = a => [...ops.subarray(modules[4*a.id],modules[4*a.id]+modules[4*a.id+1])].map(definition);
  function pick(name, kind, test) {
    const found = KIT_MODULES.flatMap(asset => recipe(asset).filter(p => p.kind===kind)
      .map(shape => ({asset, shape}))).find(({asset,shape}) => test(asset,shape));
    if (!found) throw Error(`Missing bay fixture: ${name}`);
    return found;
  }
  const slab = pick('full floor slab', K.BOX, (a,p) => Math.abs(p.hi[1]-KIT_DECK)<.00002 &&
    recipe(a).every(s=>s.hi[1]<=p.hi[1]) && p.lo[0]===0 && p.lo[2]===0 && p.hi[0]===TILE && p.hi[2]===TILE);
  const mass = pick('exposed solid corner', K.BOX, (_,p) =>
    p.lo[0]===0 && p.lo[2]===0 && p.hi[1]===TILE && p.hi[0]>=2 && p.hi[2]>=2);
  const flight = pick('lower flight', K.STAIR, a => a.role==='stair_in_lo');
  const landing = pick('upper flight', K.STAIR, a => a.role==='stair_in_hi');
  const column = pick('whole column with exposed capital', K.COLUMN, (a,p) =>
    a.role==='cistern_tall_lo' && p.c[0]>2 && p.c[2]<2);
  const water = pick('navigable water', K.WATER, (_,p) => p.hi[0]-p.lo[0]>=2 && p.hi[2]-p.lo[2]>=2);
  const pages = new Map(), scenes = {}, rays = [], physics = [];
  const add = (a, cell, turn=0, mirror=0, micro=0) => {
    const [cx,cy,cz] = cell.map(v=>Math.floor(v/SIZE)), key = `${cx},${cy},${cz}`;
    if (!pages.has(key)) pages.set(key,{cx,cy,cz,detail:true,tiles:new Uint16Array(SIZE**3)});
    const index = cellIndex(...cell.map(v=>(v%SIZE+SIZE)%SIZE));
    const page = pages.get(key), word = packTile(a.asset.id,turn,micro,mirror);
    if (page.tiles[index]) throw Error(`Duplicate fixture at ${cell}`);
    page.tiles[index] = word;
    // Use the fixture's explicit forward transform, independently of recipeXZ/spin.
    const vector = ([x,y,z]) => {
      if (mirror) x=-x;
      for (let r=0;r<turn;r++) [x,z]=[-z,x];
      return [x,y,z];
    };
    const base=cell.map(cellBase), point=([x,y,z])=>{
      const [u,v,w]=vector([x-TILE/2,y,z-TILE/2]);
      return [base[0]+u+TILE/2,base[1]+v,base[2]+w+TILE/2];
    };
    return {base, point, vector, word, cell, page, shape:a.shape};
  };
  const norm = v => { const len=Math.hypot(...v); return v.map(w=>w/len); };
  const cast = (name, f, local, direction, {t,n,weld,floor=false,solid=true,far=8,owner=f}={}) => {
    const origin=f.point(local).map(Math.fround), dir=norm(f.vector(direction));
    const want=owner && {cell:owner.cell,word:owner.word,kind:owner.shape.kind};
    rays.push({name,origin,dir,solid,far,want,t:t??far,n:n&&f.vector(n),weld,floor});
  };
  const camera = (eye,look) => {
    const [x,y,z]=look.map((v,i)=>v-eye[i]);
    return {position:eye,yaw:Math.atan2(-x,-z),pitch:Math.atan2(y,Math.hypot(x,z))};
  };
  const scene = (name, fixtures, eye, look) => {
    scenes[name]={pages:[...new Set(fixtures.map(f=>f.page))], camera:camera(eye,look)};
  };

  // Four signed pages meet at a world-space edge. Sample the exact junction,
  // both sides of each face, and the same face without an adjoining slab.
  const decks = [-1,0].flatMap(x=>[-1,0].map(z=>add(slab,[x,0,z])));
  const d=decks[3], top=d.shape.hi[1];
  for (const x of [-.03,0,.03,1]) for (const z of [-.03,0,.03,1]) {
    const own=decks[(x<0?0:2)+(z<0?0:1)];
    cast(`deck ${x},${z}`,d,[x,top+2.6,z],[0,-1,0],{t:2.6,n:[0,1,0],floor:true,
      weld:x===0||z===0?3:1,owner:own});
  }
  const end=add(slab,[1,0,2]);
  // Same page but empty neighboring cell: exposed lattice clip, not a weld.
  cast('exposed slab boundary',end,[0,top+1,2],[0,-1,0],{t:1,weld:4});
  scene('deck',decks,d.point([0,top+2.6,0]),d.point([0,top,0]));

  for (const [label,cell] of [['negative',[-4,-1,-3]],['positive',[4,1,-3]]]) {
    const f=add(mass,cell), p=f.shape;
    for (const [feature,out] of [['face',[-1,0,0]],['edge',[-1,1,0]],['corner',[-1,1,-1]]]) {
      const hit=out.map((v,i)=>v<0?p.lo[i]:v>0?p.hi[i]:p.c[i]);
      const normal=norm(out), eye=hit.map((v,i)=>v+normal[i]*1.2);
      cast(`${label} ${feature}`,f,eye,normal.map(v=>-v),{t:1.2,n:normal});
    }
    cast(`${label} clear miss`,f,[p.lo[0]-.2,p.hi[1]+.2,p.c[2]],[1,0,0],{owner:null,far:TILE+.4});
  }

  const vault=pick('four-way arched hall',K.ARCH_X,(a,p)=>a.role==='arch_hall'&&a.ports===15&&p.c[2]<2);
  const arch=add(vault,[-6,0,-4],3,1),crown=arch.shape.hi[1]-kit.ARCH_SHOULDER;
  cast('open longitudinal passage',arch,[2,2,-.4],[0,0,1],{owner:null,far:4.8});
  cast('open transverse passage',arch,[-.4,2,2],[1,0,0],{owner:null,far:4.8});
  cast('arch intrados at crown',arch,[2,2,arch.shape.c[2]],[0,1,0],{t:crown-2,n:[0,-1,0],far:2});

  // Along the span the deck seats at either end; across it a 0.96 m parapet
  // blocks the same height at which the two portal approaches must stay clear.
  const bridge=pick('straight bridge',K.BOX,(a,p)=>a.role==='bridge_straight'&&p.lo[1]===0);
  for(const [cell,turn,mirror] of [[[-5,-1,6],0,0],[[6,-1,6],1,1]]){
    const f=add(bridge,cell,turn,mirror);
    for(const [face,normal] of grid.FACE.slice(0,4).entries())for(const s of [.57,3.43]){
      const [x,,z]=normal,edge=v=>TILE/2+v*(TILE/2+.08),start=[x?edge(x):s,KIT_DECK-.25,z?edge(z):s];
      cast(`straight bridge deck ${face}/${s}`,f,start,normal.map(v=>-v),{far:.18,t:.08,n:normal});
      start[1]=KIT_DECK+.35;
      if(bridge.asset.anchorMask&1<<face)cast(`open bridge end ${face}/${s}`,f,start,normal.map(v=>-v),{far:.18,owner:null});
      else cast(`bridge parapet ${face}/${s}`,f,start,normal.map(v=>-v),{far:.18,t:.08,n:normal,owner:{...f,shape:recipe(bridge.asset).find(p=>p.kind===K.SLAB)}});
    }
  }

  // Both SDF cells represent a single 25-tread flight. The hand-computed
  // heights catch a false agreement between CPU and GPU if both become ramps.
  const placements=[[-3,0,4],[3,0,4],[-3,0,-5],[3,-1,-5]];
  for (let turn=0;turn<4;turn++) for (const mirror of [0,1]) {
    // Asymmetry in the mirrored whole-column recipes below checks reflection
    // separately; both handed stair sweeps still check the encoded word.
    const [x,y,z]=placements[turn], cell=[x,y,z+mirror*3];
    const f=add(flight,cell,turn,mirror), upper=add(landing,[cell[0],y+1,cell[2]],turn,mirror);
    const eye=KIT_DECK+4.7, step=1/6, run=TILE/25;
    for (let i=0;i<25;i++) {
      const h=KIT_DECK+i*step, onPlane=Math.abs(h-TILE)<1e-8;
      cast(`turn=${turn} mirror=${mirror} tread ${i}`,f,[2,eye,TILE-(i+.5)*run],[0,-1,0],
        {t:eye-h,n:[0,1,0],floor:true,owner:h<TILE?f:upper});
      // On the storey plane both halves may own the analytic surface.
      if (onPlane) rays.at(-1).want=[f,upper].map(owner=>({cell:owner.cell,word:owner.word,kind:K.STAIR}));
    }
    if (turn===0 && !mirror) {
      scene('stairs',[f,upper],f.point([2,KIT_DECK+2.7,6.6]),f.point([2,KIT_DECK+1.8,1.9]));
      for (let i=1;i<25;i++) for (const offset of [-.00012,-.000002,0,.000002,.00012]) {
        const hi=eye-KIT_DECK-i*step, lo=hi+step;
        cast(`riser ${i} offset ${offset}`,f,[2,eye,TILE-i*run+offset],[0,-1,0],
          {t:Math.abs(offset)<.00001?[lo,hi]:offset<0?hi:lo});
        rays.at(-1).want=[f,upper].map(owner=>({cell:owner.cell,word:owner.word,kind:K.STAIR}));
      }
    }
  }

  for (const [k,cell,turn,mirror,micro] of [[0,[-5,0,2],0,0,0],[1,[5,-1,1],1,1,3]]) {
    const f=add(column,cell,turn,mirror,micro), p=f.shape;
    const [x,,z]=p.c, y=p.lo[1]+.60*(p.hi[1]-p.lo[1]), shaft=p.arg+.006*micro;
    // On the flat part of either band the polynomial smooth minimum adds
    // this exact radial offset when shaft and collar are within one bevel.
    const collar=Math.max(shaft,sdf.COLUMN_CAP)+Math.max(0,sdf.BEVEL-Math.abs(shaft-sdf.COLUMN_CAP))**2/(4*sdf.BEVEL);
    for (const [name,h,r] of [['base',p.lo[1]+.075,collar],['shaft',y,shaft],
                               ['capital',p.hi[1]-.12,collar]]) {
      cast(`${k} whole column ${name}`,f,[x-.64,h,z],[1,0,0],{t:.64-r,n:[-1,0,0]});
      if (!k) scene(`column-${name}`,[f],f.point([x-.95,h,z]),f.point([x,h,z]));
    }
    for (const [name,dx,hit] of [['blocked',-.026,true],['clear',.026,false]]) {
      const [u,v,w]=f.point([x-shaft-RADIUS-dx,y,z]);
      physics.push([`column ${k} capsule ${name}`, land => {
        const clearance=land.clearance(u,w,v-.28,v+.28);
        return {ok:Number.isFinite(clearance)&&(hit?clearance<-.015:clearance>.015),clearance};
      }]);
    }
  }

  const pool=add(water,[-5,-1,-1],1,1), [wx,,wz]=pool.shape.c;
  const bedShape=recipe(water.asset).find(p=>p.kind!==K.WATER&&
    Math.abs(p.hi[1]-KIT_WATER_BED)<.00002&&wx>p.lo[0]&&wx<p.hi[0]&&wz>p.lo[2]&&wz<p.hi[2]);
  if (!bedShape) throw Error('Missing solid bed below water');
  const wet=pool.point([wx,KIT_WATER,wz]), bed=pool.point([wx,KIT_WATER_BED,wz]);
  cast('water interface',pool,[wx,KIT_WATER+.8,wz],[0,-1,0],{t:.8,solid:false,n:[0,1,0]});
  cast('solid trace ignores water',pool,[wx,KIT_WATER+.8,wz],[0,-1,0],
    {t:.8+KIT_WATER-KIT_WATER_BED,n:[0,1,0],floor:true,owner:{...pool,shape:bedShape}});
  scene('water',[pool],pool.point([wx,KIT_WATER+1.25,wz]),wet);
  physics.push(['walkable bed and non-solid water', land => {
    const [x,y,z]=wet, surface=land.waterSurface(x,y-.05,z), floor=land.floor(x,z,y+.7,0,bed[1]-.1);
    const clear=land.clear(x,y+.01,z,y+.45);
    return {ok:Math.abs(surface-y)<.0002&&Math.abs(floor-bed[1])<.0002&&clear,surface,floor,clear};
  }]);

  const upperWell=pick('cistern skylight',K.SLAB,a=>a.role==='cistern_lantern');
  const upper=add(upperWell,[-6,0,-5]);
  const wetWell=pick('lower cistern',K.WATER,a=>a.role==='cistern_tall_lo');
  const well=add(wetWell,[-6,-1,-5]);
  for(const solid of [true,false])cast(`skylight clear above (${solid})`,upper,[2,.05,2],[0,1,0],{owner:null,far:4.1,solid});
  cast('wet skylight basin remains wet',well,[2,KIT_WATER+.8,2],[0,-1,0],{t:.8,solid:false,n:[0,1,0]});

  const land=new NativeLand(); for (const c of pages.values()) land.install(c);
  const cpu = (a,hit) => {
    const col=a.solid ? land.raycast(...a.origin,...a.dir,a.far) : null;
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
  const world = new SDFWorld(device, {});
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
  const renderer=await createCaptureRenderer();
  let current;
  window.snapJoint=async (name,mode) => {
    const {pages,camera}=jointFixtures.scenes[name];
    const width=161,height=129;
    if (current!==name) {
      renderer.load({camera,width,height,far:16,mobile:false},pages);
      current=name;
    }
    const start=passes.length;
    const {rgba,render}=await renderer.render(mode);
    const submissions=passes.slice(start);
    let bytes=''; for (const b of rgba) bytes+=String.fromCharCode(b);
    return {width,height,rgba:btoa(bytes),render,submissions,ray:await renderer.probe()};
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
    if not isinstance(actual, (float, int)) or not isfinite(actual):
        return False
    return any(abs(actual - value) <= epsilon for value in (target if isinstance(target, list) else [target]))


def validate_readbacks(result):
    failures, groups = [], Counter()
    error, residual = 0., 0.
    for case in result['cases']:
        a, hit, cpu = (case[k] for k in ('a', 'hit', 'cpu'))
        name = a['name']
        # Distances include almost tangent hits; density at the hit is much tighter.
        valid = near(hit['t'], a['t'], .002)
        owners = a['want'] if isinstance(a['want'], list) else [a['want']] if a['want'] else []
        if owners:
            valid &= any(all(hit[k] == owner[k] for k in ('kind', 'word', 'cell')) for owner in owners)
            valid &= all(near(v, 0, .00015) for v in (hit['residual'], cpu.get('atHit'), cpu.get('atOp')))
            valid &= near(sqrt(sum(n*n for n in hit['n'])), 1, .003) if all(isinstance(n, (int, float)) for n in hit['n']) else False
            residual = max(residual, abs(hit['residual'] or 0))
        else:
            valid &= hit['word'] == 0 and hit['kind'] == -1
        if a.get('n') is not None:
            valid &= all(near(v, n, .003) for v, n in zip(hit['n'], a['n']))
        if a.get('weld') is not None:
            valid &= hit['weld'] == a['weld']
        if a['solid']:
            col = cpu.get('col')
            if owners:
                valid &= bool(col) and near(col['distance'], a['t'], .002)
                valid &= bool(col) and any(col['word'] == o['word'] and
                    [col['gx'],col['gy'],col['gz']] == o['cell'] for o in owners)
                # A ray exactly on a representational tread boundary can hit either tread.
                if col and not isinstance(a['t'], list):
                    error = max(error, abs(hit['t'] - col['distance']))
                    valid &= near(hit['t'], col['distance'], .002)
            else:
                valid &= col is None
        if a['floor']:
            valid &= near(cpu.get('floor'), a['origin'][1] - hit['t'], .002)
        if not valid:
            failures.append(case)
        groups['stairs' if 'tread' in name or name.startswith('riser') else 'surfaces'] += 1
    failures.extend(p for p in result['physics'] if not p['ok'])
    for failure in failures[:20]:
        print('FAIL', json.dumps(failure, ensure_ascii=True), flush=True)
    assert not failures, f'{len(failures)} geometry/collision failures'
    print(f"WebGPU {result['adapter']}: {groups['stairs']} stair rays, {groups['surfaces']} other rays, "
          f"{len(result['physics'])} collision checks; max CPU/GPU depth delta {error:.6f} m, "
          f"max GPU residual {residual:.6f} m.", flush=True)


def uniform(image, color, tolerance=1):
    return all(abs(v - c) <= tolerance for values, c in zip(image.getextrema(), color) for v in values)


def op_color(op):
    bits = (op*0x9e3779b1 + 0x85ebca6b) & 0xffffffff
    bits = ((bits ^ (bits >> 16))*0x7feb352d) & 0xffffffff
    bits ^= bits >> 15
    return tuple(round(.23*255 + .71*((bits >> k) & 255)) for k in (0,8,16))


def render_fixtures(page, route, images):
    page.evaluate(CAPTURE, route)

    def grab(name, mode, label=None):
        r = page.evaluate('([fixture,mode])=>snapJoint(fixture,mode)', [name,mode])
        pic = Image.frombytes('RGBA', (r['width'],r['height']), b64decode(r['rgba'])).convert('RGB')
        suffix = ['inspect'] if 0 < mode < 8 else {
            0: ['primary','occlusion','meter','present'],
            17: ['inspectSurface','occlusion','inspectScreen'],
            18: ['inspectSurface','inspectScreen'],
            19: ['inspectSurface','occlusion','inspectScreen'],
        }.get(mode, ['inspectDetail'])
        passes = list(dict.fromkeys('/'.join(r['submissions']).split('/')))
        assert [p for p in passes if p not in ('','probe','publishProbes')] == suffix, (mode,r['submissions'])
        assert r['render']['passes'][-1] == suffix[-1], (mode,r['render'])
        if mode in (0,17,19):
            assert r['render']['historyReprojected'] and r['render']['historyBytes'] > 80, r['render']
        assert r['ray']['status'] == 'hit' and abs(r['ray']['residual']) <= .00015, (name,mode,r['ray'])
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
        deck, _ = grab('deck',1,'deck geometry')
        cells, _ = grab('deck',3,'deck cell boundaries')
        assert ImageStat.Stat(ImageChops.difference(deck,cells)).mean[0] > .1
        ids, _ = grab('deck',5,'deck module IDs')
        assert len({ids.getpixel((x,y)) for x in (60,100) for y in (45,85)}) == 4
        for name, target in [('base',(101,140,255)),('shaft',(34,223,177)),('capital',(255,209,102))]:
            image, hit = grab(f'column-{name}',23)
            assert center(image) == target, (name,center(image),hit)
        for mode in (0,4,7,8,9,10,11,13,14,15,16,17,18,19,20,21,22):
            # Select an on-surface camera; shadow and probe views can be uniformly dark.
            name = {14:'deck',21:'water',22:'column-shaft'}.get(mode,'stairs')
            image, hit = grab(name,mode)
            if mode == 4:
                lo, hi = image.convert('L').getextrema()
                assert lo < 35 and hi > 220, (lo,hi)
            elif mode == 21:
                assert center(image) != (48,52,59), (center(image),hit)
        print('WebGPU: all 24 diagnostic pipelines submitted and produced readable surfaces.', flush=True)
    finally:
        page.evaluate('closeJoints()')


def verify_game(page, route, mobile, images, shots):
    requests = []
    page.on('request', lambda req: requests.append(req.url))
    mode = 'coverage' if mobile else 'geometry'
    query = {'seed':'sun-court','no-pointer-lock':'','inspect':mode}
    if not mobile:
        query['debug'] = '1'
    page.goto(route + ('zh/' if mobile else '') + '?' + urlencode(query))
    page.locator('#game:is([data-state=ready],[data-state=error])').wait_for(state='attached',timeout=90000)
    expect(page.locator('#game')).to_have_attribute('data-state','ready')
    expect(page.locator('#inspect-sdf')).to_have_value(mode)
    modes = page.locator('#inspect-sdf option').evaluate_all('o=>Object.fromEntries(o.map(x=>[x.value,+x.dataset.mode]))')
    assert sorted(modes.values()) == list(range(24)), modes
    assert {'normals','weld','primitive','coverage','column-assembly'} <= modes.keys(), modes
    assert not any('diagnostics.min.js' in url for url in requests)
    assert not page.evaluate('Boolean(window.strataCourtsDiagnostics)')
    page.locator('#start-game').click()
    page.wait_for_function('passes.length>0')
    assert page.evaluate('expected => passes.every(p=>p===expected)', 'inspectDetail' if mobile else 'inspect')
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
    page.locator('#inspect-sdf').select_option('weld')
    expect(page.locator('#game')).to_have_attribute('data-inspect-view', 'weld')
    expect(page.locator('#inspect-legend')).to_contain_text('跨单元相接' if mobile else 'Cross-cell continuation')
    page.locator('#diagnostics-probe').click()
    expect(page.locator('#diagnostics-status')).to_have_text('已取样中心射线。' if mobile else 'Center ray sampled.')
    page.locator('#diagnostics-world summary').click()
    expect(page.locator('#diagnostics-world')).to_contain_text('构建用时' if mobile else 'Build time')
    page.locator('#diagnostics-render summary').click()
    expect(page.locator('#diagnostics-render')).to_contain_text('inspectDetail')
    with page.expect_download() as downloaded:
        page.locator('#diagnostics-export').click()
    snapshot = json.loads(downloaded.value.path().read_text(encoding='utf-8'))
    assert snapshot['seed'] == 'sun-court' and snapshot['view'] == {'key':'weld','id':modes['weld']}, snapshot['view']
    ray = snapshot['ray']
    assert ray['status'] in ('hit','miss') and ray['steps'] > 0, ray
    assert snapshot['render']['mode'] == modes['weld'] and len(snapshot['pose']['cameraMeters']) == 3
    assert snapshot['scene']['districts']
    if ray['status'] == 'hit':
        assert snapshot['tileMatch'] is True and list(snapshot['model']['cell'].values()) == ray['cell'], snapshot['model']
    timing = snapshot['world']['district']['generation']['timingMs']
    assert (timing is None if mobile else timing['total'] >= timing['tiles'] >= 0), timing
    expect(page.locator('#resume-game')).to_be_in_viewport()
    if shots:
        shots.mkdir(parents=True,exist_ok=True)
        page.screenshot(path=shots/('diagnostics-zh-mobile.png' if mobile else 'diagnostics-en-desktop.png'))
    page.locator('#diagnostics-toggle').uncheck()
    expect(page.locator('#game-diagnostics')).to_be_hidden()
    page.locator('#inspect-sdf').select_option('lit')
    page.locator('#resume-game').click()
    page.wait_for_function('passes.at(-1).endsWith("primary/occlusion/meter/present")')


def verify_capture(page, route):
    page.goto(route + '?seed=sun-court&debug=1&capture=1&no-pointer-lock')
    page.wait_for_function("window.strataCourtsDiagnostics && document.querySelector('#game').dataset.state === 'ready'",
                           timeout=90000)
    result = page.evaluate('''async () => {
      const api=window.strataCourtsDiagnostics;
      const before=await api.describe();
      try {
        const camera={...before.camera,pitch:-Math.PI/2};
        const {sceneId}=await api.prepare({width:161,height:129,radius:0,camera});
        const options={sceneId,mode:'primitive'};
        const [first, report, again]=await Promise.all([api.capture(options),api.inspect({sceneId}),api.capture(options)]);
        return {width:first.width,height:first.height,png:first.png,same:first.png===again.png,
          unchanged:JSON.stringify(before.camera)===JSON.stringify((await api.describe()).camera),report};
      } finally { await api.close(); }
    }''')
    assert (result['width'],result['height']) == (161,129) and result['same'] and result['unchanged']
    im = Image.open(BytesIO(b64decode(result['png']))).convert('RGB')
    assert im.size == (161,129) and im.getpixel((80,64)) != (24,24,24)
    snapshot = result['report']
    ray = snapshot['ray']
    assert ray['status'] == 'hit' and snapshot['tileMatch'] is True, ray
    assert abs(ray['residual']) <= .00015 and len(snapshot['model']['asset']['faces']) == 6, snapshot['model']
    assert list(snapshot['model']['cell'].values()) == ray['cell']
    topology = snapshot['world']['district']['interfaces']['topology']['local']
    for key in ('faces','gravity'):
        tally = topology[key]
        assert tally['checked'] > 0 and tally['invalid'] == tally['mismatches'] == 0, (key,tally)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('--chromium', help='Path to a local Chromium executable')
    parser.add_argument('--shots', type=Path, help='Directory for screenshots')
    parser.add_argument('--readback-only', action='store_true', help='Run trace and collision checks only')
    args = parser.parse_args()
    base = args.base.rstrip('/') + '/'
    route = urljoin(base, 'games/strata-courts/')
    smoke = import_module('strata-courts-smoke')
    errors, images = [], {}
    with sync_playwright() as pw:
        browser = smoke.launch_chromium(pw,args.chromium)
        try:
            ctx = browser.new_context(viewport={'width':721,'height':449},reduced_motion='reduce')
            ctx.add_init_script(MONITOR)
            page = ctx.new_page()
            smoke.watch_errors(page,errors)
            page.route('**/__strata-joints',lambda r:r.fulfill(content_type='text/html',body='<!doctype html>'))
            page.goto(urljoin(base,'__strata-joints'))
            page.evaluate(FIXTURES,route)
            validate_readbacks(page.evaluate(READBACK,route))
            assert not errors, errors
            if args.readback_only:
                return
            render_fixtures(page,route,images)
            ctx.close()
            assert not errors, errors
            for mobile in (False,True):
                size = {'width':390,'height':720} if mobile else {'width':1080,'height':768}
                ctx = browser.new_context(viewport=size,has_touch=mobile,reduced_motion='reduce')
                ctx.add_init_script(MONITOR)
                page = ctx.new_page()
                smoke.watch_errors(page,errors)
                verify_game(page,route,mobile,images,args.shots)
                ctx.close()
            ctx = browser.new_context(viewport={'width':390,'height':720},reduced_motion='reduce')
            ctx.add_init_script(MONITOR)
            page = ctx.new_page()
            smoke.watch_errors(page,errors)
            verify_capture(page,route)
            ctx.close()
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
