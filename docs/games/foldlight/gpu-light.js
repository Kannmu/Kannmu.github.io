import { KIT_CATALOG } from './kit-catalog.js';

const WGSL = ['scene', 'probes', 'screen'];
const BRICK = 32;
const SIDE = 9;
const CHUNK = 32;
const FRAME_BYTES = 272;
const SPACINGS = [2, 4, 8];
const mod = (x, n) => ((x % n) + n) % n;
const key = (x, y, z) => `${x},${y},${z}`;
const slotOf = (x, y, z) => mod(x, SIDE) + SIDE * (mod(z, SIDE) + SIDE * mod(y, SIDE));
const binding = (binding, resource) => ({ binding, resource });
const buf = (n, buffer) => binding(n, { buffer });

async function shaderSource() {
  const entry = new URL(import.meta.url);
  if (entry.pathname.endsWith('.min.js')) {
    const url = new URL('./assets/lighting.wgs', entry);
    url.search = entry.search;
    const response = await fetch(url);
    if (!response.ok) throw Error(`Lighting archive: HTTP ${response.status}`);
    return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).text();
  }
  const parts = await Promise.all(WGSL.map(async name => {
    const url = new URL(`./gpu-light-${name}.wgsl`, import.meta.url);
    url.search = new URL(import.meta.url).search;
    const response = await fetch(url);
    if (!response.ok) throw Error(`Foldlight lighting ${name}: HTTP ${response.status}`);
    return response.text();
  }));
  return parts.join('\n');
}

async function compile(device, format) {
  const module = device.createShaderModule({ label: 'Foldlight lighting', code: await shaderSource() });
  const info = await module.getCompilationInfo();
  const errors = info.messages.filter(m => m.type === 'error');
  if (errors.length) throw Error(errors.map(m => `lighting WGSL ${m.lineNum}:${m.linePos} ${m.message}`).join('\n'));
  const compute = (entryPoint) => device.createComputePipelineAsync({ label: entryPoint, layout: 'auto', compute: { module, entryPoint } });
  return Promise.all([compute('updateProbes'), compute('shadeHalf'), device.createRenderPipelineAsync({
    label: 'Foldlight joint bilateral resolve', layout: 'auto', vertex: { module, entryPoint: 'fullVertex' },
    fragment: { module, entryPoint: 'composite', targets: [{ format }] }, primitive: { topology: 'triangle-list' },
  })]);
}

function writeCamera(block, offset, c, origin) {
  block.set([c.position[0]-origin[0], c.position[1]-origin[1], c.position[2]-origin[2], c.near], offset);
  block.set([...c.right, c.tanX], offset + 4);
  block.set([...c.up, c.tanHalfFovY], offset + 8);
  block.set([...c.forward, c.far], offset + 12);
}
function snapshot(c, aspect) {
  return { position: [...c.position], right: [...c.right], up: [...c.up], forward: [...c.forward],
    near: c.near, far: c.far, tanHalfFovY: c.tanHalfFovY, tanX: c.tanHalfFovY * aspect };
}
function grids(eye) {
  return SPACINGS.map(s => eye.map(v => (Math.floor(v / s) - 3.53) * s));
}
function writeGrids(block, offset, g, origin) {
  for (let i=0; i<3; i++) block.set([g[i][0]-origin[0],g[i][1]-origin[1],g[i][2]-origin[2],SPACINGS[i]],offset + i*4);
}

/** Call only after submitting the first raster frame. This factory is asynchronous;
 * it neither requests a device nor configures a canvas nor submits commands. */
