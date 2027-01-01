import { splitText } from '../tts/tts.mjs';
import { toolStorage } from '../../tools/shared/runtime.js';
import { paint, poseAt, cpu, gpu } from './draw.mjs';
import { asset, unpack } from './assets.mjs';
import { resample } from './speech.mjs';

const url=name=>new URL(name,import.meta.url);
const prefs=toolStorage('kuro');
const settings={muted:prefs.get('muted',false),subtitles:prefs.get('subtitles',true),rate:prefs.get('rate',1)};
const listeners=new EventTarget();
function on(name,fn) {
  const handler=e=>fn(...e.detail);
  listeners.addEventListener(name,handler);
  return ()=>listeners.removeEventListener(name,handler);
}
const emit=(type,...detail)=>listeners.dispatchEvent(new CustomEvent(type,{detail}));
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const constrained=()=>navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType);
let consent;
// Don't prompt on load or open a browser dialog. The host supplies an inline choice.
async function allowDownload(authorize,signal) {
  if(!constrained() || consent) return true;
  if(!authorize || !await authorize(signal) || signal.aborted) return false;
  return consent=true;
}
let portrait, manifest, gpuTried=false, worker, seq=0, progress=0, ready, staticOnly=false;
const awaiting=new Map();
// A production build appends the matching index to this module. Dev keeps the
// same JSON endpoint so that Vite can serve unmodified source while editing.
const metadata=()=>manifest??=import('../fetch-json.mjs').then(({fetchJson})=>
  fetchJson(url('manifest.json'))).catch(e=>{manifest=null;throw e;});
