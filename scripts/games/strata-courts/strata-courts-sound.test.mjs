import test from 'node:test';
import assert from 'node:assert/strict';
import { Explorer, EYE } from '../../../docs/games/strata-courts/walking.js';
import { NativeLand } from '../../../docs/games/strata-courts/spatial-native.js';
import { KIT_MODULES, KIT_WATER } from '../../../docs/games/strata-courts/kit-catalog.js';
import { packTile, cellIndex } from '../../../docs/games/strata-courts/world-native-grid.js';
import { sampleSoundscape, stepVoice, impulseLengths, roomMix } from '../../../docs/games/strata-courts/soundscape.js';

const near=(x,y,tol=1e-8)=>assert.ok(Math.abs(x-y)<=tol,`${x} != ${y} ± ${tol}`);
const flat=(waterSurface=()=>undefined)=>({clear:()=>true,support:()=>0,trace:()=>1,floor:()=>0,revision:0,waterSurface});
const start={x:0,y:EYE,z:0,pitch:0,yaw:0};
const advance=(body,ticks,input={})=>{for(let i=0;i<ticks;i++) body.update(1/120,{side:0,forward:1,...input});};

test('distance-driven walk, run, crouch and wade attain their speeds and cadences',()=>{
  for(const [input,speed,spacing,water] of [[{},1.85,.96],[{run:true},3.15,1.18],[{crouch:true},1.15,.72],[{},1.25,.96,true],[{run:true},1.25,1.18,true]]) {
    const body=new Explorer(flat(()=>water?KIT_WATER:undefined),start), times=[];let tick=0;
    body.onStep=()=>times.push(tick);for(;tick<1200;tick++) advance(body,1,input);
    near(-body.vz,speed);near(times.length,Math.floor(-body.z/spacing));
    near((times.at(-1)-times[1])/(times.length-2)/120,spacing/speed,.002);
  }
  let water=true;const body=new Explorer(flat(()=>water?KIT_WATER:undefined),start);advance(body,150);water=false;
  const residue=[];body.onStep=(_,wet)=>residue.push(wet);advance(body,550);
  assert.deepEqual(residue.slice(0,7),[1,5/6,4/6,3/6,2/6,1/6,0]);
});

test('8 mm eye motion requires explicit no-preference, is gait-only and does not change feet',async()=>{
  const pref={matches:true};globalThis.matchMedia=q=>{assert.equal(q,'(prefers-reduced-motion: no-preference)');return pref;};
  try {
    const {Explorer:Motion}=await import('../../../docs/games/strata-courts/walking.js?motion-test');
    const body=new Motion(flat(),start);let peak=0;
    for(let i=0;i<200;i++){advance(body,1);near(body.footY,0);near(body.y,EYE);peak=Math.max(peak,Math.abs(body.cameraY-body.y));}
    near(peak,.008,.00002);pref.matches=false;advance(body,2);near(body.y,body.cameraY);
    pref.matches=true;advance(body,240,{forward:0});near(body.y,body.cameraY);assert.equal(body.moving(),false);
    const noMedia=new Explorer(flat(),start);advance(noMedia,100);near(noMedia.y,noMedia.cameraY);
  } finally {delete globalThis.matchMedia;}
});

test('ten 32 m head-relative rays; six nearest real reflectors, not missing coverage',()=>{
  const rays=[], hits=[4,8,2,1,16,30,.2,25,undefined,{unknown:true,distance:.01}], land={at:()=>true,
    raycast(x,y,z,dx,dy,dz,range,stop){assert.deepEqual([x,y,z,range,stop],[2,4,6,32,true]);rays.push([dx,dy,dz]);
      const h=hits[rays.length-1];return typeof h==='number'?{distance:h}:h;}};
  const e=sampleSoundscape(land,{...start,cameraX:2,cameraY:4,cameraZ:6,yaw:Math.PI/2,pitch:Math.PI/6});
  assert.equal(rays.length,10);for(const d of rays) near(Math.hypot(...d),1);
  near(rays[0][0],-Math.sqrt(3)/2);near(rays[0][1],.5);near(rays[1][2],-1);near(rays[4][1],Math.sqrt(3)/2);
  assert.deepEqual(e.taps.map(t=>t.distance),[.2,1,2,4,8,16]);near(e.taps[0].delay,.004);near(e.taps[0].pan,Math.SQRT1_2);
  near(e.taps[1].pan,-1);near(e.taps[4].pan,1);near(e.taps[4].delay,16/343);near(e.taps[4].gain/e.taps[3].gain,1/4);
  near(e.openness,1/9);near(e.coverage,.9);assert.equal(e.rays.at(-1).distance,null);
  near(roomMix({openness:0,coverage:.1,path:4}).beds[0],Math.sqrt(.1));
  const unknown=sampleSoundscape({at:()=>true,raycast:()=>({unknown:true,distance:0})},start);
  assert.deepEqual(unknown.taps,[]);assert.equal(unknown.path,null);assert.equal(unknown.openness,null);assert.deepEqual(roomMix(unknown).beds,[0,0,0]);
  const far=sampleSoundscape({at:()=>true,raycast:()=>({distance:31})},start);near(far.taps[0].delay,.16);
});

