// Pocket Avatar v1.7.1, Steve Darlow, Apache-2.0. Fixed-portrait changes: CHANGES.md.
// Chrome 121 lacks DataView.setFloat16. Round finite, normalized weights here too.
const bits=new Float32Array(1), word=new Uint32Array(bits.buffer);
function half(x) {
  bits[0]=x;
  const b=word[0], sign=(b>>>16)&32768, exp=((b>>>23)&255)-112;
  if(exp<1) return sign | Math.round(Math.abs(x)*16777216);
  return sign | ((exp<<10)+(((b&8388607)+4096)>>>13));
}
function expand(bytes,{size,runs}) {
  const view=new DataView(bytes.buffer);
  let offset=size;
  for(const [start,end] of runs) for(let i=start;i<end;) {
    const scale=view.getFloat32(offset,true);
    offset+=4;
    for(let j=0;j<128 && i<end;j++,i+=2) view.setUint16(i,half(scale*view.getInt8(offset++)),true);
  }
  if(offset!==bytes.length) throw Error('Motion length');
  return bytes.slice(0,size);
}
export async function createFace(ort,Engine,mouth,config,weights) {
  const cfg=JSON.parse(new TextDecoder().decode(config));
  const engine=await Engine.create(ort,async name=>{
    if(name==='meta.json') return new TextEncoder().encode(JSON.stringify(cfg.meta)).buffer;
    const [start,len]=cfg.parts[name.replace('.onnx','')];
    return mouth.slice(start,start+len).buffer;
  },{session:{executionProviders:['wasm']}});
  delete ort.env.wasm.wasmBinary;
  const moves=weights && await ort.InferenceSession.create(expand(weights,cfg.quant),{executionProviders:['wasm']});
  return {ort,engine,moves,cfg};
}
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
const lipKeys=[6,12,14,17,19,20];
// Input mono at 16 kHz. Use overlapping 80-frame windows and a quiet lead-in
// to establish the reference expression, never the amplitude of an arbitrary vowel.
export async function project({ort,engine,moves,cfg},samples) {
  const count=Math.ceil(samples.length/640), frames=new Float32Array(count*3);
  const tensor=(v,shape)=>new ort.Tensor('float32',v,shape);
  const cond=Float32Array.from({length:80*79},(_,i)=>cfg.cond[i%79]);
  let rest;
  for(let start=-25;start<count;start+=70) {
    const sound=new Float32Array(110*640+400), from=(start-25)*640;
    sound.set(samples.subarray(Math.max(0,from),from+sound.length),Math.max(0,-from));
    const heard=new Float32Array(110*107), lips=[];
    engine.reset({}); engine.push(sound); engine.push(new Float32Array(640*6));
    for(const {index,data} of await engine.step()) {
      if(index<0 || index>=110) continue;
      heard.set(data.subarray(0,106),107*index);
      const dot=(weights,stride=1)=>{
        let v=weights[103*stride];
        for(let j=0;j<103;j++) v+=data[j<100?j:j+3]*weights[j*stride];
        return v;
      };
      lips[index-25]=[dot(cfg.lips,5),dot(cfg.ring),dot(cfg.teeth)];
    }
    for(let i=0;i<110;i++) {
      let sum=0;
      for(let j=i*640;j<(i+1)*640;j++) sum+=sound[j]**2;
      heard[i*107+106]=Math.log(Math.sqrt(sum/640)+.0001);
    }
    const result=moves && (await moves.run({heard:tensor(heard,[1,110,107]),cond:tensor(cond,[1,80,79]),
      kp:tensor(Float32Array.from(cfg.kp),[1,265])})).motion.data;
    for(let i=0;i<80 && i+start<count;i++) {
      const gap=lips[i][0];
      let motion=0;
      if(result) for(let k=0;k<18;k++) motion+=cfg.see[k]*result[i*265+202+3*lipKeys[Math.floor(k/3)]+k%3];
      rest??=motion;
      if(i+start<0) continue;
      const blend=k=>.5*lips[i][k]+.25*(lips[i-1]?.[k]??lips[i][k])+.25*(lips[i+1]?.[k]??lips[i][k]);
      const f=smooth((blend(2)-.35)/.3), shut=smooth((.014-gap)/.01)*(1-f);
      const voice=smooth((heard[(i+25)*107+106]+6)/2.5);
      const opening=clamp(((result?1.05*gap+.4*(motion-rest):1.75*gap)*(1-shut)*(1-f)+.032*f)/.16);
      // Silence uses REST, voiced closures press the lips; a bite selects F/V.
      const rounding=(1-voice)/3+voice*(1-f)*(1-shut)*clamp((blend(1)-.17)/.32);
      const pose=[opening*voice,rounding,voice*clamp(7*(motion-rest))];
      const w=start===-25?1:clamp(i/10);
      for(let k=0;k<3;k++) {
        const p=(start+i)*3+k;
        frames[p]+=w*(pose[k]-frames[p]);
      }
    }
  }
  // Ease the tilt over a syllable and keep the shoulders almost still.
  let tilt=0;
  for(let i=2;i<frames.length;i+=3) {
    tilt+=.12*(frames[i]*(cfg.tilt??0)*.24-tilt);
    frames[i]=tilt*Math.min(1,(frames.length-i)/21);
  }
  return frames;
}
export function resample(pcm,hz,target) {
  if(hz===target) return pcm.slice();
  const ratio=hz/target, out=new Float32Array(Math.ceil(pcm.length/ratio));
  for(let i=0;i<out.length;i++) {
    const f=i*ratio, j=Math.floor(f);
    out[i]=pcm[j]+((pcm[j+1]??pcm[j])-pcm[j])*(f-j);
  }
  return out;
}
// Selecting by language as well as by name silently loses the female variant.
export function synthVoice(e,lang,text,rate) {
  const japanese=lang==='ja';
  const result=e.set_voice(japanese?'ja+f3':'en-us+f3','',0,0,0);
  if(result!==0) throw Error('Voice unavailable');
  // The engine persists across utterances. Reset both controls on every switch.
  e.set_pitch(japanese?61:50);
  e.set_range(japanese?56:50);
  if(japanese) text=text.replace(/\bKuro\b/g,'クロ');
  e.set_rate(Math.round(155*rate));
  const chunks=[];
  e.synthesize(text,chunk=>{chunks.push(chunk);return false;});
  const pcm=new Float32Array(chunks.reduce((a,c)=>a+c.length,0));
  let n=0;
  for(const chunk of chunks) for(const v of chunk) pcm[n++]=v/32768;
  return {pcm,hz:e.get_samplerate()};
}