function resetWorker() {
  worker?.terminate();worker=null;ready=null;progress=0;
  for(const request of awaiting.values()) request.reject(Error('Worker unavailable'));
  awaiting.clear();
}
async function request(data) {
  const catalog=await metadata();
  const first=!worker;
  if(first) {
    const instance=worker=new Worker(url('worker.mjs'),{type:'module'});
    const total=['wasm','mouth','moves','config'].reduce((s,k)=>s+(catalog[k]?.bytes||0),0);
    instance.onmessage=({data:{id,out,error,bytes,name}})=>{
      if(bytes) {if(name!=='dict') emit('progress',progress+=bytes,total);return;}
      const p=awaiting.get(id);
      if(error) p?.reject(Error(error)); else p?.resolve(out);
    };
    instance.onerror=instance.onmessageerror=resetWorker;
  }
  const id=++seq;
  const timer=setTimeout(resetWorker,75000);
  try {
    return await new Promise((resolve,reject)=>{
      awaiting.set(id,{resolve,reject});
      worker.postMessage({...data,id,manifest:first?catalog:undefined},data.samples?[data.samples.buffer]:[]);
    });
  } finally {clearTimeout(timer);awaiting.delete(id);}
}
const image=async path=>{const img=new Image();img.src=url(path);await img.decode();return img;};
let host, renderer, surface, poster, atlas, raf, current, last, slow=0;
const canvas=()=>Object.assign(document.createElement('canvas'),{width:640,height:640});
const mounts=new Set();
function fallback() {
  staticOnly=true;renderer?.dispose();renderer=null;cancelAnimationFrame(raf);
  for(const el of mounts) el.replaceChildren(Object.assign(new Image(),{src:url('poster.webp'),alt:'Kuro'}));
  emit('renderer','poster');
}
function useCPU() {
  renderer?.dispose();
  const el=canvas();renderer=cpu(el,poster,atlas);surface=el;emit('renderer',renderer.kind);
}
function tick(now) {
  if(!renderer || document.hidden || !host?.isConnected) return;
  // Retain the renderer between phrases, but never render a hidden reader or an idle page.
  if(!current && (state==='idle'||state==='error')) return;
  const seconds=current?(current.silent?now/1000:context.currentTime)-current.start:0;
  const pose=poseAt(current?.frames,seconds,now/1000,reduce.matches);
  try {
    if(!host.closest('[hidden]')) {
      if(surface.parentNode!==host) host.replaceChildren(surface);
      renderer.draw(pose);
      for(const el of mounts) if(el!==host && el.isConnected && !el.closest('[hidden]')) {
        if(!el.querySelector('canvas')) el.replaceChildren(canvas());
        const ctx=el.firstChild.getContext('2d');ctx.clearRect(0,0,640,640);paint(ctx,poster,atlas,pose);
      }
      if(current && last && now-last>66) slow++; else slow=Math.max(0,slow-1);
      if(slow>=6) {fallback();return;}
    }
  } catch {fallback();return;}
  last=now;raf=requestAnimationFrame(tick);
}
function wake() {cancelAnimationFrame(raf);last=0;slow=0;if(renderer&&!document.hidden) raf=requestAnimationFrame(tick);}
document.addEventListener('visibilitychange',wake);
async function pictures() {
  const {atlas:entry}=await metadata();
  const src=URL.createObjectURL(new Blob([await asset(entry,'atlas')],{type:'image/webp'}));
  try { [poster,atlas]=await Promise.all([image('poster.webp'),image(src)]); }
  finally { URL.revokeObjectURL(src); }
}
const images=()=>portrait??=pictures().catch(e=>{portrait=null;throw e;});
const init=()=>Promise.all([images(),request({op:'load'})]);
async function prepare(quick=false) {
  if(staticOnly) return;
  try {
    await (quick?images():(ready??=init()));
    if(!host) return;
    if(!renderer) {useCPU();wake();}
    // A brief greeting should not acquire a GPU device on every navigation.
    if(quick || gpuTried) return;
    gpuTried=true;
    const el=canvas(), base=renderer;
    gpu(el,poster,atlas,()=>{if(renderer && !staticOnly) {useCPU();wake();}}).then(next=>{
      if(!next) return;
      if(renderer!==base) return next.dispose();
      renderer=next;surface=el;emit('renderer',next.kind);wake();
    }).catch(()=>{});
  } catch {fallback();}
}
function mount(el,{clear=true}={}) {
  mounts.add(el);
  el.style.background=clear?'transparent':'white';
  if(!host?.isConnected) {host=el;renderer?.dispose();renderer=null;gpuTried=false;}
  if(!el.childElementCount) el.append(Object.assign(new Image(),{src:url('poster.webp'),alt:'Kuro'}));
  if(portrait) return prepare(true);
  return Promise.resolve();
}
function phrases(text,lang) {
  if(typeof text!=='string') return [text];
  if(lang==='zh') return [...splitText(text)].filter(s=>/\p{Script=Han}|\bKuro\b/u.test(s));
  return text.split(/(?<=[.!?。！？])\s*|\n/u).map(t=>t.trim()).filter(Boolean);
}
async function synthesize(part,lang,rate,signal) {
  if(typeof part!=='string') return {pcm:part.getChannelData(0),hz:part.sampleRate};
  if(lang!=='zh') return request({op:'voice',text:part,lang,rate});
  const pcm=await window.kannmuTTS.synthesize(part,{rate,signal});
  return {pcm,hz:24000};
}
async function plan(part,lang,rate,signal,film=false) {
  signal.throwIfAborted();
  const [{pcm,hz}]=await Promise.all([synthesize(part,lang,rate,signal),film?(ready??=init()):prepare()]);
  if(!pcm?.length) return null;
  signal.throwIfAborted();
  let frames;
  if(!staticOnly || film) {
    try {frames=await request({op:'plan',samples:resample(pcm,hz,16000)});}
    catch(e) {if(film) throw e;fallback();}
  }
  return {pcm,hz,frames};
}
// Baked public greetings do not start the inference worker. A new heading or
// a card only needs local TTS; use its short-time energy for a lightweight cue.
async function preview(text,lang,key,signal) {
  const load=prepare(true);
  if(key) {
    const entry=(await metadata().catch(()=>({})))[`${key}-${lang}`];
    if(entry?.purpose===text) {
      const bytes=await unpack(entry,key).catch(()=>null);
      if(bytes) {
        const count=new DataView(bytes.buffer).getUint32(0,true);
        const frames=new Float32Array(bytes.buffer,4,count);
        const pcm=Float32Array.from(new Int16Array(bytes.buffer,4+count*4),n=>n/32767);
        await load;
        return {pcm,hz:16000,frames};
      }
    }
  }
  const {pcm,hz}=await synthesize(text,lang,1,signal);
  const frames=new Float32Array(3*Math.ceil(pcm.length*25/hz));
  for(let i=0;i<frames.length/3;i++) {
    const first=Math.floor(i*hz/25), end=Math.min(pcm.length,Math.floor((i+1)*hz/25));
    let power=0;
    for(let j=first;j<end;j++) power+=pcm[j]**2;
    frames[i*3]=Math.min(.85,5*Math.sqrt(power/(end-first)));
    frames[i*3+1]=1/3;
  }
  await load;
  return {pcm,hz,frames};
}
let context,gain,active,tail=Promise.resolve(),generation=0,state='idle';
function setState(next) {
  state=next;
  if(next==='idle' || next==='error') {
    cancelAnimationFrame(raf);
    for(const el of mounts) if(el.querySelector('canvas')) el.replaceChildren(Object.assign(new Image(),{src:url('poster.webp'),alt:'Kuro'}));
  }
  emit('state',state);
}
function stop() {
  generation++;active?.abort();active=null;current=null;
  if(context?.state==='suspended') context.resume().catch(()=>{});
  setState('idle');
}
function configure(patch) {
  for(const key of Object.keys(settings)) if(key in patch) {
    const value=patch[key];
    if(key==='rate'? ![.8,1,1.25,1.5].includes(value):typeof value!=='boolean') continue;
    prefs.set(key,value);settings[key]=value;
  }
  if(gain) gain.gain.value=settings.muted?0:1;
  emit('settings',{...settings});
}
async function unlock(automatic=false) {
  if(!context || context.state==='closed') {
    try {if(navigator.audioSession) navigator.audioSession.type='playback';} catch { /* iOS policy */ }
    context=new (window.AudioContext||window.webkitAudioContext)();
    gain=context.createGain();gain.connect(context.destination);gain.gain.value=settings.muted?0:1;
  }
  if(context.state==='running') return true;
  await Promise.race([context.resume(),new Promise(r=>setTimeout(r,automatic?120:1500))]);
  return context.state==='running';
}
function output({pcm,hz,frames},signal,silent=false) {
  // Autoplay policy: do not queue audio to burst out on a later gesture.
  if(silent) {
    current={frames,start:performance.now()/1000,silent:true};wake();
    return new Promise(resolve=>{
      const timer=setTimeout(resolve,pcm.length*1000/hz);
      signal.addEventListener('abort',()=>{clearTimeout(timer);resolve();},{once:true});
    });
  }
  const node=context.createBufferSource();
  node.buffer=context.createBuffer(1,pcm.length,hz);node.buffer.copyToChannel(pcm,0);node.connect(gain);
  const started=context.currentTime;
  current={frames,start:started};wake();
  const end=new Promise(resolve=>{
    const stopNow=()=>{node.stop();resolve();};
    signal.addEventListener('abort',stopNow,{once:true});
    node.onended=()=>{signal.removeEventListener('abort',stopNow);node.disconnect();resolve();};
  });
  node.start(started);return end;
}
function say(text,options={}) {
  if(!options.queue) {stop();window.kannmuTTS?.stop();}
  const id=generation;
  const run=async()=>{
    if(id!==generation || options.signal?.aborted) return {status:'stopped'};
    const controller=active=new AbortController(), signal=controller.signal;
    const cancel=()=>{if(active===controller)stop();};
    options.signal?.addEventListener('abort',cancel,{once:true});
    const lang=options.lang||'zh';
    const parts=options.preview?[text]:options.parts||phrases(text,lang);
    const first=options.start||0;
    let played=false;
    try {
      if(!await allowDownload(options.automatic?null:options.authorize,signal) || signal.aborted) return {status:'stopped'};
      setState('loading');
      const silent=!await unlock(options.automatic).catch(()=>false);
      if(silent && !options.automatic) return {status:'blocked'};
      signal.throwIfAborted();
      const next=i=>i<parts.length?plan(parts[i],lang,options.rate??settings.rate,signal).catch(error=>({error})):null;
      let upcoming=options.preview?preview(text,lang,options.clip,signal):next(first);
      for(let i=first;i<parts.length;i++) {
        const piece=await upcoming;
        signal.throwIfAborted();
        if(piece?.error) throw piece.error;
        upcoming=next(i+1);
        if(!piece) continue;
        const done=output(piece,signal,silent);
        if(!played) options.started?.({status:'playing'});
        played=true;
        if(state!=='paused') setState('speaking');
        emit('subtitle',typeof parts[i]==='string'?parts[i]:'',i);
        await done;signal.throwIfAborted();current=null;
      }
      return {status:played?'completed':'no_speech'};
    } catch {
      if(signal.aborted) return {status:'stopped'};
      setState('error');emit('subtitle',typeof text==='string'?text||parts[first]||'':'',first);
      return {status:'error'};
    } finally {
      options.signal?.removeEventListener('abort',cancel);
      if(active===controller) {active=null;current=null;if(state!=='error')setState('idle');}
    }
  };
  return tail=options.queue?tail.then(run):run();
}
async function film(text,{lang='zh',rate=settings.rate,signal=new AbortController().signal,progress,authorize}={}) {
  if(!text.trim() || [...text].length>200) throw Error('Invalid film');
  if(!await allowDownload(authorize,signal)) throw new DOMException('Cancelled','AbortError');
  const parts=[];
  let length=0;
  for(const part of phrases(text,lang)) {
    const piece=await plan(part,lang,rate,signal,true);
    if(!piece) continue;
    const audio=resample(piece.pcm,piece.hz,48000);
    parts.push({start:length/48000,audio,frames:piece.frames});length+=audio.length;
  }
  if(!length) throw Error('No speech');
  const pcm=new Float32Array(length);
  for(const p of parts) pcm.set(p.audio,Math.round(p.start*48000));
  const {encodeWebM}=await import('../offline-webm.mjs');
  const el=canvas(),ctx=el.getContext('2d');
  return encodeWebM({mux:url((await metadata()).mux.url),pcm,width:640,height:640,signal,progress,draw(time){
    const part=parts.findLast(p=>p.start<=time);
    ctx.fillStyle='#edece7';ctx.fillRect(0,0,640,640);
    paint(ctx,poster,atlas,poseAt(part.frames,time-part.start,time));
    ctx.fillStyle='#111931';ctx.fillRect(0,606,640,34);
    ctx.fillStyle='white';ctx.font='16px sans-serif';ctx.textAlign='center';
    ctx.fillText('Made with AI   /   Talking avatar by Steve Darlow, Pocket Avatar',320,629);
    return el;
  }});
}
function show(visible) {
  return Promise.all([...mounts].map(async el=>{
    el.hidden=false;
    if(!reduce.matches) await el.animate({opacity:visible?[0,1]:[1,0]},180).finished.catch(()=>{});
    el.hidden=!visible;
  }));
}
function destroy() {
  stop();renderer?.dispose();renderer=null;cancelAnimationFrame(raf);resetWorker();
  for(const el of mounts) el.replaceChildren();mounts.clear();host=surface=poster=atlas=portrait=null;
  context?.close().catch(()=>{});context=null;staticOnly=false;
}
window.addEventListener('pagehide',stop);
export const kuro=window.kannmuKuro=Object.freeze({mount,say,play:say,stop,idle:stop,on,configure,film,destroy,
  appear:()=>show(true),disappear:()=>show(false),preload:async()=>{if(!constrained())await prepare();},
  get silent(){return !!current?.silent;},get settings(){return {...settings};},get state(){return state;},get renderer(){return renderer?.kind||'poster';},
  async pause(){if(state==='speaking'){await context.suspend();if(active)setState('paused');}},
  async resume(){if(state==='paused' && await unlock() && active)setState('speaking');},
});