test('real resident pool to the right rotates left; a solid bay blocks the drip',()=>{
  const role=(r)=>packTile(KIT_MODULES.find(a=>a.role===r).id);
  const land=new NativeLand(),page={cx:0,cy:0,cz:0,detail:true,tiles:new Uint16Array(512)};
  page.tiles[cellIndex(4,1,2)]=packTile(KIT_MODULES.find(a=>a.role==='court_water'&&a.faces.slice(0,4).every(f=>f===6)).id);land.install(page);
  const p={x:8,y:4.5,z:8,yaw:0,pitch:0},e=sampleSoundscape(land,p);
  assert.ok(e.water?.pan>.9,JSON.stringify(e.water));near(sampleSoundscape(land,{...p,yaw:Math.PI}).water.pan,-e.water.pan);
  page.tiles[cellIndex(3,1,2)]=role('solid');assert.equal(sampleSoundscape(land,p).water,null);
  page.tiles[cellIndex(2,1,2)]=role('water_vault');
  const cistern=sampleSoundscape(land,p);assert.equal(cistern.cistern,true);assert.equal(cistern.wading,false);
  assert.ok(roomMix(cistern).rooms[3]>.22);
});

test('dry/wet layer windows, timing, variation and foot alternation',()=>{
  const dry=stepVoice({},0,0,()=>.5),wet=stepVoice({waterY:.42},0,17,()=>.5);
  assert.deepEqual(dry.layers.map(l=>[l.name,l.lo,l.hi,l.attack,l.decay,l.delay]),[
    ['heel',95,190,.009,.110,0],['roll',320,680,.018,.135,.026],['dust',1050,1650,.006,.065,.037]]);
  near(20*Math.log10(dry.layers[2].amount/dry.layers[0].amount),-18);
  assert.deepEqual(wet.layers.slice(-2).map(l=>[l.name,l.lo,l.hi,l.attack,l.decay]),[['push',160,480,.035,.260],['slap',850,2100,.012,.142]]);
  assert.equal(dry.pan,-.08);assert.equal(wet.pan,.08);assert.equal(stepVoice({},0,18).pan,-.08);
  assert.notDeepEqual(stepVoice({},0,0,()=>0).layers,stepVoice({},0,0,()=>.99).layers);
  const small=stepVoice({crouched:true},0,0,()=>.5);assert.ok(small.layers[0].amount<dry.layers[0].amount);
  near(stepVoice({},0,0,()=>0).layers[1].delay,.023);near(stepVoice({},0,0,()=>1).layers[1].delay,.029);
  for(const role of ['bridge_straight','stair_in_lo']) {
    const w=packTile(KIT_MODULES.find(a=>a.role===role).id), material={land:{raycast:()=>({word:w})},footY:2,x:3,z:4};
    const layers=stepVoice(material,0,0,()=>.5).layers;
    for(const i of [0,1]) near(layers[i].center,.91*dry.layers[i].center);
  }
  assert.deepEqual(impulseLengths,[.45,1.35,2.65,4.2]);
  for(const zone of [{wading:true},{cistern:true}]) {
    const {rooms,sheen}=roomMix({path:.35,openness:0,...zone}); assert.ok(rooms[3]>.3);near(sheen,2.8);
  }
  const a=roomMix({openness:.2,path:4}),b=roomMix({openness:.2,path:4.005}),pool=roomMix({openness:.2,path:4,water:{distance:1}});
  near(a.rooms.reduce((s,n)=>s+n*n,0),b.rooms.reduce((s,n)=>s+n*n,0));assert.ok(a.rooms.filter(Boolean).length===2 && a.rooms.every((v,i)=>Math.abs(v-b.rooms[i])<.001));
  assert.ok(pool.beds[2]>.5&&a.beds[2]===0&&pool.rooms[2]>a.rooms[2]);
});

