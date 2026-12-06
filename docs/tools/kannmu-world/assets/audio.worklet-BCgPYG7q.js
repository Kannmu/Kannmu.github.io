// A single, zero-sample AudioWorklet. Filters keep their state across render quanta.
const SR=sampleRate, TAU=2*Math.PI, LIMIT=.89125090;
const clamp=(v,lo=0,hi=1)=>Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):lo;
class Pink {
 constructor(seed){this.seed=seed;this.b=new Float64Array(7);}
 uniform(){let x=this.seed;x^=x<<13;x^=x>>>17;x^=x<<5;this.seed=x;return (x>>>0)/4294967296;}
 next(){const w=this.uniform()*2-1,b=this.b;
  b[0]=.99886*b[0]+w*.0555179;b[1]=.99332*b[1]+w*.0750759;b[2]=.969*b[2]+w*.153852;
  b[3]=.8665*b[3]+w*.3104856;b[4]=.55*b[4]+w*.5329522;b[5]=-.7616*b[5]-w*.016898;
  const pink=(b[0]+b[1]+b[2]+b[3]+b[4]+b[5]+b[6]+w*.5362)*.16;b[6]=w*.115926;return pink;}
}
// Butterworth high-pass followed by low-pass; TDF-II needs two delay states per section.
class Section {
 constructor(){this.z1=0;this.z2=0;this.a1=0;this.a2=0;this.b0=1;this.b1=0;this.b2=0;}
 tune(hz,hp){const k=Math.tan(Math.PI*Math.min(hz,SR*.44)/SR),d=1/(1+Math.SQRT2*k+k*k);
 this.b0=hp?d:k*k*d;this.b1=(hp?-2:2)*this.b0;this.b2=this.b0;this.a1=2*(k*k-1)*d;this.a2=(1-Math.SQRT2*k+k*k)*d;}
 run(x){const y=this.b0*x+this.z1;this.z1=this.b1*x-this.a1*y+this.z2;this.z2=this.b2*x-this.a2*y;return y;}
}
class Band {
 constructor(lo,hi){this.hp=new Section();this.lp=new Section();this.hp.tune(lo,true);this.lp.tune(hi,false);}
 run(x){return this.lp.run(this.hp.run(x));}
}
class WaterVoice {
 constructor(i){this.pink=new Pink(0x75653+98731*i);this.surf=new Band(45,220);this.froth=new Band(350,2900);this.rain=new Pink(0x45f78+35793*i);this.curtain=new Band(500,5100);this.low=0;this.high=0;this.wet=0;this.drops=Array.from({length:6},()=>({age:0,n:0,amp:0,phase:0,w:0}));}
}
class KannmuAudioProcessor extends AudioWorkletProcessor {
 constructor(){super();/** @type {import("./acoustic.ts").WorkletFrame|null} */ this.frame=null;this.clock=0;this.voices=Array.from({length:4},(_,i)=>new WaterVoice(i));this.dc=new Float64Array(17);
 this.wind=new Pink(985411);this.body=new Band(70,320);this.air=new Band(300,900);this.windGain=0;this.gustGain=0;this.bolts=Array.from({length:8},()=>({id:-1,pulses:[]}));
 this.port.onmessage=e=>{if(e.data.type==='frame'){this.frame=e.data.frame;this.schedule(this.frame);}else if(e.data.type==='reset'){this.frame=null;for(const b of this.bolts)b.pulses.length=0;}};}
 schedule(f){for(const event of f.lightning||[]){const bus=this.bolts[Math.abs(event.id|0)%8];if(bus.id===event.id)continue;bus.id=event.id;
 const points=event.segments?.length?event.segments:[event.origin];bus.pulses=points.slice(0,64).map((p,i)=>{const d=Math.hypot(p[0]-f.listener[0],p[1]-f.listener[1],p[2]-f.listener[2]);
 const dur=clamp(.25+d*.00064,.25,1.8),absorb=.00013+(1-clamp(f.humidity))*.00019;
 return {start:this.clock+Math.round((d/343-clamp(event.age,0,60))*SR),n:Math.round(dur*SR),pink:new Pink((event.id*48979+i*16127+111)|1),roll:new Band(29,143),crack:new Band(110,110+2200*Math.exp(-d/410)),gain:clamp(event.energy)*2.1*Math.exp(-d*absorb)/(1+d/600)/Math.sqrt(points.length),bright:Math.exp(-d/860)};});}}
 process(_inputs,outputs){const out=outputs[0];if(!out?.length)return true;const n=out[0].length;for(const b of out)b.fill(0);
 const f=this.frame;if(!f){this.clock+=n;return true;}const t=this.clock/SR,slow=1-Math.exp(-1/(.075*SR)),rain=clamp(f.rain),energy=clamp(f.waves),shore=clamp(f.shore??.55),shelter=clamp(f.shelter);
 for(let k=0;k<4;k++){const v=this.voices[k],probe=f.probes?.[k],foam=clamp(probe?.foam),depth=clamp(probe?.depth,0,100),h=clamp(probe?.height,-4,4);
 const group=clamp(.45+.37*Math.sin(TAU*t/[7.3,9.7,6.1,10.9][k]+k*1.93)+.15*Math.sin(TAU*t/(10.83-k*.93)+k)+.075*h);
 const low=(.035+.54*energy)*(.34+.99*group)*(1-.91*shelter),wash=(.018+.28*energy)*(.22+shore*.78+foam)*(.18+1.9*group**2)*(1-.95*shelter)*(1+.17/(1+depth));
 v.froth.lp.tune(1900+1600*clamp(foam+.5*group),false);const wet=.33*rain**.79;
 for(let j=0;j<n;j++){const x=v.pink.next();v.low+=(low-v.low)*slow;v.high+=(wash-v.high)*slow;v.wet+=(wet-v.wet)*slow;
 out[k][j]=v.surf.run(x)*v.low+v.froth.run(x)*v.high;let y=v.curtain.run(v.rain.next())*v.wet;
 if(v.rain.uniform()<rain*13/SR){const d=v.drops.find(d=>d.age>=d.n);if(d){d.age=0;d.phase=0;d.n=Math.floor(SR*(.011+.018*v.rain.uniform()));const radius=.00083+.0024*v.rain.uniform();d.w=TAU*(Math.sqrt(3*1.4*101325/1000)/(TAU*radius))/SR;d.amp=.016+.045*v.rain.uniform();}}
 for(const d of v.drops)if(d.age<d.n){const u=d.age/d.n;const attack=Math.min(1,d.age/(SR*.001));y+=d.amp*Math.sin(d.phase)*attack*attack*(3-2*attack)*Math.exp(-4.7*u)*(1-u)**2;d.phase+=d.w*(1+.35*u);d.age++;}out[4+k][j]=y;}
 }
 const wind=f.wind||{},speed=clamp(wind.speed,0,35),oc=clamp(wind.occlusion),gust=clamp(.48+.25*Math.sin(t*.63)+.14*Math.sin(t*1.13)+.18*clamp(wind.gust));
 this.body.lp.tune(230+90*gust,false);this.air.lp.tune(410+(1-oc)*(250+240*gust),false);
 for(let j=0;j<n;j++){this.windGain+=(speed/25*(.19+.23*gust)*(1-.66*oc)-this.windGain)*slow;this.gustGain+=(this.windGain*(.18+.5*gust)*(1-.75*oc)-this.gustGain)*slow;
 const x=this.wind.next();out[8][j]=this.body.run(x)*this.windGain+this.air.run(x)*this.gustGain;}
 for(let k=0;k<8;k++){const bus=this.bolts[k];for(const p of bus.pulses){const from=Math.max(0,p.start-this.clock),end=Math.min(n,p.start+p.n-this.clock);for(let j=from;j<end;j++){const a=(this.clock+j-p.start)/p.n;const x=p.pink.next();const env=Math.min(1,a*70)*(1-a)**2*Math.exp(-1.8*a);out[9+k][j]+=p.gain*env*(p.roll.run(x)*1.6+p.crack.run(x)*p.bright*Math.exp(-a*12));}}}
 for(let k=0;k<out.length;k++){let dc=this.dc[k];for(let j=0;j<n;j++){const x=Number.isFinite(out[k][j])?out[k][j]:0;dc+=.00055*(x-dc);out[k][j]=LIMIT*Math.tanh((x-dc)/LIMIT);}this.dc[k]=dc;}
 this.clock+=n;return true;}
}
registerProcessor('kannmu-audio',KannmuAudioProcessor);