export async function createLighting({ device, format, sdf }) {
  if (!(sdf instanceof Uint16Array) || sdf.length < 32768 || sdf.length % 32768) throw TypeError('Expected canonical 32^3 float16 SDF bricks');
  const [probePipeline, screenPipeline, compositePipeline] = await compile(device, format);
  const bricks = sdf.length / 32768;
  const resources = [];
  const allocate = (label, size, usage) => {
    const buffer = device.createBuffer({ label, size, usage });
    resources.push(buffer); return buffer;
  };
  const storage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
  const frameBuffer = allocate('Lighting camera and cascades', FRAME_BYTES, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
  const world = device.createTexture({ label: 'Lighting 9^3 chunk torus', dimension: '3d',
    size: [72,72,72], format: 'r16uint', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  resources.push(world);
  const types = allocate('Ray hit material roles', bricks*4, storage);
  device.queue.writeBuffer(types, 0, Uint32Array.from({ length: bricks }, (_, id) => {
    const m = KIT_CATALOG[id]; return m?.role === 'water' ? 1 | (m.water << 8) : m?.role === 'room' && m.style === 2 ? 4 : 0;
  }));
  const atlas = device.createTexture({ label: 'Trilinear local module fields', dimension: '3d', format: 'r16float',
    size: [Math.min(8,bricks)*BRICK, Math.min(4,Math.ceil(bricks/8))*BRICK, Math.ceil(bricks/32)*BRICK],
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  resources.push(atlas);
  for (let i=0; i<bricks; i++) device.queue.writeTexture({ texture: atlas, origin: [(i%8)*32,(Math.floor(i/8)%4)*32,Math.floor(i/32)*32] },
    sdf.subarray(i*32768,(i+1)*32768), { bytesPerRow: 64, rowsPerImage: 32 }, [32,32,32]);
  const probeBuffers = [0,1].map(i => allocate(`DDGI field ${i}`, 3*512*6*16, storage));
  const sceneBindings = [buf(0,frameBuffer),binding(1,world.createView()),binding(2,atlas.createView()),
    binding(3,device.createSampler({ minFilter: 'linear', magFilter: 'linear' }))];
  const group = (pipeline, entries) => device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries });
  const probeGroups = [0,1].map(i => group(probePipeline, [...sceneBindings, buf(4,types),buf(5,probeBuffers[1-i]),buf(6,probeBuffers[i])]));
  const frame = new Float32Array(FRAME_BYTES/4);
  const chunks = new Map(), owners = new Array(SIDE**3).fill(null), empty = new Uint16Array(512);
  let width=0, height=0, halfW=0, halfH=0, images=[], screenGroups=[], resolveGroups=[], lastInputs;
  let tick=0, warmup=0, prevCamera, oldGrid, chunkCenter, dirty=true, historyValid=false, destroyed=false;

  function syncTiles(center) {
    if (!dirty && chunkCenter && center.every((v,i) => v===chunkCenter[i])) return;
    // Unchanged slices retain their physical addresses when the origin moves.
    const desired = new Array(SIDE**3).fill(null);
    for (const item of chunks.values()) {
      if (item.coord.every((v,i) => Math.abs(v-center[i])<=4)) desired[item.slot]=item;
    }
    for (let s=0; s<owners.length; s++) if (owners[s] !== desired[s]) {
      const origin=[s%9, Math.floor(s/9)%9, Math.floor(s/81)].map(x=>x*8);
      device.queue.writeTexture({texture:world,origin},desired[s]?.tiles ?? empty,{bytesPerRow:16,rowsPerImage:8},[8,8,8]);
      owners[s]=desired[s];
    }
    chunkCenter=center; dirty=false;
  }
  function resize(w,h) {
    w=Math.max(1,Math.trunc(w)); h=Math.max(1,Math.trunc(h));
    if (w===width && h===height) return;
    for (const image of images) image.texture.destroy();
    width=w; height=h; halfW=Math.ceil(w/2); halfH=Math.ceil(h/2);
    images=['light A','light B','guide A','guide B'].map(label => {
      const texture = device.createTexture({ label: `Half-resolution ${label}`, size:[halfW,halfH],format:'rgba16float',
        usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING });
      return { texture, view:texture.createView() };
    });
    historyValid=false; lastInputs=null;
  }
  function bindInputs({ albedo, normal, depth }) {
    if (lastInputs && lastInputs[0]===albedo && lastInputs[1]===normal && lastInputs[2]===depth) return;
    lastInputs=[albedo,normal,depth]; const gb=[binding(7,albedo),binding(8,normal),binding(9,depth)];
    for (let i=0; i<2; i++) {
      screenGroups[i]=group(screenPipeline,[...sceneBindings,buf(4,types),buf(5,probeBuffers[i]),...gb,
        binding(10,images[1-i].view),binding(11,images[3-i].view),binding(12,images[i].view),binding(13,images[2+i].view)]);
      resolveGroups[i]=group(compositePipeline,[buf(0,frameBuffer),...gb,binding(10,images[i].view),binding(11,images[2+i].view)]);
    }
  }
  return {
    activeFrames: 96, drawCalls: 1, triangles: 1,
    install({cx,cy,cz,tiles}) {
      if (!(tiles instanceof Uint16Array) || tiles.length!==512) throw TypeError('Expected 8^3 packed Foldlight tiles');
      chunks.set(key(cx,cy,cz),{ coord:[cx,cy,cz],slot:slotOf(cx,cy,cz),tiles }); dirty=true;
    },
    drop(cx,cy,cz) { if (chunks.delete(key(cx,cy,cz))) dirty=true; },
    resize,
    encode(encoder, input) {
      if (destroyed || !width) throw Error('Lighting must be live and resized before encoding');
      const c=snapshot(input.camera,width/height), center=c.position.map(v=>Math.floor(v/CHUNK)), origin=center.map(v=>v*CHUNK);
      const g=grids(c.position); syncTiles(center); bindInputs(input);
      const last=prevCamera??c;
      const nearLast=c.position.every((v,i)=>Math.abs(v-last.position[i])<48);
      writeCamera(frame,0,c,origin); writeCamera(frame,16,last,origin);
      frame.set([...center.map(v=>mod(v,9)),input.time??0],32);
      frame.set([tick,Number(historyValid && nearLast),Number(Boolean(oldGrid) && nearLast),0],36);
      const fade=warmup/16;
      frame.set([Math.max(1,input.camera.fogFar ?? c.far),Math.max(0,Math.min(1,(input.camera.sky ?? 15)/15)),fade*fade*(3-2*fade),0],64);
      writeGrids(frame,40,g,origin); writeGrids(frame,52,oldGrid??g,origin);
      device.queue.writeBuffer(frameBuffer,0,frame);
      const i=tick&1;
      let pass=encoder.beginComputePass({ label:'Scroll and integrate DDGI' });
      pass.setPipeline(probePipeline); pass.setBindGroup(0,probeGroups[i]); pass.dispatchWorkgroups(24); pass.end();
      pass=encoder.beginComputePass({ label:'Half-resolution sun, SSGI and GTAO' });
      pass.setPipeline(screenPipeline); pass.setBindGroup(0,screenGroups[i]); pass.dispatchWorkgroups(Math.ceil(halfW/8),Math.ceil(halfH/8)); pass.end();
      pass=encoder.beginRenderPass({ label:'Bilateral lighting composite', colorAttachments:[{view:input.target,loadOp:'clear',storeOp:'store',clearValue:{r:0,g:0,b:0,a:1}}] });
      pass.setPipeline(compositePipeline); pass.setBindGroup(0,resolveGroups[i]); pass.draw(3); pass.end();
      oldGrid=g; prevCamera=c; historyValid=true; tick=(tick+1)%0x100000; warmup=Math.min(16,warmup+1);
    },
    destroy() {
      if (destroyed) return; destroyed=true;
      for (const r of resources) r.destroy();
      for (const {texture} of images) texture.destroy();
      chunks.clear(); owners.fill(null); lastInputs=null; screenGroups=[]; resolveGroups=[]; images=[];
    },
  };
}