// Stand-in audio clock: verify that not only the master, but sources, delays,
// convolvers and the future drip callback belong to the old mix lifetime.
class RecordingContext {
  sampleRate=8000;currentTime=0;state='suspended';nodes=[];destination={};
  node(type){const param=()=>({value:0,setTargetAtTime(v){this.value=v;},setValueAtTime(v){this.value=v;},linearRampToValueAtTime(v){this.value=v;},exponentialRampToValueAtTime(v){this.value=v;}});
    const n={type,links:[],connect(to){this.links.push(to);return to;},disconnect(){this.cut=true;},start(){this.started=true;},stop(time){this.stopTime=time??0;}};
    for(const k of ['gain','frequency','Q','pan','delayTime','playbackRate','offset']) n[k]=param();this.nodes.push(n);return n;}
  createBufferSource(){return this.node('source');} createOscillator(){return this.node('osc');} createConstantSource(){return this.node('stopper');}
  createGain(){return this.node('gain');} createStereoPanner(){return this.node('pan');} createDelay(){return this.node('delay');}
  createConvolver(){return this.node('ir');} createBiquadFilter(){return this.node('filter');}
  createBuffer(ch,n){const data=Array.from({length:ch},()=>new Float32Array(n));return {length:n,getChannelData:i=>data[i]};}
  async resume(){this.state='running';} async suspend(){this.state='suspended';} async close(){this.state='closed';}
}

test('no backend before enable; timed real-water drips; pause/rapid resume discards every previous send and source',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});globalThis.AudioContext=RecordingContext;
  const {Soundscape}=await import('../../../docs/games/strata-courts/soundscape.js?lifecycle-test');
  const s=new Soundscape(), e={path:4,openness:.1,taps:[{gain:.2,pan:.3,delay:.02}],water:{distance:2,pan:-.7}};
  try {
    s.update(e);s.footstep({},0);assert.equal(s.ctx,undefined);s.enable();s.update(e);await Promise.resolve();
    const ctx=s.ctx,srcs=()=>ctx.nodes.filter(n=>(n.buffer||n.type==='triangle')&&n.started),count=()=>srcs().length;
    assert.equal(count(),3);t.mock.timers.tick(7999);assert.equal(count(),3);t.mock.timers.tick(10002);assert.equal(count(),4);
    const pan=ctx.nodes.filter(n=>n.type==='pan').at(-1);near(pan.pan.value,-.7);
    assert.ok(pan.links.some(g=>g.gain.value===.48&&g.links[0].buffer.length===4.2*ctx.sampleRate));
    s.footstep({},0);assert.equal(count(),7);
    assert.ok(ctx.nodes.some(n=>n.type==='triangle'&&n.links[0].type==='lowpass'&&n.links[0].frequency.value===190));
    assert.ok(ctx.nodes.some(n=>n.type==='highshelf'&&n.gain.value>0));assert.ok(ctx.nodes.some(n=>n.type==='bandpass'&&n.frequency.value===114));
    assert.ok(ctx.nodes.some(n=>n.type==='lowpass'&&n.frequency.value===2200));
    assert.equal(ctx.nodes.filter(n=>n.type==='delay').length,6);assert.deepEqual(ctx.nodes.filter(n=>n.type==='ir').map(n=>n.buffer.length),impulseLengths.map(t=>t*ctx.sampleRate));
    const old=srcs();s.pause();const stopper=ctx.nodes.at(-1),late=stopper.onended;near(stopper.stopTime,.016);
    s.enable();await Promise.resolve();late();assert.equal(ctx.state,'running');assert.ok(old.every(n=>n.cut&&n.stopTime===0));
    s.pause();ctx.nodes.at(-1).onended();assert.equal(ctx.state,'suspended');const end=count();t.mock.timers.tick(60000);s.footstep({},1);assert.equal(count(),end);
    s.enable();await Promise.resolve();assert.equal(count(),end+3);t.mock.timers.tick(60000);assert.equal(count(),end+3,'no stale water or pending drop');
  } finally {s.close();delete globalThis.AudioContext;}
});
