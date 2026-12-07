async function lr(t){if(!navigator.clipboard)throw new Error("Clipboard is unavailable");await navigator.clipboard.writeText(String(t))}function Ba(t,e=document.querySelectorAll("[data-tool-language]")){for(const a of e){const r=new URL(a.href);if(r.origin!==t.origin||r.pathname===t.pathname)continue;const i=r.searchParams.get("lang");r.search=t.search,r.searchParams.delete("lang"),i&&i===a.hreflang&&r.searchParams.set("lang",i),r.hash=t.hash,a.href=r.href}}const _e=4,Oa=8,cr=64,ur=_e+_e+1+Oa,It=ur,ae=(t,e=0)=>{const a=Number(t);return Number.isFinite(a)?a:e};function Me(t,e=[0,0,0]){return!Array.isArray(t)||t.length<3?e:[ae(t[0]),ae(t[1]),ae(t[2])]}function De(t){return Math.min(1,Math.max(0,ae(t)))}function dr(t,e,a){if(typeof a!="function")return 0;const r=e[0]-t[0],i=e[2]-t[2],s=Math.hypot(r,i);if(!Number.isFinite(s)||s<1)return 0;const n=Math.min(16,Math.max(2,Math.ceil(s/5)));let l=0;const o=ae(a(t[0],t[2]),t[1]-1.5),h=ae(a(e[0],e[2]),e[1]-1.5);for(let c=1;c<n;c+=1){const d=c/n,v=t[0]+r*d,f=t[2]+i*d,m=t[1]+(e[1]-t[1])*d,p=ae(a(v,f),0),x=o+(h-o)*d;p>Math.max(m,x)-.25&&(l+=1)}return Math.min(1,l/Math.max(1,n-1))}function fr(t,e){const a=e*Math.PI*.5;return{position:t?Me(t.position):[Math.sin(a)*8,0,-Math.cos(a)*8],height:ae(t?.height),depth:Math.max(0,ae(t?.depth)),foam:De(t?.foam)}}function hr(t,e=[],a){const r=t?.weather,i=t?.camera,s=Me(i?.position??t?.position),n=r?.wind??t?.wind,l=n&&typeof n=="object"&&"vector"in n?n:void 0,o=Me(l?l.vector:n),h=Math.max(0,ae(l?.speed,Math.hypot(o[0],o[1],o[2]))),c=[s[0]-o[0]*8,s[1]+2,s[2]-o[2]*8],d=t?.terrainHeight??t?.groundHeight,v=dr(s,c,d),f=r?.lightning??t?.lightning,m=Array.isArray(f)?f.slice(-Oa).map(p=>({id:ae(p.id),origin:Me(p.origin),end:p.end?Me(p.end):void 0,segments:(Array.isArray(p.segments)?p.segments:[p.origin]).slice(0,cr).map(x=>Me(x)),age:Math.max(0,ae(p.age)),duration:Math.max(0,ae(p.duration)),energy:De(p.energy)})):[];return{shore:De((t.terrainWeights?.[1]??0)+(t.terrainWeights?.[4]??0)),shelter:De((t.terrainWeights?.[2]??0)+(t.terrainWeights?.[3]??0)),elapsed:Math.max(0,ae(t?.elapsed)),listener:s,rain:De(r?.rain??t?.rain),humidity:De(r?.humidity??t?.humidity??.5),temperature:ae(r?.temperature??t?.temperature,15),pressure:Math.max(800,Math.min(1200,ae(r?.pressure??t?.pressure,1013))),wind:{x:o[0],y:o[1],z:o[2],speed:h,gust:De(l?.gust),occlusion:v},waves:De(r?.waves?.energy??t?.waveEnergy),probes:Array.from({length:_e},(p,x)=>fr(e?.[x],x)),lightning:m}}const pr=new URL(""+new URL("audio.worklet-BSy0NKZm.js",import.meta.url).href,import.meta.url),tt=2*_e+1,mr=.8,ta=(t,e=0)=>Number.isFinite(t)?t:e,Le=t=>Math.min(1,Math.max(0,ta(t)));function at(t,e,a){if(!t)return;const r=t.context.currentTime,i=t.gain;if(typeof i.cancelAndHoldAtTime=="function")i.cancelAndHoldAtTime(r);else{const s=ta(i.value);i.cancelScheduledValues(r),i.setValueAtTime(s,r)}i.linearRampToValueAtTime(Le(e),r+a)}function vr(t,e,a){const r=t.camera?.position??t.position??[0,0,0],i=e.length?e:Array.from({length:_e},(l,o)=>{const h=o*Math.PI/2;return{position:[r[0]+6*Math.sin(h),0,r[2]+6*Math.cos(h)],height:0,depth:0,foam:0}}),s=hr(t,i),n=t.lightning??t.weather?.lightning??[];return{...s,spatial:a,forward:Me(t.forward,[0,0,-1]),pool:Le(t.terrainWeights?.[2]??0),reef:Le(t.terrainWeights?.[4]??0),lightning:s.lightning.map(l=>{const o=n.find(x=>x.id===l.id);if(!o)return l;const h=[],c=l.segments.length?l.segments:[l.origin],d=[0];for(let x=1;x<c.length;x++){const w=c[x-1],b=c[x];d.push(d[x-1]+Math.hypot(b[0]-w[0],b[1]-w[1],b[2]-w[2]))}const v=d.at(-1)??0,f=Math.min(c.length,9);let m=1;for(let x=0;x<f;x++){const w=v*x/Math.max(1,f-1);for(;m<c.length-1&&d[m]<w;)m++;const b=c[m-1],z=c[m]??b,A=(w-d[m-1])/(d[m]-d[m-1]||1);h.push({position:[b[0]+(z[0]-b[0])*A,b[1]+(z[1]-b[1])*A,b[2]+(z[2]-b[2])*A],weight:1})}for(const x of o.branches?.slice(0,5)??[]){const w=x.points.at(-1);w&&h.push({position:Me(w),weight:Le(x.strength)*.58})}const p=o.strokes?.slice(0,3).map(x=>({delay:Le(x.delay),strength:Le(x.strength)}));return{...l,emitters:h,strokes:p}})}}class yr{context;node;limiter;master;entry;split;mix;dry;wet;underwaterFilter;sources=[];thunderPans=[];latestFrame;latestProbes=[];lastPostedAt=-1/0;lastBolt=-1/0;underwaterMix=0;enabled=!0;spatial=!0;volume=.65;entered=!1;disposed=!1;unlocking;workletUrl;ownsContext;constructor(e={}){this.context=e.context,this.ownsContext=!e.context,this.workletUrl=e.workletUrl??pr}get isUnlocked(){return!!(this.entered&&this.context?.state==="running"&&!this.disposed)}get audioContext(){return this.context}unlock(){if(this.disposed)return Promise.resolve(!1);if(this.isUnlocked)return Promise.resolve(!0);if(this.unlocking)return this.context?.state==="suspended"&&this.context.resume().catch(()=>{}),this.unlocking;try{const e=this.context??=new AudioContext;if(e.state==="closed")return Promise.resolve(!1);const a=e.state==="running"?Promise.resolve():e.resume(),r=this.node?Promise.resolve():e.audioWorklet.addModule(this.workletUrl.toString());return this.unlocking=Promise.all([a,r]).then(()=>this.disposed||e.state!=="running"?!1:(this.node||this.createGraph(e),this.entered||(at(this.entry,1,mr),this.entered=!0),this.latestFrame&&this.update(this.latestFrame,this.latestProbes),!0)).catch(()=>!1).finally(()=>{this.unlocking=void 0}),this.unlocking}catch{return Promise.resolve(!1)}}update(e,a=[]){if(this.disposed||(this.latestFrame=e,this.latestProbes=a??[],!this.node||this.context?.state!=="running"))return;const r=this.context.currentTime,i=(e.lightning??e.weather?.lightning)?.at(-1)?.id;if(r-this.lastPostedAt<1/30&&(i===void 0||i===this.lastBolt))return;const s=vr(e,this.latestProbes,this.spatial);this.node.port.postMessage({type:"frame",frame:s}),this.lastPostedAt=r,i!==void 0&&(this.lastBolt=i),this.updatePositions(s,e.up??[0,1,0]);const n=Math.max(0,ta(e.submergedDepth??0)),l=Le(n/.09);(Math.abs(l-this.underwaterMix)>=.025||l!==this.underwaterMix&&(l===0||l===1))&&(this.underwaterMix=l,at(this.wet,l,.16),at(this.dry,1-l,.16))}setEnabled(e){this.enabled=!!e,at(this.master,this.enabled?this.volume:0,.09)}setSpatial(e){this.spatial!==e&&(this.spatial=e,this.sources.forEach(({gain:a,panner:r},i)=>{e?(this.split.disconnect(a,i),this.split.connect(r,i)):(this.split.disconnect(r,i),this.split.connect(a,i))}),this.lastPostedAt=-1/0)}setVolume(e){this.volume=Le(e),this.enabled&&at(this.master,this.volume,.06)}dispose(){if(!this.disposed){this.disposed=!0,this.node?.port.postMessage({type:"reset"});for(const e of[this.node,this.limiter,this.split,this.mix,this.entry,this.master,this.dry,this.wet,this.underwaterFilter,...this.thunderPans])e?.disconnect();for(const{panner:e,gain:a}of this.sources)e.disconnect(),a.disconnect();this.sources.length=0,this.thunderPans.length=0,this.node=void 0,this.latestFrame=void 0,this.ownsContext&&this.context&&this.context.state!=="closed"&&this.context.close().catch(()=>{})}}createGraph(e){const a=this.mix=e.createGain();a.channelCount=2,a.channelCountMode="explicit";const r=this.master=e.createGain();r.gain.value=this.enabled?this.volume:0;const i=this.entry=e.createGain();i.gain.value=0;const s=this.dry=e.createGain(),n=this.wet=e.createGain();n.gain.value=0;const l=this.underwaterFilter=e.createBiquadFilter();l.type="lowpass",l.frequency.value=280,l.Q.value=-3.01;const o=new AudioWorkletNode(e,"kannmu-audio",{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[It]}),h=this.limiter=new AudioWorkletNode(e,"kannmu-limiter",{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:"explicit"}),c=this.split=e.createChannelSplitter(It);o.connect(c);for(let d=0;d<tt;d++){const v=e.createPanner();v.panningModel="HRTF",v.distanceModel="inverse",v.refDistance=4,v.maxDistance=180,v.rolloffFactor=d===tt-1?0:.55;const f=e.createGain();f.gain.value=d<_e?.79:.7,c.connect(this.spatial?v:f,d),v.connect(f).connect(a),this.sources.push({gain:f,panner:v})}for(let d=tt;d<It;d++){const v=e.createStereoPanner();v.pan.value=(d-tt)%2?1:-1,c.connect(v,d),v.connect(a),this.thunderPans.push(v)}a.connect(s).connect(r),a.connect(l).connect(n).connect(r),r.connect(i).connect(h).connect(e.destination),this.node=o}updatePositions(e,a){const r=e.listener,i=e.forward,s=this.context.listener;s.positionX?(s.positionX.value=r[0],s.positionY.value=r[1],s.positionZ.value=r[2],s.forwardX.value=i[0],s.forwardY.value=i[1],s.forwardZ.value=i[2],s.upX.value=a[0],s.upY.value=a[1],s.upZ.value=a[2]):(s.setPosition(...r),s.setOrientation(...i,...a));const n=(c,d,v,f)=>{c.positionX?(c.positionX.value=d,c.positionY.value=v,c.positionZ.value=f):c.setPosition(d,v,f)};for(let c=0;c<_e;c++){const[d,v,f]=e.probes[c].position;n(this.sources[c].panner,d,v,f),n(this.sources[_e+c].panner,d,r[1]+1.2,f)}const{x:l,z:o,speed:h}=e.wind;n(this.sources[tt-1].panner,r[0]-l/Math.max(1,h)*8,r[1]+2,r[2]-o/Math.max(1,h)*8)}}const gr={en:{copied:"Link copied.",manual:"Select and copy this link."},zh:{copied:"已复制链接。",manual:"请选择并复制此链接。"}};function xr({status:t,field:e,reveal:a=e,copied:r,manual:i,clearAfter:s=0}){const n=t.ownerDocument,l=gr[n.documentElement.lang.toLowerCase().startsWith("zh")?"zh":"en"];r??=l.copied,i??=l.manual;let o=0,h,c="";t.setAttribute("aria-atomic","true");function d({manualValue:m}={}){if(o++,clearTimeout(h),m!==void 0&&!a.hidden){e.value=m;return}a.hidden=!0,e.value="",delete t.dataset.copyState,t.textContent=""}function v(m,p){c=p===c?`${p} `:p,t.dataset.copyState=m,t.textContent=c}async function f(m){const p=++o,x=n.activeElement,w=String(m);clearTimeout(h);try{await lr(w)}catch{if(p!==o)return;e.value=w,a.hidden=!1,v("manual",i),n.activeElement===x&&(e.focus(),e.select());return}p===o&&(d(),v("copied",typeof r=="function"?r(w):r),s>0&&(h=setTimeout(d,s)))}return{copy:f,reset:d}}const wr=new Set(["w","a","s","d","arrowup","arrowdown","arrowleft","arrowright"," ","q","e","shift"]),qa='a[href], button, input, select, textarea, summary, [contenteditable]:not([contenteditable="false"]), [role="button"]',br='input, select, textarea, [contenteditable]:not([contenteditable="false"])',Sr='input:not([type="range"], [type="radio"], [type="checkbox"]), select, textarea, [contenteditable]:not([contenteditable="false"])',fa=(t,e,a)=>Math.min(a,Math.max(e,t));function Ht(t,e=qa){return t.defaultPrevented||t.isComposing||t.altKey||t.ctrlKey||t.metaKey||t.target instanceof HTMLElement&&!!t.target.closest(e)}function kr(t,e,a,r){const{signal:i,onChange:s,takeOver:n}=r,l=new Set;let o;const h=(...f)=>+f.some(m=>l.has(m)),c=()=>{t.setMovement(h("w","arrowup")-h("s","arrowdown"),h("d","arrowright")-h("a","arrowleft"),h(" ","e"),l.has("shift")),t.setDive(l.has("q"))},d=()=>{l.size&&(l.clear(),c(),s()),o&&e.hasPointerCapture(o.id)&&e.releasePointerCapture(o.id),o=void 0};window.addEventListener("keydown",f=>{const m=f.key.toLowerCase();if(m==="escape"&&!f.defaultPrevented&&!f.isComposing&&r.closeControls()){f.preventDefault();return}if(m==="h"&&!Ht(f,Sr)){f.preventDefault(),f.repeat||r.toggleControls();return}const p=f.target instanceof Node&&a.contains(f.target),x=m===" "||m.startsWith("arrow");!wr.has(m)||Ht(f,x?qa:br)||p&&x||(f.preventDefault(),!f.repeat&&(m!=="shift"&&n(),l.add(m),c()))},{signal:i}),window.addEventListener("keyup",f=>{l.delete(f.key.toLowerCase())&&(c(),s())},{signal:i}),window.addEventListener("blur",d,{signal:i}),document.addEventListener("visibilitychange",()=>{document.hidden&&d()},{signal:i}),document.addEventListener("focusin",f=>{f.target!==e&&d()},{signal:i}),i.addEventListener("abort",d,{once:!0}),e.addEventListener("pointerdown",f=>{!f.isPrimary||f.button!==0||(n(),e.focus({preventScroll:!0}),o={id:f.pointerId,x:f.clientX,y:f.clientY},e.setPointerCapture(f.pointerId))},{signal:i}),e.addEventListener("pointermove",f=>{if(o?.id!==f.pointerId)return;const m=f.clientX-o.x,p=f.clientY-o.y;o.x=f.clientX,o.y=f.clientY,!(!m&&!p)&&(t.camera.yaw+=m*.004,t.camera.pitch=fa(t.camera.pitch-p*.003,-1.45,1.45),s())},{signal:i});const v=f=>{o?.id===f.pointerId&&(o=void 0)};for(const f of["pointerup","pointercancel","lostpointercapture"])e.addEventListener(f,v,{signal:i});e.addEventListener("wheel",f=>{if(f.ctrlKey||!f.deltaY)return;n();const m=f.deltaMode===WheelEvent.DOM_DELTA_LINE?16:f.deltaMode===WheelEvent.DOM_DELTA_PAGE?e.clientHeight:1;t.camera.fov=fa(t.camera.fov+f.deltaY*m*8e-4,35*Math.PI/180,105*Math.PI/180),s()},{signal:i,passive:!0})}const Mr=["ocean","beach","pool","salt","reef"];function Z(t,e,a){const r=Math.max(0,Math.min(1,(a-t)/(e-t)));return r*r*(3-2*r)}function zr(t,e){const a=e-2.8*Math.sin(t*.045)-1.25*Math.sin(t*.107+.7);return-25+23.45*Z(-310,-23,a)+2.23*Z(-34,20,a)+.97*Z(-12,31,a)+(3.8+.64*Math.cos(t*.068))*Z(21,100,a)}function Ar(t,e){const a=Math.sqrt(t*t+.08),r=(1-Z(16,21,a))*Z(-37,-30,e)*(1-Z(8,13,e)),i=(1-Z(29,47,a))*Z(-50,-37,e)*(1-Z(38,63,e)),s=-.83+.24*Z(-32,6,e),n=-14+11*Z(-220,-36,e);return(n+(1.55-n)*i)*(1-r)+s*r}function Rr(t,e){const a=e+4.1*Math.sin(t*.041)+2.6*Math.sin(t*.091+.6);return-.17+.014*Math.sin(t*.112)*Math.sin(e*.083)+.34*Z(-15,20,a)+.47*Z(28,110,a)}function He(t,e,a,r,i,s,n){const l=(t-a)/i,o=(e-r)/s,h=Math.max(0,1-l*l-o*o+.34*l*o),c=h*h,d=c+.037*Math.sin(16*c+.55*Math.sin(.28*t))*c,v=.042*(2*Z(-.33,.33,Math.sin(t*.69-e*.48+1.1*Math.sin(e*.23)))-1);return n*d*(.82+.125*Math.sin(.46*t+.24*e)+.075*Math.sin(.25*t-.59*e)+.045*Math.cos(.83*t+.39*e)+v)}function Pr(t,e){return-21+18.5*Z(-225,-28,e)+He(t,e,0,16,25,30,7.3)+He(t,e,-24,-23,16,19,9)+He(t,e,-35,-39,12,15,7.3)+He(t,e,25,-44,18,19,11.6)+He(t,e,35,-61,13,16,7.5)+He(t,e,9,-15,11,12,3.7)}function Pt(t,e,a){const r=Math.max(0,a[0]??0),i=Math.max(0,a[1]??0),s=Math.max(0,a[2]??0),n=Math.max(0,a[3]??0),l=Math.max(0,a[4]??0),o=r+i+s+n+l;return o===0?-72:(-72*r+(i>0?i*zr(t,e):0)+(s>0?s*Ar(t,e):0)+(n>0?n*Rr(t,e):0)+(l>0?l*Pr(t,e):0))/o}const wt=`
fn bedRamp(a:f32,b:f32,x:vec3f)->vec3f {
  let t=clamp((x.x-a)/(b-a),0.,1.);
  return vec3f(t*t*(3.-2.*t), x.yz*(6.*t*(1.-t)/(b-a)));
}
fn bedTimes(a:vec3f,b:vec3f)->vec3f { return vec3f(a.x*b.x,a.yz*b.x+b.yz*a.x); }
fn bedSin(x:vec3f)->vec3f { return vec3f(sin(x.x),cos(x.x)*x.yz); }
fn bedCos(x:vec3f)->vec3f { return vec3f(cos(x.x),-sin(x.x)*x.yz); }
fn beachAxis(p:vec2f)->vec3f {
  let a=p.x*.045; let b=p.x*.107+.7;
  return vec3f(p.y-2.8*sin(a)-1.25*sin(b),-2.8*.045*cos(a)-1.25*.107*cos(b),1.);
}
fn bedBeachField(p:vec2f)->vec3f {
  let q=beachAxis(p);
  let dune=vec3f(3.8,0.,0.)+.64*bedCos(vec3f(p.x,1.,0.)*.068);
  return vec3f(-25.,0.,0.)+23.45*bedRamp(-310.,-23.,q)+2.23*bedRamp(-34.,20.,q)
    +.97*bedRamp(-12.,31.,q)+bedTimes(dune,bedRamp(21.,100.,q));
}
fn bedPoolField(p:vec2f)->vec3f {
  let radius=sqrt(p.x*p.x+.08);
  let ax=vec3f(radius,p.x/radius,0.);
  let z=vec3f(p.y,0.,1.); let one=vec3f(1.,0.,0.);
  let opening=bedTimes(one-bedRamp(16.,21.,ax),bedTimes(bedRamp(-37.,-30.,z),one-bedRamp(8.,13.,z)));
  let apron=bedTimes(one-bedRamp(29.,47.,ax),bedTimes(bedRamp(-50.,-37.,z),one-bedRamp(38.,63.,z)));
  let tray=vec3f(-.83,0.,0.)+.24*bedRamp(-32.,6.,z);
  let sea=vec3f(-14.,0.,0.)+11.*bedRamp(-220.,-36.,z);
  let base=sea+bedTimes(vec3f(1.55,0.,0.)-sea,apron);
  return base+bedTimes(tray-base,opening);
}
fn bedSaltField(p:vec2f)->vec3f {
  let x=vec3f(p.x,1.,0.);let z=vec3f(p.y,0.,1.);
  let q=z+4.1*bedSin(x*.041)+2.6*bedSin(x*.091+vec3f(.6,0.,0.));
  return vec3f(-.17,0.,0.)+.014*bedTimes(bedSin(x*.112),bedSin(z*.083))
    +.34*bedRamp(-15.,20.,q)+.47*bedRamp(28.,110.,q);
}
fn bedStack(p:vec2f,center:vec2f,radii:vec2f,h:f32)->vec3f {
  let uv=(p-center)/radii;
  let cap=1.-dot(uv,uv)+.34*uv.x*uv.y;
  if(cap<=0.){return vec3f(0.);}
  let q=vec3f(cap,(-2.*uv+.34*uv.yx)/radii);
  let u0=bedTimes(q,q);
  let x=vec3f(p.x,1.,0.);let z=vec3f(p.y,0.,1.);
  let layer=u0+.037*bedTimes(bedSin(16.*u0+.55*bedSin(.28*x)),u0);
  let fault=.042*(2.*bedRamp(-.33,.33,bedSin(.69*x-.48*z+1.1*bedSin(.23*z)))-vec3f(1.,0.,0.));
  let fracture=vec3f(.82,0.,0.)+.125*bedSin(.46*x+.24*z)+.075*bedSin(.25*x-.59*z)+.045*bedCos(.83*x+.39*z)+fault;
  return h*bedTimes(layer,fracture);
}
fn bedReefField(p:vec2f)->vec3f {
  return vec3f(-21.,0.,0.)+18.5*bedRamp(-225.,-28.,vec3f(p.y,0.,1.))
    +bedStack(p,vec2f(0.,16.),vec2f(25.,30.),7.3)+bedStack(p,vec2f(-24.,-23.),vec2f(16.,19.),9.)
    +bedStack(p,vec2f(-35.,-39.),vec2f(12.,15.),7.3)+bedStack(p,vec2f(25.,-44.),vec2f(18.,19.),11.6)
    +bedStack(p,vec2f(35.,-61.),vec2f(13.,16.),7.5)+bedStack(p,vec2f(9.,-15.),vec2f(11.,12.),3.7);
}
fn bedReef(p:vec2f)->f32 {return bedReefField(p).x;}
fn bedField(p:vec2f)->vec3f {
  let w=max(f.beds,vec4f(0.)); let reef=max(f.misc.x,0.); let total=dot(w,vec4f(1.))+reef;
  if(total<=0.){return vec3f(-72.,0.,0.);}
  var h=vec3f(-72.*w.x,0.,0.);
  if(w.y>0.){h+=w.y*bedBeachField(p);} if(w.z>0.){h+=w.z*bedPoolField(p);}
  if(w.w>0.){h+=w.w*bedSaltField(p);} if(reef>0.){h+=reef*bedReefField(p);}
  return h/total;
}
fn bed(p: vec2f) -> f32 {return bedField(p).x;}
fn bedNormal(field:vec3f)->vec3f {return normalize(vec3f(-field.y,1.,-field.z));}
`,Ve=[[-15,-12,-1,0,1.3,6.6,43,0],[18,-12,-1,0,1.1,3.8,43,0],[-7.8,-31,-1,0,14,5.6,1.3,0],[14,-31,-1,0,9,5.6,1.3,0],[-11.4,-12,4.35,0,8.5,.52,35,0],[-7.5,-25,-.9,0,.8,5.3,.8,0],[-7.5,-12,-.9,0,.8,5.3,.8,0],[-7.5,2,-.9,0,.8,5.3,.8,0],[14,-21,3.65,0,9,.48,18,0],[10,-28,-.85,0,.7,4.5,.7,0],...Array.from({length:8},(t,e)=>[-10.8+e*1.05,-10,-1,1,1.05,1.82-e*.205,29,0])].map(([t,e,a,r,i,s,n,l])=>[-t,e,a,r,i,s,n,l]);function ha(t,e,a){let r=Pt(t,e,a),i=0;for(let n=0;n<Mr.length;n++)i+=Math.max(0,a[n]??0);const s=Z(.05,.9,Math.max(0,a[2]??0)/Math.max(1e-5,i));if(s>0)for(const[n,l,o,,h,c,d]of Ve)Math.abs(t-n)<h*s*.5&&Math.abs(e-l)<d*s*.5&&(r=Math.max(r,(o+c)*s));return r}const Vt=[[-24,-23,-1.04,2,10.2,5.9,7.2,.4],[-30.3,-26,-.3,2,6.5,5,5.3,-.8],[-34,-38,-1.7,2,7.5,5.6,9.2,.7],[-21,-32,-1.6,2,6.7,4.5,8.2,-.18],[24,-43,-1.6,2,11,6.5,10.5,-.4],[28.2,-49,-.32,2,9.1,3.85,7.2,.42],[36,-60,-.88,2,9.2,5.4,9.1,-.9],[39,-56.2,-1.1,2,5.6,5.1,7.7,.72],[-8.7,-5.8,-.75,2,5.7,2.9,4.7,-.49],[10,-13.6,-1.25,2,5.2,3.8,4.8,.2],[14.2,-17.5,-1.3,2,4.9,3.4,5,-.9],[-13,-19.9,-1.14,2,5.7,2.65,4.8,.7],[18,-34.5,-.45,2,5.7,3.8,4.9,.7],[9.5,-27.2,-1.05,2,3.4,2.8,4.45,.3]],Gt=Math.PI/3;function Tr(t,e){const a=t+.16*e,r=(a/Gt+.5-Math.floor(a/Gt+.5)-.5)*Gt,s=.59*Math.cos(Math.PI/6)/Math.cos(r)*(1+.09*Math.sin(3*t+1.6*e)+.054*Math.cos(24*e+2.2*Math.sin(3*t)))*Math.pow(Math.max(0,1-e*e),.23);return[Math.cos(t)*s+.13*e,.34+.66*e,Math.sin(t)*s-.055*e]}const rt=Vt.map(([t,e,a,,r,i,s,n])=>[t,Pt(t,e,[0,0,0,0,1])*.37+a,e,n,r,i,s]),mt=t=>t.map(e=>e.toFixed(5)).join(","),Ua=`
fn coastModelScale(weight:f32)->f32 {return smoothstep(.05,.9,weight);}
fn coastWeights()->vec4f {
  let w=max(vec4f(f.beds.yzw,f.misc.x),vec4f(0.));
  return w/max(.00001,dot(w,vec4f(1.))+max(f.beds.x,0.));
}
// A depth-gated shoaling bore: two dispersive groups run shoreward across bent
// isobaths, compressing each front before it spreads into a decaying swash film.
// Output = height, analytical phase slope x/z, crest/whitewater opportunity.
fn shoreBore(p:vec2f,depth:f32,time:f32)->vec4f {
  let coast=coastWeights();let amp=coast.x+.61*coast.w+.26*coast.y;
  let band=smoothstep(-.76,-.06,depth)*(1.-smoothstep(.55,4.2,depth))*amp;
  if(band<.0005){return vec4f(0.);}
  let q=beachAxis(p);
  let wind=f.wind.xy/max(1.,length(f.wind.xy));
  let axis=vec2f(.075+.11*wind.x, .68)+vec2f(q.y*.68,0.);
  let energy=clamp(f.weather.w,0.,1.);
  let shore=.68*q.x+(.075+.11*wind.x)*p.x;
  let tip=p.x*.171+p.y*.052-.086*time;
  let ribs=p.x*.381-p.y*.074-.24*time;
  let phase=shore-1.23*time+.41*sin(p.x*.081-.19*time)+1.05*sin(tip)+.38*sin(ribs);
  let second=1.63*shore+.27*p.x-1.82*time;
  let group=.54+.46*sin(.24*shore-.33*time+.82*sin(.041*p.x));
  let crest=sin(phase);let crest2=sin(second);
  let peak=max(0.,crest);let shoulder=peak*peak*peak;
  let a=(.18+.31*energy)*band*(.68+.32*group);
  let height=a*(.65*crest+.73*shoulder+.22*crest2);
  let bend=vec2f(.03321*cos(p.x*.081-.19*time),0.)+1.05*cos(tip)*vec2f(.171,.052)+.38*cos(ribs)*vec2f(.381,-.074);
  let slope=a*((axis+bend)*(.65+2.19*peak*peak)*cos(phase)
    +(axis*1.63+vec2f(.27,0.))*.22*cos(second));
  // At a fixed world point the shoreward front is rising; the retreating
  // back face contributes little even at the same instantaneous depth.
  let advancing=smoothstep(-.08,.61,-cos(phase)-.21*cos(second));
  let crestFoam=(.14+.59*energy)*band*smoothstep(.31,.90,crest)*(.08+.92*advancing)*(.55+.45*group);
  return vec4f(height,slope,crestFoam);
}
`,jt=Ua+`
const rockOrigins=array<vec4f,${rt.length}>(${rt.map(t=>`vec4f(${mt(t.slice(0,4))})`)});
const rockSizes=array<vec3f,${rt.length}>(${rt.map(t=>`vec3f(${mt(t.slice(4))})`)});
fn reefRockDistance(p:vec3f)->f32 {
  let morph=coastModelScale(coastWeights().w);
  if(morph<.01){return 1000.;}
  var d=1000.;
  for(var i=0u;i<${rt.length}u;i++){
    let c=rockOrigins[i];let b=rockSizes[i]*morph;let u=p-vec3f(c.x,c.y*morph,c.z);
    let bound=length(u)-max(max(b.x,b.z),b.y)*1.3;if(bound>d){continue;}
    let v=vec2f(cos(c.w)*u.x+sin(c.w)*u.z,cos(c.w)*u.z-sin(c.w)*u.x)/b.xz;
    let t=(u.y/b.y-.34)/.66;let q=v-vec2f(.13,-.055)*t;
    let a=atan2(q.y,q.x+1e-8);let sector=1.04719755;
    let fold=(fract((a+.16*t)/sector+.5)-.5)*sector;
    let radius=.59*.8660254/cos(fold)*(1.+.09*sin(3.*a+1.6*t)+.054*cos(24.*t+2.2*sin(3.*a)));
    let field=pow(pow(length(q)/radius,1./.23)+t*t,.38)-1.;
    d=min(d,field*min(min(b.x,b.z),b.y)*.32);
  }
  return d;
}
fn rockWash(p:vec3f,crest:f32)->f32 {
  if(f.misc.x<.05 || any(abs(p.xz)>vec2f(90.))){return 0.;}
  return f.misc.x*(1.-smoothstep(.025,.56,abs(reefRockDistance(p))))*(.4+.6*smoothstep(-.15,.22,crest));
}
fn poolProbeFloor(p:vec2f,sea:f32,h:f32)->f32 {
  let s=coastModelScale(coastWeights().y);var y=h;
  ${Ve.map(([t,e,a,,r,i,s])=>`if(all(abs(p-vec2f(${mt([t,e])}))<s*vec2f(${mt([r/2,s/2])})) && s*${a.toFixed(5)}<sea){y=max(y,s*${(a+i).toFixed(5)});}`).join("")}
  return y;
}

`,aa=["ocean","beach","pool","salt","reef"],St=96,pa=3600;function Er(t){let e=0;for(const a of t.strokes){const r=t.age-a.delay;r>=0&&(e+=a.strength*(.83*Math.exp(-r/.031)+.17*Math.exp(-r/.105)))}return Math.min(1,e*t.energy)}const ve=Math.PI*2,j=Math.PI/180,Ia=Date.UTC(2e3,0,1,12),N=(t,e,a)=>Math.min(a,Math.max(e,t)),Y=(t,e=ve)=>(t%e+e)%e,me=(t,e,a)=>t+(e-t)*a;function Ga(t,e,a){return[t,e,a]}function le(t){return[t[0],t[1],t[2]]}function ma(t){const e=t?Array.from(t,Number).slice(0,5):[0,1,0,0,0];for(;e.length<5;)e.push(0);const a=e.map(i=>Number.isFinite(i)&&i>0?i:0),r=a.reduce((i,s)=>i+s,0)||1;return a.map(i=>i/r)}function va(t){if(t instanceof Date)return new Date(t.getTime());if(typeof t=="number"||typeof t=="string"){const e=new Date(t);if(!Number.isNaN(e.getTime()))return e}return new Date}function Dr(t,e,a){const r=(o,h)=>Lr(o,h,a),s=(r(t+.35,e)-r(t-.35,e))/.7,n=(r(t,e+.35)-r(t,e-.35))/(2*.35),l=Math.hypot(s,1,n)||1;return[-s/l,1/l,-n/l]}function Lr(t,e,a){return Pt(t,e,a)}function Xt(t,e,a){const r=t instanceof Date?t.getTime():t,i=new Date(r),s=r/864e5+24405875e-1,n=s-2451545,l=Y((280.46+.9856474*n)*j,ve),o=Y((357.528+.9856003*n)*j,ve),h=l+(1.915*Math.sin(o)+.02*Math.sin(2*o))*j,c=(23.439-4e-7*n)*j,d=Math.asin(Math.sin(c)*Math.sin(h)),v=Math.atan2(Math.cos(c)*Math.sin(h),Math.cos(h)),f=Y((280.46061837+360.98564736629*(s-2451545))*j),m=Y(f+a*j-v+Math.PI,ve)-Math.PI,p=N(e,-90,90)*j,x=Math.asin(Math.sin(p)*Math.sin(d)+Math.cos(p)*Math.cos(d)*Math.cos(m)),w=Y(Math.atan2(Math.sin(m),Math.cos(m)*Math.sin(p)-Math.tan(d)*Math.cos(p))+Math.PI),b=Ga(Math.cos(x)*Math.sin(w),Math.sin(x),-Math.cos(x)*Math.cos(w)),z=229.18*(75e-6+.001868*Math.cos(o)-.032077*Math.sin(o)-.014615*Math.cos(2*o)-.040849*Math.sin(2*o)),A=720-4*a-z,S=i.getUTCHours()*60+i.getUTCMinutes()+i.getUTCSeconds()/60,q=N(Math.cos((S-A)/720*Math.PI),0,1);return{azimuth:w,altitude:x,distanceAu:1.00014-.01671*Math.cos(o),direction:b,intensity:q*Math.max(0,Math.sin(x))}}function Yt(t,e,a){const r=t instanceof Date?t.getTime():t,i=(r-Ia)/864e5,s=(125.1228-.0529538083*i)*j,n=5.1454*j,l=(318.0634+.1643573223*i)*j,o=.0549,h=Y((115.3654+13.0649929509*i)*j),c=h+o*Math.sin(h)*(1+o*Math.cos(h)),d=Math.cos(c)-o,v=Math.sqrt(1-o*o)*Math.sin(c),f=Math.atan2(v,d),m=Math.hypot(d,v),p=f+l,x=m*(Math.cos(s)*Math.cos(p)-Math.sin(s)*Math.sin(p)*Math.cos(n)),w=m*(Math.sin(s)*Math.cos(p)+Math.cos(s)*Math.sin(p)*Math.cos(n)),b=m*Math.sin(p)*Math.sin(n),z=Math.atan2(w,x),A=Math.atan2(b,Math.hypot(x,w)),S=23.4393*j,q=Math.atan2(Math.sin(z)*Math.cos(S)-Math.tan(A)*Math.sin(S),Math.cos(z)),k=Math.asin(Math.sin(A)*Math.cos(S)+Math.cos(A)*Math.sin(S)*Math.sin(z)),E=r/864e5+24405875e-1,P=Y((280.46061837+360.98564736629*(E-2451545))*j),R=Y(P+a*j-q+Math.PI,ve)-Math.PI,B=N(e,-90,90)*j,U=Math.asin(Math.sin(B)*Math.sin(k)+Math.cos(B)*Math.cos(k)*Math.cos(R)),I=Y(Math.atan2(Math.sin(R),Math.cos(R)*Math.sin(B)-Math.tan(k)*Math.cos(B))+Math.PI),G=Ga(Math.cos(U)*Math.sin(I),Math.sin(U),-Math.cos(U)*Math.cos(I)),V=E-2451545,K=Y((280.46+.9856474*V)*j),H=Y((357.528+.9856003*V)*j),Q=K+(1.915*Math.sin(H)+.02*Math.sin(2*H))*j,ne=Y(z-Q),X=(1-Math.cos(ne))*.5;return{azimuth:I,altitude:U,distanceAu:m*.00257,direction:G,intensity:X*Math.max(0,Math.sin(U)),phase:ne,illumination:X}}class _r{state;constructor(e){this.state=e>>>0||2654435769}next(){let e=this.state;return e^=e<<13,e^=e>>>17,e^=e<<5,this.state=e>>>0,(this.state>>>0)/4294967296}normal(){const e=Math.max(1e-9,this.next()),a=Math.max(1e-9,this.next());return Math.sqrt(-2*Math.log(e))*Math.cos(ve*a)}}class ya{value;random;theta;sigma;constructor(e,a=0,r=.7,i=.3){this.random=e,this.theta=r,this.sigma=i,this.value=a}step(e,a=0){const r=N(e,0,.25);return this.value+=this.theta*(a-this.value)*r+this.sigma*Math.sqrt(r)*this.random.normal(),this.value}}class ga{values;phases;random;constructor(e,a=5){this.random=e,this.values=new Array(a).fill(0),this.phases=this.values.map(()=>this.random.next()*ve)}step(e){let a=0,r=1;for(let i=0;i<this.values.length;i+=1){const s=.035*2**i;this.phases[i]=Y(this.phases[i]+ve*s*e);const n=Math.sin(this.phases[i]),l=N(e*s*2,0,1);this.values[i]=me(this.values[i],n,l),a+=this.values[i]*r,r*=.5}return a/1.9375}}function Fr(t,e,a){const r=Pt(t,e,a);return Number.isFinite(r)?r:0}class Nr{camera;audio={enabled:!0,spatial:!0,volume:.65};frame;terrain;quality;boltPoints=new Float32Array(St*8);boltId=0;seaLevel=0;submergedDepth=0;boltSegmentCount=0;dive=!1;floating=!1;voluntarySubmersion=!1;lastProbe;lastProbeAt=-1/0;surfaceLevel=0;surfaceSpeed=0;probeInfluence=0;prevBasis;currentBasis;previousDt=1/60;frameIndex=0;windAdvectionX=0;windAdvectionZ=0;random;windNoise;rainNoise;cloudNoise;temperatureNoise;elapsed=0;simulationTime;timeMultiplier=1;get timeScale(){return this.timeMultiplier}set timeScale(e){this.timeMultiplier=N(Number(e)||0,0,pa)}autoDrift=!1;realTime=!1;baseline={cloud:.44,windSpeed:6.5,rain:0,storm:.03};weatherSeed;prevAspect=0;prevTan=0;lightningId=0;lightningTimer=2;lastLightningAt=-1/0;constructor(e={}){this.random=new _r(e.seed??1262571085),this.weatherSeed=this.random.next(),this.quality=e.quality??"auto",this.windNoise=new ga(this.random),this.temperatureNoise=new ga(this.random),this.rainNoise=new ya(this.random,.12,.25,.16),this.cloudNoise=new ya(this.random,.5,.08,.1),this.simulationTime=va(e.time??"2026-06-29T09:10:00Z").getTime(),this.timeScale=Number.isFinite(e.timeScale)?Number(e.timeScale):1,this.terrain={weights:ma(e.terrainWeights)},this.camera={position:le(e.camera?.position??[0,2.5,-4]),yaw:e.camera?.yaw??-1.02,pitch:e.camera?.pitch??-.095,fov:e.camera?.fov??70*j,velocity:[0,0,0],input:[0,0,0],cruise:!1,speed:e.camera?.speed??5},this.currentBasis=this.cameraBasis(),this.prevBasis=this.cloneBasis(this.currentBasis),this.frame={elapsed:0,time:this.simulationTime,latitude:N(e.latitude??31.23,-90,90),longitude:N(e.longitude??121.47,-180,180),sun:Xt(this.simulationTime,e.latitude??31.23,e.longitude??121.47),moon:Yt(this.simulationTime,e.latitude??31.23,e.longitude??121.47),weather:this.makeWeather(),terrain:{weights:this.terrain.weights,height:0,normal:[0,1,0]},camera:this.cameraSnapshot()},this.frame.weather.cloud=this.baseline.cloud,this.frame.weather.rain=0,this.frame.weather.storm=this.baseline.storm,this.updateWeather(0),this.updateTide(),this.surfaceLevel=this.seaLevel,this.syncTerrain()}get time(){return new Date(this.simulationTime)}get latitude(){return this.frame.latitude}get longitude(){return this.frame.longitude}get audioFrame(){const e=this.cameraBasis();return{terrainWeights:this.terrain.weights,elapsed:this.elapsed,position:le(this.camera.position),forward:e.forward,up:e.up,rain:this.frame.weather.rain,wind:le(this.frame.weather.wind.vector),waveEnergy:this.frame.weather.waves.energy,temperature:this.frame.weather.temperature,humidity:this.frame.weather.humidity,pressure:this.frame.weather.pressure,lightning:this.frame.weather.lightning,submergedDepth:this.submergedDepth,terrainHeight:(a,r)=>ha(a,r,this.terrain.weights)}}get weather(){return this.frame.weather}setAudioEnabled(e){this.audio.enabled=!!e}setSpatial(e){this.audio.spatial=!!e}onGesture(){}setTerrainPreset(e){const a={ocean:[1,0,0,0,0],beach:[0,1,0,0,0],pool:[0,0,1,0,0],salt:[0,0,0,1,0],reef:[0,0,0,0,1]};this.setTerrainWeights(a[e]);const r={ocean:[0,3.8,0,-1.62,-.09],beach:[0,2.5,-4,-1.02,-.095],pool:[-4.8,3.45,7,.7,-.27],salt:[0,1.8,-75,-1.5,.01],reef:[-3,4.6,-7,.42,-.1]},[i,s,n,l,o]=r[e];this.camera.position=[i,s,n],this.camera.yaw=l,this.camera.pitch=o,this.camera.velocity=[0,0,0],this.resetHistory()}setQuality(e){this.quality=e}setLocation(e,a){this.frame.latitude=N(Number(e)||0,-90,90),this.frame.longitude=N(Number(a)||0,-180,180),this.updateTide(),this.syncCelestial()}setTime(e){const a=va(e).getTime();Number.isFinite(a)&&(this.simulationTime=a,this.updateTide(),this.syncCelestial())}get solarHour(){return Y(this.simulationTime/36e5+this.longitude/15,24)}setSolarHour(e){this.realTime=!1,this.setTime(this.simulationTime+(N(e,0,24)-this.solarHour)*36e5)}triggerLightning(){this.elapsed-this.lastLightningAt<1.08||(this.startLightning(!0),this.lightningTimer=4.5)}setTimeScale(e){this.realTime=e==="sync",e==="sync"?this.setTime(Date.now()):this.timeScale=e}setDive(e){this.dive=!!e}setTerrainWeights(e){this.terrain.weights=ma(e),this.frame.terrain.weights=this.terrain.weights,this.updateTide(),this.invalidateWaterProbe(),this.syncTerrain()}setAudio(e){typeof e.enabled=="boolean"&&(this.audio.enabled=e.enabled),typeof e.spatial=="boolean"&&(this.audio.spatial=e.spatial),Number.isFinite(e.volume)&&(this.audio.volume=N(Number(e.volume),0,1))}pack(e,a,r,i=1){if(e.length<64)throw new RangeError("World.pack requires a Float32Array with 64 values");const s=r>0?a/r:1,n=this.cameraBasis();this.copyBasis(this.prevBasis,this.currentBasis),this.currentBasis=n;const l=this.frame.weather,o=l.lightning.at(-1);this.updateLightningPoints(o);const h=o?Er(o):0;e.fill(0,0,64);const c=(v,f)=>f.forEach((m,p)=>{e[v*4+p]=Number.isFinite(m)?m:0});c(0,[...this.camera.position,this.frame.elapsed]),c(1,[...n.right,s]),c(2,[...n.up,Math.tan(this.camera.fov*.5)]),c(3,[...n.forward,this.previousDt]),c(4,[...this.prevBasis.position,this.submergedDepth]),c(5,[...this.prevBasis.right,this.prevAspect||s]),c(6,[...this.prevBasis.up,this.prevTan||Math.tan(this.camera.fov/2)]),c(7,[...this.prevBasis.forward,0]),c(8,[...this.frame.sun.direction,this.frame.moon.illumination]),c(9,[...this.frame.moon.direction,l.humidity]),c(10,[l.wind.vector[0],l.wind.vector[2],this.windAdvectionX,this.windAdvectionZ]),c(11,[l.cloud,l.storm,l.rain,l.waves.energy]),c(12,[this.terrain.weights[0],this.terrain.weights[1],this.terrain.weights[2],this.terrain.weights[3]]),c(13,[this.terrain.weights[4],this.seaLevel,h,this.boltSegmentCount]),c(14,[...o?.origin??[0,0,0],this.frameIndex%65536]),this.prevAspect=s,this.prevTan=Math.tan(this.camera.fov/2);const d=this.weatherSeed;c(15,[a,r,i,d]),this.frameIndex+=1}resetHistory(){this.currentBasis=this.cameraBasis(),this.prevAspect=0,this.prevTan=0,this.copyBasis(this.prevBasis,this.currentBasis)}cameraBasis(){const e=Math.cos(this.camera.pitch),a=Math.sin(this.camera.pitch),r=Math.sin(this.camera.yaw),i=Math.cos(this.camera.yaw),s=[r*e,a,-i*e],n=[i,0,r],l=[-r*a,e,i*a];return{right:n,up:l,forward:s,position:le(this.camera.position)}}cloneBasis(e){return{right:le(e.right),up:le(e.up),forward:le(e.forward),position:le(e.position)}}copyBasis(e,a){e.right=le(a.right),e.up=le(a.up),e.forward=le(a.forward),e.position=le(a.position)}updateLightningPoints(e){const a=e?.id??0;if(a===this.boltId||(this.boltId=a,this.boltSegmentCount=0,this.boltPoints.fill(0),!e))return;const r=(i,s,n)=>{for(let l=0;l+1<i.length&&this.boltSegmentCount<St;l++){const o=this.boltSegmentCount++*8;this.boltPoints.set(i[l],o),this.boltPoints[o+3]=s,this.boltPoints.set(i[l+1],o+4),this.boltPoints[o+7]=n}};r(e.segments,1,.62);for(const i of e.branches)r(i.points,i.strength,i.width)}groundHeight(e=this.camera.position[0],a=this.camera.position[2]){return Fr(e,a,this.terrain.weights)}invalidateWaterProbe(){this.lastProbe=void 0,this.lastProbeAt=-1/0,this.surfaceLevel=this.seaLevel,this.surfaceSpeed=0,this.floating=!1,this.voluntarySubmersion=!1,this.submergedDepth=0}updateTide(){const[,,e,a]=this.terrain.weights,r=(this.simulationTime-Ia)/36e5+this.longitude/15;this.seaLevel=(.32*Math.sin(ve*r/12.4206)+.12*Math.sin(ve*r/12+.8))*(1-.94*e-.86*a)}updateWater(e,a){a&&a!==this.lastProbe&&a.position.every(Number.isFinite)&&Number.isFinite(a.depth)&&(this.lastProbe=a,this.lastProbeAt=this.elapsed);const[r,,i]=this.camera.position,s=this.lastProbe,n=s?1-N((this.elapsed-this.lastProbeAt-.2)/.36,0,1):0,l=s?1-N((Math.hypot(r-s.position[0],i-s.position[2])-.4)/2.8,0,1):0,o=this.probeInfluence=n*l,h=s?me(this.seaLevel,s.position[1],o):this.seaLevel,c=this.surfaceLevel;return this.surfaceLevel=me(c,h,1-Math.exp(-e*10)),this.surfaceSpeed=me(this.surfaceSpeed,N((this.surfaceLevel-c)/e,-1.6,1.6),1-Math.exp(-e*6)),this.waterColumn(o)}waterColumn(e){const[a,,r]=this.camera.position,i=this.groundHeight(a,r),s=this.lastProbe,n=s&&e!==void 0&&e>.65,l=n&&s.depth>.08?me(i,s.position[1]-s.depth,e):i,o=n?me(this.surfaceLevel,s.position[1],e):this.surfaceLevel,h=o-l>.3&&!(n&&s.depth<=.08);return{bed:l,wet:h,surface:o,trusted:!!n}}collideCamera(e=this.waterColumn()){(!e.wet||!this.dive&&this.camera.position[1]>=e.surface+.12)&&(this.voluntarySubmersion=!1);let a=e.bed+(e.wet?.28:1.7);e.wet&&e.trusted&&!this.dive&&!this.voluntarySubmersion&&(a=Math.max(a,e.surface+.12)),this.camera.position[1]<a&&(this.camera.position[1]=a,this.camera.velocity[1]<0&&(this.camera.velocity[1]=0)),this.submergedDepth=e.wet?Math.max(0,e.surface-this.camera.position[1]):0}setMovement(e,a,r,i=!1){this.camera.input=[N(Number(a)||0,-1,1),N(Number(r)||0,-1,1),N(Number(e)||0,-1,1)],this.camera.speed=i?10:5}integrateCamera(e,a){const[r,i,s]=this.camera.input,n=s||Number(this.camera.cruise),l=Math.max(1,Math.hypot(r,i,n)),{forward:o,right:h}=this.cameraBasis(),c=this.camera.position[1],d=c-this.surfaceLevel;this.floating=a.wet&&d<(this.floating?1.45:this.dive?2.65:.84)&&i<.45;const v=this.camera.speed*(this.floating?.57:1),f=[(h[0]*r+o[0]*n)/l*v,(i+o[1]*n)/l*v,(h[2]*r+o[2]*n)/l*v];if(a.wet&&this.dive&&i<.45)this.voluntarySubmersion=!0,f[1]=-2.25+.35*(o[1]*n+i);else if(this.floating){const p=Math.max(a.bed+.4,this.surfaceLevel+.55);f[1]=N((p-c)*2.15+this.surfaceSpeed*.7,-1.65,2.35)}const m=1-Math.exp(-e*(this.floating?6:4.5));for(let p=0;p<3;p+=1)this.camera.velocity[p]=me(this.camera.velocity[p],f[p],m),this.camera.position[p]+=this.camera.velocity[p]*e}step(e,a){const r=N(Number(e)||0,0,.25);if(r<=0)return;this.elapsed+=r,this.previousDt=r,this.simulationTime=this.realTime?Date.now():this.simulationTime+r*1e3*this.timeScale,this.updateTide();const i=1+2.2*(Math.log1p(Math.max(0,this.timeScale-1))/Math.log(pa)),s=this.realTime?1:i;this.windAdvectionX+=this.frame.weather.wind.vector[0]*r*(1+.22*(s-1)),this.windAdvectionZ+=this.frame.weather.wind.vector[2]*r*(1+.22*(s-1)),this.updateWeather(r,s);const n=this.updateWater(r,a);this.integrateCamera(r,n),this.syncCelestial(),this.collideCamera(this.camera.velocity[0]||this.camera.velocity[2]?this.waterColumn(this.probeInfluence):n),this.syncTerrain(),this.frame.elapsed=this.elapsed,this.frame.camera=this.cameraSnapshot()}makeWeather(){const e=Array.from({length:6},(a,r)=>({amplitude:.12+r*.035,wavelength:4+r*7,direction:0,phase:this.random.next()*ve}));return{cloud:.52,humidity:.67,pressure:1011,temperature:17,visibility:.86,storm:.2,rain:.12,wind:{azimuth:.8,speed:2.5,gust:.2,vector:[0,0,0]},waves:{energy:.2,direction:.8,groups:e},lightning:[]}}updateWeather(e,a=1){const r=this.frame.weather,i=this.windNoise.step(e),s=e*a,n=this.temperatureNoise.step(s*.12),l=this.autoDrift?this.cloudNoise.step(s,0)*.13:0,o=this.autoDrift?this.rainNoise.step(s,0)*.1:0;r.storm=N(this.baseline.storm+l*.4,0,1);const h=N((r.storm-.34)*2.1,0,1)*.84;r.cloud=N(Math.max(this.baseline.cloud+l,h),0,1),r.rain=N(this.baseline.rain+o,0,1),r.humidity=.4+r.cloud*.34+r.rain*.2,r.temperature=17+n*4,r.pressure=1011+i*6,r.visibility=N(1-r.cloud*.38-r.rain*.45,.1,1),r.wind.azimuth=Y(.8+l*1.8),r.wind.speed=N(this.baseline.windSpeed*(1+l),0,30),r.wind.gust=N(Math.abs(this.rainNoise.value)*.4+r.storm*.5,0,1),r.wind.vector=[Math.sin(r.wind.azimuth)*r.wind.speed,0,-Math.cos(r.wind.azimuth)*r.wind.speed],r.waves.energy=N(r.wind.speed/15+r.rain*.12,0,1),r.waves.direction=Y(r.wind.azimuth+Math.sin(i)*.2),r.waves.groups.forEach((d,v)=>{d.direction=Y(r.waves.direction+(v-2.5)*.08),d.amplitude=(.12+v*.035)*(.7+r.waves.energy*1.4),d.phase=Y(d.phase+e*(.2+v*.05)*r.waves.energy)}),this.lightningTimer-=e;for(const d of r.lightning)d.age+=e;for(;r.lightning.length&&r.lightning[0].age>=r.lightning[0].duration;)r.lightning.shift();const c=1-Math.exp(-e*Math.max(0,r.storm-.34)*1.1);this.lightningTimer<=0&&this.elapsed-this.lastLightningAt>=1.08&&c>0&&this.random.next()<c&&(this.startLightning(!1),this.lightningTimer=1.9+this.random.next()*5.2)}startLightning(e){this.lastLightningAt=this.elapsed,this.weather.lightning.push(this.createLightning(e))}createLightning(e){const a=()=>this.random.next()*2-1,r=this.camera.yaw+a()*(e?.18:.66),i=e?260+this.random.next()*355:710+this.random.next()*1550,[s,,n]=this.camera.position,l=s+i*Math.sin(r),o=n-i*Math.cos(r),h=[l,Math.max(this.seaLevel,ha(l,o,this.terrain.weights))+.12,o],c=this.seaLevel+me(1450,870,Math.max(this.weather.storm,this.weather.rain)),d=[l+a()*175,c+48+this.random.next()*115,o+a()*145],v=(b,z,A,S)=>{const q=[b],k=(E,P,R,B)=>{if(R===0){q.push(P);return}const U=.5+a()*.1,I=[me(E[0],P[0],U)+a()*B,me(E[1],P[1],U),me(E[2],P[2],U)+a()*B];k(E,I,R-1,B*.52),k(I,P,R-1,B*.52)};return k(b,z,A,S),q},f=v(d,h,5,96),m=[],p=4+Math.floor(this.random.next()*2),x=a()<0?-1:1;for(let b=0;b<p;b++){const z=f[3+b*5+Math.floor(this.random.next()*3)],A=b%2?x:-x,S=(69+this.random.next()*135)*(1-.082*b),q=a()*S*.52,k=[z[0]+A*S*Math.cos(r)+q*Math.sin(r),Math.max(h[1]+8,z[1]-S*(.9+this.random.next()*1.38)),z[2]+A*S*Math.sin(r)-q*Math.cos(r)],E=v(z,k,3,.26*S);if(m.push({points:E,strength:.48-.055*b,width:.37-.036*b}),b<3){const P=E[3+b],R=[P[0]+S*(.21*A+.12*a()),Math.max(h[1]+3,P[1]-S*.49),P[2]+a()*S*.45];m.push({points:v(P,R,2,.14*S),strength:.18,width:.17})}}const w=[{delay:0,strength:1},{delay:.13+this.random.next()*.075,strength:.52+this.random.next()*.12},{delay:.34+this.random.next()*.11,strength:.37+this.random.next()*.11}];return{id:++this.lightningId,origin:d,end:h,segments:f,branches:m,strokes:w,age:0,duration:w[2].delay+.46,energy:.84+this.random.next()*.16}}syncCelestial(){this.frame.time=this.simulationTime,this.frame.sun=Xt(this.simulationTime,this.frame.latitude,this.frame.longitude),this.frame.moon=Yt(this.simulationTime,this.frame.latitude,this.frame.longitude)}syncTerrain(){const[e,,a]=this.camera.position;this.frame.terrain.height=this.groundHeight(e,a),this.frame.terrain.normal=Dr(e,a,this.terrain.weights)}cameraSnapshot(){return{position:le(this.camera.position),yaw:this.camera.yaw,pitch:this.camera.pitch,fov:this.camera.fov,speed:Math.hypot(...this.camera.velocity),cruise:this.camera.cruise}}}const Cr=[0,1,60,600,3600],Br=["auto","low","medium","high"],vt=["cloud","windSpeed","rain","storm"],xa=[{cloud:.15,windSpeed:4,rain:0,storm:0},{cloud:.45,windSpeed:6.5,rain:0,storm:.04},{cloud:.86,windSpeed:10,rain:.58,storm:.18},{cloud:.94,windSpeed:16,rain:.82,storm:.9}],Or={en:{title:"World controls",close:"Close controls",landscape:"Landscape",time:"Time & Light",weather:"Weather",view:"Audio & View",terrains:["Deep ocean","Coast","White pool","Salt mirror","Rocky shore"],solar:"Solar time",flow:"Time speed",times:["Paused","Real speed","Slow drift","Time lapse","Fast forward"],live:"Sync real time",timeShort:["Pause","Real","Slow","Lapse","Fast"],weatherNames:["Clear","Breezy & partly cloudy","Overcast rain","Thunderstorm"],weatherShort:["Clear","Breezy","Rain","Storm"],cloud:"Cloud cover",windSpeed:"Wind",rain:"Rain",storm:"Storm",stormLabel:"Storm intensity",flash:"Trigger lightning",drift:"Natural drift",sound:"Sound",locked:"Allow sound with this button.",spatial:"Headphone space",volume:"Volume",quality:"Quality",qualities:["Auto","Low","Medium","High"],cruise:"Free cruise",more:"More",date:"Date and time (this device)",latitude:"Latitude",longitude:"Longitude",snapshot:"Snapshot link",copy:"Copy snapshot link",guide:"WASD to move. Drag to look, scroll to zoom, hold Q to dive, and E or Space to rise. Press H for controls."},zh:{title:"世界控制",close:"关闭控制",landscape:"地貌",time:"天时",weather:"气象",view:"视听与视图",terrains:["深海","海岸","白模水池","天空之镜","礁石岸"],solar:"太阳时",flow:"时间流速",times:["暂停","实时","缓流","延时","疾驰"],live:"同步真实时间",timeShort:["暂停","实时","缓流","延时","疾驰"],weatherNames:["晴朗","微风薄云","阴雨","雷暴"],weatherShort:["晴朗","薄云","阴雨","雷暴"],cloud:"云量",windSpeed:"风力",rain:"降雨",storm:"雷暴",stormLabel:"雷暴强度",flash:"触发闪电",drift:"自然演变",sound:"声音",locked:"点击此按钮以启用声音。",spatial:"耳机空间感",volume:"音量",quality:"画质",qualities:["自动","低","中","高"],cruise:"自由巡航",more:"更多",date:"日期和时间（此设备）",latitude:"纬度",longitude:"经度",snapshot:"快照链接",copy:"复制快照链接",guide:"按 WASD 移动，拖动环顾，滚轮缩放，按住 Q 潜水，按 E 或空格上浮。按 H 打开控制。"}};function wa(t){const e=Math.round(t*60)%1440;return`${String(Math.floor(e/60)).padStart(2,"0")}:${String(e%60).padStart(2,"0")}`}function qr(t){return new Date(t.getTime()-t.getTimezoneOffset()*6e4).toISOString().slice(0,16)}function Ur(t,e,a){const r=a.root,i=r.ownerDocument,s=Or[a.lang],n=new AbortController,{signal:l}=n,o=i.createElement("aside");o.id="world-controls-panel",o.className="world-controls world-panel",o.hidden=!0,o.setAttribute("aria-labelledby","world-controls-title");const h=(u,y,g)=>`<section class="world-section" id="world-section-${u}"><h3>${y}</h3>${g}</section>`,c=(u,y,g,M)=>`
    <div class="world-range${u==="solar"?" world-solar":""}">
      <label for="world-${u}">${y}</label>
      <input id="world-${u}" type="range" min="0" max="${g}" step="${M}"${u==="storm"?` aria-label="${s.stormLabel}"`:""}>
      <span id="out-${u}" aria-hidden="true"></span>
    </div>`,d=(u,y,g="")=>`<button type="button" data-action="${u}" aria-pressed="false" ${g}>${y}</button>`;o.innerHTML=`
    <header class="world-controls-header">
      <h2 id="world-controls-title">${s.title}</h2>
      <button type="button" class="world-controls-close" aria-label="${s.close}"><span aria-hidden="true">×</span></button>
    </header>
    <div class="world-controls-scroll" role="region" aria-labelledby="world-controls-title" tabindex="0">
      ${h("landscape",s.landscape,`<div class="world-choice world-choice--terrain">${aa.map((u,y)=>`<button type="button" data-terrain="${y}" data-preset="${u}" aria-pressed="false">${s.terrains[y]}</button>`).join("")}</div>`)}
      ${h("time",s.time,`
        ${c("solar",s.solar,24-1/60,"any")}
        <fieldset class="world-flow"><legend>${s.flow}</legend><div class="world-choice world-choice--time">
          ${Cr.map((u,y)=>{const g=`${s.times[y]} ${u}×`;return`<label title="${g}"><input type="radio" name="world-flow" value="${u}" aria-label="${g}"><span>${s.timeShort[y]}<small>${u}×</small></span></label>`}).join("")}
        </div><span class="world-flow-legacy" hidden></span></fieldset>
        ${d("sync",s.live)}`)}
      ${h("weather",s.weather,`
        <div class="world-choice world-weather-presets">${s.weatherNames.map((u,y)=>`<button type="button" data-weather="${y}" aria-pressed="false" aria-label="${u}" title="${u}">${s.weatherShort[y]}</button>`).join("")}</div>
        <div class="world-weather-ranges">${vt.map(u=>c(u,s[u],u==="windSpeed"?30:1,u==="windSpeed"?.1:.01)).join("")}</div>
        <div class="world-choice">${d("drift",s.drift)}<button type="button" data-flash data-action="flash">${s.flash}</button></div>`)}
      ${h("view",s.view,`
        <div class="world-choice">${d("sound",s.sound,'aria-describedby="world-audio-note"')}${d("spatial",s.spatial)}</div>
        <p id="world-audio-note" class="world-audio-note" hidden>${s.locked}</p>
        ${c("volume",s.volume,1,.01)}
        <div class="world-choice world-view-actions">
          <div class="world-inline-field">
            <label for="world-quality">${s.quality}</label>
            <select id="world-quality">${Br.map((u,y)=>`<option value="${u}">${s.qualities[y]}</option>`).join("")}</select>
          </div>
          ${d("cruise",s.cruise)}
        </div>`)}
      <details class="world-more">
        <summary>${s.more}</summary>
        <div class="world-more-fields">
          <div class="world-choice">
            <div class="world-coordinate"><label for="world-latitude">${s.latitude}</label><input id="world-latitude" type="number" inputmode="decimal" min="-90" max="90" step=".0001"></div>
            <div class="world-coordinate"><label for="world-longitude">${s.longitude}</label><input id="world-longitude" type="number" inputmode="decimal" min="-180" max="180" step=".0001"></div>
          </div>
          <label for="world-time">${s.date}</label><input id="world-time" type="datetime-local">
          <button type="button" data-action="copy" command="--copy-snapshot" commandfor="world-share">${s.copy}</button>
          <div class="world-manual-copy" hidden><label for="world-share">${s.snapshot}</label><input id="world-share" readonly type="text"></div>
          <div class="world-copy-status" role="status"></div>
          <p class="world-controls-guide">${s.guide}</p>
        </div>
      </details>
    </div>`,r.after(o),r.setAttribute("aria-controls",o.id),r.setAttribute("aria-expanded","false");const v=u=>o.querySelector(u),f=u=>v(`#world-${u}`),m=u=>v(`[data-action="${u}"]`),p=(u,y)=>u.setAttribute("aria-pressed",String(y)),x=v(".world-controls-close"),w=f("solar"),b=f("time"),z=v("#world-quality"),A=[...o.querySelectorAll("[data-terrain]")],S=[...o.querySelectorAll("[data-weather]")],q=[...o.querySelectorAll('[name="world-flow"]')],k=new Intl.NumberFormat(a.lang,{maximumFractionDigits:1}),E=f("share"),P=xr({field:E,reveal:v(".world-manual-copy"),status:v(".world-copy-status"),clearAfter:2400}),R=a.onChange;let B,U=!1;function I(u,y){v(`#out-${u}`).textContent=y,f(u).setAttribute("aria-valuetext",y)}function G(u=!1){(u||i.activeElement!==w)&&(w.value=String(t.solarHour),I("solar",wa(t.solarHour))),U&&(u||i.activeElement!==b)&&(b.value=qr(t.time))}function V(){const u=String(t.timeScale);q.forEach(g=>{g.checked=!t.realTime&&g.value===u});const y=v(".world-flow-legacy");y.hidden=t.realTime||q.some(g=>g.checked),y.textContent=`${k.format(t.timeScale)}×`,p(m("sync"),t.realTime)}function K(){for(const u of vt){const y=t.baseline[u];f(u).value=String(y),I(u,u==="windSpeed"?`${k.format(y)} m/s`:`${Math.round(y*100)}%`)}S.forEach((u,y)=>p(u,vt.every(g=>Math.abs(t.baseline[g]-xa[y][g])<.001))),p(m("drift"),t.autoDrift)}function H(){const u=a.audioReady();p(m("sound"),u&&t.audio.enabled),p(m("spatial"),t.audio.spatial),v("#world-audio-note").hidden=u,f("volume").value=String(t.audio.volume),I("volume",`${Math.round(t.audio.volume*100)}%`)}function Q(){const u=t.terrain.weights,y=u.indexOf(Math.max(...u));A.forEach((g,M)=>p(g,y===M))}function ne(){G(!0),V(),K(),H(),Q(),f("latitude").value=t.latitude.toFixed(4),f("longitude").value=t.longitude.toFixed(4),z.value=t.quality,p(m("cruise"),t.camera.cruise)}function X(){o.hidden&&(ne(),o.hidden=!1,r.setAttribute("aria-expanded","true"),x.focus(),B=setInterval(G,250))}function J(){return o.hidden?!1:(o.contains(i.activeElement)&&r.focus(),o.hidden=!0,r.setAttribute("aria-expanded","false"),clearInterval(B),P.reset(),!0)}const oe=()=>o.hidden?X():J(),T=(u,y,g)=>u.addEventListener(y,g,{signal:l});T(r,"click",oe),T(x,"click",J),T(v(".world-controls-scroll"),"focusin",u=>{const y=u.target;!(y instanceof HTMLElement)||y===u.currentTarget||(y.closest("label")??y).scrollIntoView({block:"nearest",inline:"nearest"})}),T(w,"input",()=>{t.setSolarHour(w.valueAsNumber),I("solar",wa(w.valueAsNumber)),V(),R()}),T(w,"keydown",u=>{const g={ArrowRight:1,ArrowUp:1,ArrowDown:-1,ArrowLeft:-1,PageUp:60,PageDown:-60}[u.key];if(g===void 0||u.altKey||u.ctrlKey||u.metaKey)return;u.preventDefault();const M=Math.min(1439,Math.max(0,Math.round(w.valueAsNumber*60)+g));w.value=String(M/60),w.dispatchEvent(new Event("input"))}),q.forEach(u=>T(u,"change",()=>{t.setTimeScale(+u.value),V(),G(!0),R()})),T(m("sync"),"click",()=>{t.setTimeScale(t.realTime?t.timeScale:"sync"),V(),G(!0),R()}),A.forEach(u=>T(u,"click",()=>{u.getAttribute("aria-pressed")!=="true"&&(A.forEach(y=>p(y,y===u)),a.changeTerrain(u.dataset.preset))})),S.forEach((u,y)=>T(u,"click",()=>{Object.assign(t.baseline,xa[y]),K(),R()}));for(const u of vt)T(f(u),"input",()=>{t.baseline[u]=f(u).valueAsNumber,K(),R()});T(m("drift"),"click",()=>{t.autoDrift=!t.autoDrift,K(),R()}),T(m("flash"),"click",()=>t.triggerLightning()),T(m("sound"),"click",a.onAudioToggle),T(m("spatial"),"click",()=>{t.setSpatial(!t.audio.spatial),a.setSpatial(t.audio.spatial),H()}),T(f("volume"),"input",()=>{t.audio.volume=f("volume").valueAsNumber,a.setVolume(t.audio.volume),H()}),T(z,"change",()=>{t.setQuality(z.value),a.setQuality(t.quality),R()}),T(m("cruise"),"click",()=>{a.takeOver(),t.camera.cruise=!t.camera.cruise,p(m("cruise"),t.camera.cruise),R()});for(const u of["latitude","longitude"])T(f(u),"change",()=>{const y=f(u).valueAsNumber;Number.isFinite(y)&&t.setLocation(u==="latitude"?y:t.latitude,u==="longitude"?y:t.longitude),f(u).value=t[u].toFixed(4),G(!0),R()});T(b,"change",()=>{b.value&&(t.realTime&&t.setTimeScale(t.timeScale),t.setTime(b.value)),G(!0),V(),R()}),T(v(".world-more"),"toggle",u=>{U=u.currentTarget.open,U&&G(!0)});const C=()=>{P.copy(a.shareURL())};return"commandForElement"in HTMLButtonElement.prototype&&"CommandEvent"in window?E.addEventListener("command",u=>{u.command==="--copy-snapshot"&&C()},{signal:l}):T(m("copy"),"click",C),kr(t,e,o,{toggleControls:oe,closeControls:J,takeOver:a.takeOver,onChange:R,signal:l}),{updateAudio:H,updateTerrain:Q,destroy(){J(),n.abort(),o.remove()}}}function Ir(t,e,a){const r={finish(){},dispose(){}};if(!navigator.gpu||!t.parentElement||typeof Worker!="function"||typeof OffscreenCanvas!="function"||typeof t.transferControlToOffscreen!="function")return r;const i=document.createElement("canvas");i.setAttribute("aria-hidden","true"),i.className="world-first-light",Object.assign(i.style,{position:"absolute",inset:"0",width:"100%",height:"100%",pointerEvents:"none",opacity:"0"});let s,n=0,l=0,o=!1,h=!1,c=!1,d=!1,v;const f=performance.now();let m=-1/0;const p=()=>{o||(o=!0,cancelAnimationFrame(n),cancelAnimationFrame(l),v!==void 0&&clearTimeout(v),s?.terminate(),s=void 0,i.remove())},x=z=>{if(c||!s||document.hidden)return;const A=t.clientWidth,S=t.clientHeight;if(A<1||S<1)return;const q=A/S,k=d?15e3:9e3,E=Math.min(196,Math.max(1,Math.round(Math.sqrt(k*q)))),P=Math.min(196,Math.max(1,Math.round(Math.sqrt(k/q)))),R=e.cameraBasis(),{sun:B,moon:U,weather:I}=e.frame,G={width:E,height:P,aspect:q,tanFov:Math.tan(e.camera.fov/2),eye:R.position,forward:R.forward,right:R.right,up:R.up,sun:B.direction,moon:U.direction,moonLight:U.illumination,cloud:I.cloud,humidity:I.humidity,sea:e.seaLevel,weights:e.terrain.weights,waves:I.waves.groups,elapsed:Math.max(0,(z-f)/1e3)};c=!0,m=z;const V={kind:"frame",frame:G};s.postMessage(V)},w=z=>{o||h||(z-m>=85&&x(z),n=requestAnimationFrame(w))};try{const z=i.transferControlToOffscreen();s=new Worker(new URL(""+new URL("first-light-worker-Sa_hPOSN.js",import.meta.url).href,import.meta.url),{type:"module",name:"kannmu-first-light"}),s.onerror=S=>{S.preventDefault(),p()},s.onmessageerror=p,s.onmessage=({data:S})=>{if(!(o||h)){if(S!=="rendered"){p();return}c=!1,!d&&(d=!0,i.style.opacity="1",l=requestAnimationFrame(()=>{l=requestAnimationFrame(()=>{!o&&!h&&a()})}))}},t.after(i);const A={kind:"init",target:z};s.postMessage(A,[z]),x(f),n=requestAnimationFrame(w)}catch{p()}return{finish:()=>{if(!(o||h)){if(!d||matchMedia("(prefers-reduced-motion: reduce)").matches){p();return}h=!0,cancelAnimationFrame(n),cancelAnimationFrame(l),i.style.transition="opacity 150ms ease-out",i.style.opacity="0",i.addEventListener("transitionend",p,{once:!0}),v=window.setTimeout(p,175)}},dispose:p}}const ue=`
struct Frame {
 eye: vec4f,       // xyz camera, w simulated seconds
 right: vec4f,     // xyz horizontal right, w viewport aspect
 up: vec4f,        // xyz camera up, w tan(vertical fov/2)
 forward: vec4f,   // xyz view direction, w dt in seconds
 prevEye: vec4f,   // xyz previous eye, w current positive eye depth below the local water surface
 prevRight: vec4f, prevUp: vec4f, prevForward: vec4f,
 sun: vec4f,       // xyz unit direction toward sun, w moon illuminated fraction
 moon: vec4f,      // xyz unit direction toward moon, w humidity [0,1]
 wind: vec4f,      // x,z horizontal wind in m/s (xy components), zw integrated advection in m
 weather: vec4f,   // coverage, convection, rain, wave-group envelope
 beds: vec4f,      // ocean, beach, pool, salt weights
 misc: vec4f,      // reef weight, mean sea-level metres, flash intensity [0,1], bolt segment count
 light: vec4f,     // lightning point xyz, w frame index modulo 65536
 view: vec4f,      // width,height,current detail (0..2), seed [0,1)
};
@group(0) @binding(0) var<uniform> f: Frame;
fn worldRay(uv:vec2f)->vec3f { let p=vec2f(2.*uv.x-1.,1.-2.*uv.y); return normalize(f.forward.xyz+f.up.w*(p.x*f.right.w*f.right.xyz+p.y*f.up.xyz)); }
fn worldClip(p:vec3f)->vec4f {let q=p-f.eye.xyz; let z=dot(q,f.forward.xyz);return vec4f(dot(q,f.right.xyz)/(f.up.w*f.right.w),dot(q,f.up.xyz)/f.up.w,0.08,z);}
fn prevUV(p:vec3f)->vec2f {let q=p-f.prevEye.xyz; let z=dot(q,f.prevForward.xyz); return vec2f(0.5)+vec2f(0.5,-0.5)*vec2f(dot(q,f.prevRight.xyz)/(f.prevRight.w*f.prevUp.w),dot(q,f.prevUp.xyz)/f.prevUp.w)/max(z,0.001);}
// Shared water optics. Every ray length passed to Beer–Lambert is in metres.
const waterExtinction = vec3f(0.385, 0.105, 0.048);
const waterScattering = vec3f(0.013, 0.065, 0.093);
const waterToAirIOR = 1.333;
fn waterEyeDepth()->f32 { return max(0., f.prevEye.w); }
fn waterBeer(extinction:vec3f, distance:f32)->vec3f { return exp(-extinction * max(0., distance)); }

// AgX's input compression and output transform, paired with the compact base
// sigmoid. The output is display-encoded sRGB (the canvas is not an sRGB attachment).
fn displayRGB(rad:vec3f)->vec3f {
  let day=smoothstep(-.19,.28,f.sun.y);
  let terrain=max(f.beds,vec4f(0.));
  let white=(terrain.z+terrain.w)/max(.00001,dot(terrain,vec4f(1.))+max(f.misc.x,0.));
  let cloud=smoothstep(.24,.91,clamp(f.weather.x*.82+f.weather.z*.28,0.,1.));
  let exposure=exp2(mix(3.55,.38,day)-.45*white+cloud*mix(.09,.27,day));
  let inset = mat3x3f(vec3f(0.842479,0.042328,0.042375),vec3f(0.078433,0.878468,0.078433),vec3f(0.079224,0.079166,0.879142));
  let outset = mat3x3f(vec3f(1.196880,-0.052897,-0.052972),vec3f(-0.098021,1.151904,-0.098043),vec3f(-0.099030,-0.098961,1.151073));
  let x = clamp((log2(max(inset * (rad * exposure), vec3f(1e-10))) + 12.47393) / 16.5, vec3f(0.), vec3f(1.));
  let curve = (((((15.5*x - 40.14)*x + 31.96)*x - 6.868)*x + 0.4298)*x + 0.1191)*x - 0.00232;
  return clamp(outset * curve, vec3f(0.), vec3f(1.));
}
`,kt=256,Tt=`
const SKY_PI = 3.141592654;
const SKY_TAU = 6.283185307;
const PLANET_R = 6360000.;
const AIR_TOP = 100000.;
const SUN_IRRADIANCE = vec3f(9.25, 8.32, 7.3);
const MOON_IRRADIANCE = vec3f(0.017, 0.024, 0.039);
const RAYLEIGH = vec3f(5.802, 13.558, 33.100)*1e-6;
const OZONE = vec3f(0.650, 1.881, 0.085)*1e-6;
const SHADOW_PERIOD = 32768.;
const SPEC_LAST_MIP = 5.;

fn skyUnit(x:f32)->f32 {return clamp(x,0.,1.);}
fn skyEyeHeight()->f32 {return clamp(f.eye.y-f.misc.y,0.5,AIR_TOP-1.);}
fn skyPlanetHeight(h:f32, mu:f32, t:f32)->f32 {
  let r = PLANET_R+h;
  let d = t*(t+2.*r*mu);
  return h+d/(sqrt(max(r*r+d,1.))+r);
}
fn skyGroundDistance(h:f32, mu:f32)->f32 {
  let r = PLANET_R+h;
  let c = h*(2.*PLANET_R+h);
  let b = r*mu;
  let d = b*b-c;
  if (b>=0. || d<0.) {return -1.;}
  return c/max(-b+sqrt(d),0.00001);
}
fn skyTopDistance(h:f32, mu:f32)->f32 {
  let b = (PLANET_R+h)*mu;
  let k = (AIR_TOP-h)*(2.*PLANET_R+h+AIR_TOP);
  let d = sqrt(max(b*b+k,0.));
  if (b>0.) {return k/max(b+d,0.001);}
  return -b+d;
}
fn skyMedium(h:f32)->vec3f {
  return vec3f(exp(-max(h,0.)/8000.), exp(-max(h,0.)/1200.), max(0.,1.-abs(h-25000.)/15000.));
}
fn skyExtinction(d:vec3f)->vec3f {return RAYLEIGH*d.x + vec3f(4.44e-6)*d.y + OZONE*d.z;}
fn skyScatter(d:vec3f)->vec3f {return RAYLEIGH*d.x + vec3f(3.996e-6)*d.y;}
fn skyHG(c:f32,g:f32)->f32 {
  let q = max(1.+g*g-2.*g*c,0.00001);
  return (1.-g*g)/(4.*SKY_PI*q*sqrt(q));
}
fn skyPhaseScatter(d:vec3f,c:f32)->vec3f {
  return RAYLEIGH*d.x*(3./(16.*SKY_PI))*(1.+c*c)+vec3f(3.996e-6)*d.y*skyHG(c,0.77);
}
fn airUpDirection(mu:f32,phi:f32)->vec3f {
  let r = sqrt(max(1.-mu*mu,0.));
  return vec3f(cos(phi)*r,mu,sin(phi)*r);
}
fn airMapDirection(d:vec3f)->vec2f {
  return vec2f(atan2(d.z,d.x+1e-20)/SKY_TAU+0.5, select(0.5-0.5*sqrt(min(abs(d.y),1.)),max(0.5+0.5/120.,0.5+0.5*sqrt(max(d.y,0.))),d.y>=0.));
}
fn airDirection(uv:vec2f)->vec3f {
  let y=uv.y*2.-1.;
  return airUpDirection(sign(y)*y*y, (uv.x-0.5)*SKY_TAU);
}
// Optical-depth coordinates follow the atmospheric path length, preserving the narrow horizon.
fn airTransUV(h:f32,mu:f32)->vec2f {
  let rho = sqrt(max(h*(2.*PLANET_R+h),0.));
  let cap = sqrt(AIR_TOP*(2.*PLANET_R+AIR_TOP));
  let d = skyTopDistance(h,mu);
  return clamp(vec2f((d-(AIR_TOP-h))/max(cap+rho-(AIR_TOP-h),1.),rho/cap),vec2f(0.),vec2f(1.));
}
fn airReadTrans(tex:texture_2d<f32>,s:sampler,hIn:f32,mu:f32)->vec3f {
  let h=clamp(hIn,0.,AIR_TOP-1.);
  if (skyGroundDistance(h,mu)>=0.) {return vec3f(0.);}
  return textureSampleLevel(tex,s,airTransUV(h,mu),0.).rgb;
}
fn skyMultipleUV(h:f32,mu:f32)->vec2f {
  return vec2f(mu*0.5+0.5,sqrt(skyUnit(h/AIR_TOP)));
}
fn skyLightFalloff(world:vec3f)->vec3f {
  let delta = (world-f.light.xyz)/420.;
  return vec3f(0.61,0.73,1.0)*f.misc.z*7./(1.+dot(delta,delta));
}
fn skyBasis(n:vec3f)->mat3x3f {
  let a = normalize(cross(select(vec3f(0.,1.,0.),vec3f(1.,0.,0.),abs(n.y)>0.98),n));
  return mat3x3f(a,cross(n,a),n);
}
fn skyHash(v:u32)->u32 {
  var x = (v ^ (v>>16u))*0x7feb352du;
  x = (x ^ (x>>15u))*0x846ca68bu;
  return x ^ (x>>16u);
}
fn skyRand(v:u32)->f32 {return f32(skyHash(v)>>8u)*(1./16777216.);}
`;function Gr(t=2){return Tt+`
@group(${t}) @binding(0) var skyLookupSampler:sampler;
@group(${t}) @binding(1) var skyTransTexture:texture_2d<f32>;
@group(${t}) @binding(2) var skyViewTexture:texture_2d<f32>;
@group(${t}) @binding(3) var skyShadowTexture:texture_2d<f32>;
@group(${t}) @binding(4) var skyDiffuseTexture:texture_2d<f32>;
@group(${t}) @binding(5) var skySpecularTexture:texture_2d<f32>;
@group(${t}) @binding(6) var skyShadowSampler:sampler;
@group(${t}) @binding(7) var skyCloudView:texture_2d<f32>;
fn skyTransmittance(height:f32, mu:f32)->vec3f {
  // The shared sampler wraps azimuth; optical x must stay strictly inside its lookup edges.
  let h=clamp(height,0.,AIR_TOP-1.);
  if (skyGroundDistance(h,mu)>=0.) {return vec3f(0.);}
  let halfPixel=0.5/vec2f(textureDimensions(skyTransTexture));
  return textureSampleLevel(skyTransTexture,skyLookupSampler,clamp(airTransUV(h,mu),halfPixel,1.-halfPixel),0.).rgb;
}
fn skyRadiance(dir:vec3f)->vec3f {
  return textureSampleLevel(skyViewTexture,skyLookupSampler,airMapDirection(dir),0.).rgb;
}
fn skyCloudShadow(world:vec3f)->f32 {
  return textureSampleLevel(skyShadowTexture,skyShadowSampler,world.xz/SHADOW_PERIOD,0.).r;
}
fn skyDiffuse(normal:vec3f)->vec3f {
  return textureSampleLevel(skyDiffuseTexture,skyLookupSampler,airMapDirection(normal),0.).rgb;
}
fn skySpecular(direction:vec3f,roughness:f32)->vec3f {
  return textureSampleLevel(skySpecularTexture,skyLookupSampler,airMapDirection(direction),skyUnit(roughness)*SPEC_LAST_MIP).rgb;
}
fn sharpEnvironment(dir:vec3f,r:f32)->vec3f {
 let z=dot(dir,f.forward.xyz);let uv=vec2f(.5)+vec2f(.5,-.5)*vec2f(dot(dir,f.right.xyz)/f.right.w,dot(dir,f.up.xyz))/(max(.001,z)*f.up.w);
 let env=skySpecular(dir,r);if(z<=0.||any(uv<vec2f(0.))||any(uv>vec2f(1.))){return env;}
 let c=textureSampleLevel(skyCloudView,skyLookupSampler,uv,0.);let edge=min(uv,1.-uv);
 return mix(env,skyRadiance(dir)*(1.-c.a)+c.rgb,smoothstep(0.,.04,min(edge.x,edge.y))*(1.-smoothstep(.15,.43,r)));
}
fn skySunIrradiance(world:vec3f)->vec3f {
  return SUN_IRRADIANCE*skyTransmittance(max(world.y-f.misc.y,0.05),f.sun.y);
}
fn skyMoonIrradiance(world:vec3f)->vec3f {
  return MOON_IRRADIANCE*f.sun.w*skyTransmittance(max(world.y-f.misc.y,0.05),f.moon.y);
}
fn skyLightningIrradiance(world:vec3f)->vec3f {return skyLightFalloff(world);}
`}const Wa=Gr(),Wr=Tt+`
@group(1) @binding(0) var airOutput:texture_storage_2d<rgba16float,write>;
@group(1) @binding(1) var airClamp:sampler;
@group(1) @binding(2) var airTrans:texture_2d<f32>;
@group(1) @binding(3) var airMultiple:texture_2d<f32>;

@compute @workgroup_size(8,8)
fn bakeTrans(@builtin(global_invocation_id) id:vec3u) {
  let size=textureDimensions(airOutput);
  if (any(id.xy>=size)) {return;}
  let uv=(vec2f(id.xy)+0.5)/vec2f(size);
  let cap=sqrt(AIR_TOP*(2.*PLANET_R+AIR_TOP));
  let rho=cap*uv.y;
  let h=rho*rho/(sqrt(PLANET_R*PLANET_R+rho*rho)+PLANET_R);
  let path=mix(AIR_TOP-h,rho+cap,uv.x);
  let mu=clamp(((AIR_TOP-h)*(2.*PLANET_R+AIR_TOP+h)-path*path)/(2.*(PLANET_R+h)*max(path,0.001)),-1.,1.);
  var opticalDepth=vec3f(0.);
  for (var i=0u;i<48u;i++) {
    let a=f32(i)/48.; let b=f32(i+1u)/48.;
    let d0=a*a*path; let d1=b*b*path;
    opticalDepth+=skyExtinction(skyMedium(skyPlanetHeight(h,mu,(d0+d1)*0.5)))*(d1-d0);
  }
  textureStore(airOutput,id.xy,vec4f(exp(-opticalDepth),1.));
}

@compute @workgroup_size(8,8)
fn bakeMultiple(@builtin(global_invocation_id) id:vec3u) {
  let size=textureDimensions(airOutput);
  if (any(id.xy>=size)) {return;}
  let uv=(vec2f(id.xy)+0.5)/vec2f(size);
  let h=uv.y*uv.y*AIR_TOP;
  let sun=airUpDirection(uv.x*2.-1.,0.);
  var firstScattering=vec3f(0.);
  var retained=vec3f(0.);
  // Equal-area sphere quadrature. Compute the first term and the energy retained per further order.
  for (var i=0u;i<32u;i++) {
    let ray=airUpDirection((f32(i)+0.5)/16.-1.,f32(i)*2.39996323);
    let groundDist=skyGroundDistance(h,ray.y);
    let path=select(skyTopDistance(h,ray.y),groundDist,groundDist>=0.);
    let ds=path/16.;
    var trans=vec3f(1.);
    var single=vec3f(0.);
    var local=vec3f(0.);
    for (var j=0u;j<16u;j++) {
      let t=(f32(j)+0.5)*ds;
      let hh=skyPlanetHeight(h,ray.y,t);
      let mu=((PLANET_R+h)*sun.y+t*dot(ray,sun))/(PLANET_R+hh);
      let d=skyMedium(hh);
      let ext=max(skyExtinction(d),vec3f(1e-12));
      let integral=(1.-exp(-ext*ds))/ext;
      single+=trans*integral*skyPhaseScatter(d,dot(ray,sun))*airReadTrans(airTrans,airClamp,hh,mu);
      local+=trans*integral*skyScatter(d);
      trans*=exp(-ext*ds);
    }
    if (groundDist>=0.) {
      let ndl=((PLANET_R+h)*sun.y+path*dot(ray,sun))/PLANET_R;
      single+=trans*0.19*max(ndl,0.)/SKY_PI*airReadTrans(airTrans,airClamp,0.,ndl);
    }
    firstScattering+=single;
    retained+=local;
  }
  textureStore(airOutput,id.xy,vec4f((firstScattering/32.)/max(1.-retained/32.,vec3f(0.14)),1.));
}

@compute @workgroup_size(8,8)
fn bakeSky(@builtin(global_invocation_id) id:vec3u) {
  let size=textureDimensions(airOutput);
  if (any(id.xy>=size)) {return;}
  let ray=airDirection((vec2f(id.xy)+0.5)/vec2f(size));
  let h=skyEyeHeight();
  let groundDist=skyGroundDistance(h,ray.y);
  let path=select(skyTopDistance(h,ray.y),groundDist,groundDist>=0.);
  let day=f.sun.xyz;
  let night=f.moon.xyz;
  let dayCos=dot(day,ray);
  let nightCos=dot(night,ray);
  var light=vec3f(0.);
  var trans=vec3f(1.);
  for (var i=0u;i<32u;i++) {
    let a=f32(i)/32.; let b=f32(i+1u)/32.;
    let t0=a*a*path; let t1=b*b*path; let t=(t0+t1)*0.5;
    let hh=skyPlanetHeight(h,ray.y,t);
    let muDay=((PLANET_R+h)*day.y+t*dayCos)/(PLANET_R+hh);
    let muNight=((PLANET_R+h)*night.y+t*nightCos)/(PLANET_R+hh);
    let d=skyMedium(hh);
    let ext=max(skyExtinction(d),vec3f(1e-12));
    let layer=exp(-ext*(t1-t0));
    let multi=textureSampleLevel(airMultiple,airClamp,skyMultipleUV(hh,muDay),0.).rgb;
    let solar=SUN_IRRADIANCE*(airReadTrans(airTrans,airClamp,hh,muDay)*skyPhaseScatter(d,dayCos)+multi*skyScatter(d));
    let lunar=MOON_IRRADIANCE*f.sun.w*(airReadTrans(airTrans,airClamp,hh,muNight)*skyPhaseScatter(d,nightCos));
    light+=trans*(1.-layer)/ext*(solar+lunar);
    trans*=layer;
  }
  let dark = 1.-smoothstep(-0.2,-0.05,day.y);
  light+=vec3f(0.00014,0.00030,0.00062)*(0.18+0.82*dark);
  if (groundDist>=0.) {
    let mu=((PLANET_R+h)*day.y+path*dayCos)/PLANET_R;
    let diffuse=textureSampleLevel(airMultiple,airClamp,skyMultipleUV(0.,mu),0.).rgb;
    light+=trans*(vec3f(0.041,0.053,0.059)*SUN_IRRADIANCE*(max(mu,0.)/SKY_PI*airReadTrans(airTrans,airClamp,0.,mu)+diffuse));
  }
  textureStore(airOutput,id.xy,vec4f(light,1.));
}
`,it=96,Wt=8,$r=600,Hr=`
@group(0) @binding(0) var noiseOut:texture_storage_3d<rgba8unorm,write>;
@group(0) @binding(1) var<uniform> noiseSlab: vec4u; // absolute Z origin and slab depth
fn noiseHash(p:vec3i,period:i32,salt:u32)->u32 {
  let q=vec3u((p%vec3i(period)+vec3i(period))%vec3i(period));
  var x=(q.x*0x85ebca6bu) ^ (q.y*0xc2b2ae35u) ^ (q.z*0x27d4eb2fu) ^ salt;
  x=(x^(x>>16u))*0x7feb352du; x=(x^(x>>15u))*0x846ca68bu;
  return x^(x>>16u);
}
fn noiseGradient(p:vec3i, d:vec3f, period:i32,salt:u32)->f32 {
  let bits=noiseHash(p,period,salt)&15u;
  let u=select(d.y,d.x,bits<8u);
  let v=select(select(d.z,d.x,bits==12u||bits==14u),d.y,bits<4u);
  return select(-u,u,(bits&1u)==0u)+select(-v,v,(bits&2u)==0u);
}
fn perlin(p:vec3f,period:i32,salt:u32)->f32 {
  let q=p*f32(period); let cell=vec3i(floor(q)); let d=fract(q);
  let v=d*d*d*(d*(d*6.-15.)+10.);
  var z=vec2f(0.);
  for(var k=0;k<2;k++) {
    var y=vec2f(0.);
    for(var j=0;j<2;j++) {
      let a=vec3i(0,j,k); let b=vec3i(1,j,k);
      y[j]=mix(noiseGradient(cell+a,d-vec3f(a),period,salt),noiseGradient(cell+b,d-vec3f(b),period,salt),v.x);
    }
    z[k]=mix(y.x,y.y,v.y);
  }
  return mix(z.x,z.y,v.z);
}
fn worley(p:vec3f,period:i32,salt:u32)->f32 {
  let q=p*f32(period); let cell=vec3i(floor(q)); let d=fract(q);
  var dist=3.;
  for(var k=-1;k<=1;k++){for(var j=-1;j<=1;j++){for(var i=-1;i<=1;i++){
    let o=vec3i(i,j,k); let bits=noiseHash(cell+o,period,salt);
    let rp=(vec3f(vec3u(bits,bits>>10u,bits>>20u)&vec3u(1023u))+0.5)/1024.;
    let delta=vec3f(o)+rp-d;
    dist=min(dist,dot(delta,delta));
  }}}
  return 1.-clamp(sqrt(dist)*0.82,0.,1.);
}
fn noiseCoordinate(id:vec3u)->vec3f {return (vec3f(id)+0.5)/vec3f(textureDimensions(noiseOut));}
@compute @workgroup_size(4,4,4)
fn bakeBase(@builtin(global_invocation_id) local:vec3u){
  if(local.z>=noiseSlab.y){return;}
  let id=vec3u(local.xy,local.z+noiseSlab.x);
  if(any(id>=textureDimensions(noiseOut))){return;}
  let p=noiseCoordinate(id);
  let w=vec3f(worley(p,4,811u),worley(p,8,1217u),worley(p,16,1679u));
  let a=0.5+0.69*perlin(p,4,601u)+0.23*perlin(p,8,704u)+0.08*perlin(p,16,701u);
  textureStore(noiseOut,id,clamp(vec4f((a+1.-dot(w,vec3f(.625,.25,.125)))/(2.-dot(w,vec3f(.625,.25,.125))),w),vec4f(0.),vec4f(1.)));
}
@compute @workgroup_size(4,4,4)
fn bakeDetail(@builtin(global_invocation_id) id:vec3u){
  if(any(id>=textureDimensions(noiseOut))){return;}
  let p=noiseCoordinate(id);
  let w=vec3f(worley(p,6,3001u),worley(p,12,3079u),worley(p,18,3761u));
  textureStore(noiseOut,id,vec4f(w,clamp(0.5+0.65*perlin(p,6,3907u),0.,1.)));
}
fn potential(p:vec3f)->vec3f {
  return vec3f(perlin(p,4,5113u),perlin(p,4,6043u),perlin(p,4,7121u));
}
@compute @workgroup_size(4,4,4)
fn bakeCurl(@builtin(global_invocation_id) id:vec3u){
  if(any(id>=textureDimensions(noiseOut))){return;}
  let p=noiseCoordinate(id);
  let dx=potential(p+vec3f(0.015625,0.,0.))-potential(p-vec3f(0.015625,0.,0.));
  let dy=potential(p+vec3f(0.,0.015625,0.))-potential(p-vec3f(0.,0.015625,0.));
  let dz=potential(p+vec3f(0.,0.,0.015625))-potential(p-vec3f(0.,0.,0.015625));
  let curl=vec3f(dy.z-dz.y,dz.x-dx.z,dx.y-dy.x);
  textureStore(noiseOut,id,vec4f(clamp(0.5+0.95*curl,vec3f(0.),vec3f(1.)),1.));
}
`,$a=`
fn skyWaterRay(ray:vec3f)->vec4f {
  let sinAir2=dot(ray.xz,ray.xz)*waterToAirIOR*waterToAirIOR;
  if(ray.y<=0.||sinAir2>=1.){return vec4f(0.,1.,0.,0.);}
  let cosAir=sqrt(1.-sinAir2);
  let nCos=waterToAirIOR*ray.y;
  let nAir=waterToAirIOR*cosAir;
  let rs=(nCos-cosAir)/(nCos+cosAir);
  let rp=(ray.y-nAir)/(ray.y+nAir);
  let transmission=1.-0.5*(rs*rs+rp*rp);
  return vec4f(ray.x*waterToAirIOR,cosAir,ray.z*waterToAirIOR,transmission);
}
fn skyWeatherOrigin(ray:vec3f)->vec3f {
  return f.eye.xyz+ray*(waterEyeDepth()/max(ray.y,.12));
}
`,Vr=Tt+$a+`
@group(1) @binding(0) var cloudBase:texture_3d<f32>;
@group(1) @binding(1) var cloudFine:texture_3d<f32>;
@group(1) @binding(2) var cloudCurl:texture_3d<f32>;
@group(1) @binding(3) var cloudRepeat:sampler;
@group(1) @binding(4) var cloudSky:texture_2d<f32>;
@group(1) @binding(5) var cloudTrans:texture_2d<f32>;
@group(1) @binding(6) var cloudLookup:sampler;
@group(1) @binding(7) var cloudOut:texture_storage_2d<rgba16float,write>;
@group(1) @binding(8) var depthOut:texture_storage_2d<rgba16float,write>;
@group(1) @binding(9) var shadowOut:texture_storage_2d<rgba16float,write>;
@group(1) @binding(10) var environmentOut:texture_storage_2d<rgba16float,write>;
@group(1) @binding(11) var<uniform> cloudBakeFade:vec4f;

fn cloudFloor()->f32 {return f.misc.y+mix(1450.,870.,max(f.weather.y,f.weather.z));}
fn cloudCeiling()->f32 {return f.misc.y+mix(2690.,4670.,f.weather.y);}
fn cloudSlab(origin:vec3f,ray:vec3f,bottom:f32,top:f32,limit:f32)->vec2f {
  if(abs(ray.y)<1e-5){
    if(origin.y>=bottom&&origin.y<=top){return vec2f(0.,limit);}
    return vec2f(0.);
  }
  let a=(bottom-origin.y)/ray.y; let b=(top-origin.y)/ray.y;
  return vec2f(max(min(a,b),0.),min(max(a,b),limit));
}
fn weatherMoisture(xz:vec2f)->f32 {
  let st=(xz-f.wind.zw)/SHADOW_PERIOD;
  let weather=textureSampleLevel(cloudBase,cloudRepeat,vec3f(st.x+f.view.w,0.41,st.y+0.23),0.);
  return 0.78*weather.r+0.22*weather.g;
}
fn cloudDensity(world:vec3f, detailed:bool)->f32 {
  if(cloudBakeFade.x<=0.){return 0.;}
  let k=(world.y-cloudFloor())/(cloudCeiling()-cloudFloor());
  if(k<=0.||k>=1.||f.weather.x<0.015){return 0.;}
  let moisture=weatherMoisture(world.xz);
  let localCover=skyUnit(1.48*f.weather.x+1.35*(moisture-0.48));
  if(localCover<0.08){return 0.;}
  let st=(world-vec3f(f.wind.z,0.,f.wind.w))/SHADOW_PERIOD;
  var p=vec3f(st.x,st.y*0.88,st.z)*8.+vec3f(f.view.w,0.13,0.21);
  if(detailed){
    let curl=textureSampleLevel(cloudCurl,cloudRepeat,p*2.,0.).rgb-0.5;
    p+=0.12*curl*vec3f(1.,0.46,1.);
  }
  let base=textureSampleLevel(cloudBase,cloudRepeat,p,0.);
  let worley=dot(base.gba,vec3f(0.57,0.29,0.14));
  // The footprint of a convective cell is coherent through the column. Its
  // lifted lobes narrow with altitude; unlike multiplying opacity by a bell,
  // this moves an actual isosurface and keeps a distinct illuminated rim.
  let column=textureSampleLevel(cloudBase,cloudRepeat,vec3f(p.x,.43,p.z)*.73,0.).r;
  let turret=skyUnit((column-.48)*2.8+.35*localCover);
  let top=.26+.70*turret;
  let boundary=.62+.24*(1.-localCover)+.28*smoothstep(.13,top,k)+.24*(1.-smoothstep(.012,.09,k));
  var mass=base.r+.34*(worley-.48)+.18*(column-.58)-boundary;
  if(detailed && mass>-.16){let fine=textureSampleLevel(cloudFine,cloudRepeat,p*6.,0.);
    mass+=.24*(dot(fine.rgb,vec3f(.60,.28,.12))-.49)+.11*(textureSampleLevel(cloudBase,cloudRepeat,p*2.7+.23,0.).r-.64);}
  // Heavier, lower precipitation base under a convective cell; never a flat horizon mask.
  let shelf=smoothstep(.22,.80,max(f.weather.y,f.weather.z*.82))*(1.-smoothstep(.055,.23,k));
  mass+=shelf*.21*smoothstep(.36,.66,moisture)*smoothstep(.16,.68,localCover);
  return cloudBakeFade.x*smoothstep(-.045,.085,mass)*smoothstep(0.,.04,k)*(1.-smoothstep(top,top+.10,k))*mix(.0072,.013,f.weather.y);
}
fn cloudAirTrans(h:f32,mu:f32)->vec3f {
  let hh=clamp(h,0.,AIR_TOP-1.);
  if(skyGroundDistance(hh,mu)>=0.){return vec3f(0.);}
  let pixel=0.5/vec2f(textureDimensions(cloudTrans));
  return textureSampleLevel(cloudTrans,cloudLookup,clamp(airTransUV(hh,mu),pixel,1.-pixel),0.).rgb;
}
fn clearSky(dir:vec3f)->vec3f {return textureSampleLevel(cloudSky,cloudLookup,airMapDirection(dir),0.).rgb;}
fn cloudAerial(t:f32)->f32 {return exp(-t*mix(0.000022,0.000082,f.moon.w));}
fn lightOpticalDepth(p:vec3f,dir:vec3f,count:u32)->f32 {
  var tau=0.;var t=0.;var ds=37.;
  for(var i=0u;i<count;i++){tau+=ds*cloudDensity(p+dir*(t+.5*ds),i<2u);t+=ds;ds*=2.38;}
  return tau;
}
fn cloudPhase(c:f32)->f32 {
  return 0.82*skyHG(c,0.67)+0.18*skyHG(c,-0.28);
}
fn beerPowder(tau:f32, theta:f32)->f32 {
  let beer=exp(-tau);
  let powder=1.-exp(-2.*tau);
  return beer*(1.+mix(0.22,0.87,skyUnit(0.5+0.5*theta))*powder)+0.22*exp(-tau*0.42)+0.08*exp(-tau*0.17);
}

struct MediumResult {
  radiance:vec3f, trans:f32, centroid:f32, entry:f32, exit:f32,
};
fn marchCloud(origin:vec3f, ray:vec3f, ambient:vec3f, haze:vec3f, steps:u32, sunSteps:u32,jitter:f32,detailed:bool)->MediumResult {
  var result=MediumResult(vec3f(0.),1.,0.,0.,0.);
  if(cloudBakeFade.x<=0.){return result;}
  var limit=46000.;
  if(ray.y< -0.0001){limit=min(limit,max(origin.y-f.misc.y,0.)/(-ray.y));}
  let slab=cloudSlab(origin,ray,cloudFloor(),cloudCeiling(),limit);
  if(slab.y<=slab.x||f.weather.x<0.015){return result;}
  let start=slab.x; let ds=(slab.y-start)/f32(steps);
  let day=f.sun.xyz;
  let moon=f.moon.xyz;
  let mid=(cloudFloor()+cloudCeiling())*0.5-f.misc.y;
  let solar=SUN_IRRADIANCE*cloudAirTrans(mid,day.y)*min(.48,cloudPhase(dot(day,ray)));
  let lunar=MOON_IRRADIANCE*f.sun.w*cloudAirTrans(mid,moon.y)*cloudPhase(dot(moon,ray));
  let useSun=max(solar.r,max(solar.g,solar.b))>0.0001;
  var sumDistance=0.;
  for(var i=0u;i<steps;i++){
    let t=start+(f32(i)+jitter)*ds;
    let p=origin+ray*t;
    let sigma=cloudDensity(p,detailed);
    if(sigma>0.000002){
      let layer=exp(-sigma*ds);
      let delta=result.trans*(1.-layer);
      let optical= max(sigma*100.,0.);
      var source=ambient*(0.37+0.89*skyUnit((p.y-cloudFloor())/(cloudCeiling()-cloudFloor())))+lunar*0.6;
      if(useSun){
        let tau=lightOpticalDepth(p,day,sunSteps);
        source+=solar*.90*beerPowder(tau+optical,dot(day,ray));
      }
      let height=(p.y-cloudFloor())/(cloudCeiling()-cloudFloor());
      let lead=smoothstep(.22,.82,f.weather.y+.28*f.weather.z)*(1.-smoothstep(.045,.42,height));
      let luminance=dot(source,vec3f(.2126,.7152,.0722));
      source=mix(source,luminance*vec3f(.78,.83,.88)*.45,lead);
      if(detailed&&f.misc.z>0.0001){
        let toBolt=f.light.xyz-p;
        let distance=length(toBolt);
        let lightDirection=toBolt/max(distance,1.);
        let block=(sigma*.45+cloudDensity(p+toBolt*0.37,false)+cloudDensity(p+toBolt*.72,false))*distance*.34;
        let baseGlow=(1.-smoothstep(.04,.31,height))*exp(-length(toBolt.xz)/590.);
        let scatter=.11+.43*cloudPhase(dot(lightDirection,ray));
        source+=skyLightFalloff(p)*scatter*(.76*exp(-block*.72)+baseGlow*.40*exp(-block*.15));
      }
      source=mix(haze,source,cloudAerial(t));
      result.radiance+=source*delta;
      if(result.exit==0.){result.entry=max(start+f32(i)*ds,0.001);}
      result.exit=start+f32(i+1u)*ds;
      sumDistance+=t*delta;
      result.trans*=layer;
      if(result.trans<0.007){break;}
    }
  }
  result.centroid=sumDistance/max(1.-result.trans,0.00001);
  return result;
}

fn rainShaft(p:vec3f)->f32 {
  // Wind shear tilts each precipitating column; the same advected field drives its parent cloud.
  let stem=p.xz-f.wind.xy*((p.y-cloudFloor())/38.);
  let weather=weatherMoisture(stem);
  let bands=textureSampleLevel(cloudFine,cloudRepeat,vec3f(stem.x*11./SHADOW_PERIOD,0.40,stem.y*11./SHADOW_PERIOD),0.).r;
  return smoothstep(0.36,0.70,weather+0.45*f.weather.z-0.15)*smoothstep(0.16,0.66,bands);
}
fn marchRain(origin:vec3f,ray:vec3f,ambient:vec3f,haze:vec3f,jitter:f32,flash:bool)->MediumResult {
  var result=MediumResult(vec3f(0.),1.,0.,0.,0.);
  if(f.weather.z<0.018||cloudBakeFade.x<=0.){return result;}
  let slab=cloudSlab(origin,ray,f.misc.y,cloudFloor(),16000.);
  if(slab.y<=slab.x){return result;}
  let ds=(slab.y-slab.x)/14.;
  let solar=SUN_IRRADIANCE*cloudAirTrans(300.,f.sun.y)*cloudPhase(dot(ray,f.sun.xyz))*0.075;
  var sumDistance=0.;
  for(var i=0u;i<14u;i++){
    let t=slab.x+(f32(i)+jitter)*ds;
    let p=origin+ray*t;
    let sigma=rainShaft(p)*f.weather.z*f.weather.z*0.00058*cloudBakeFade.x;
    let layer=exp(-sigma*ds);
    let delta=result.trans*(1.-layer);
    let light=ambient*0.46+solar+select(vec3f(0.),skyLightFalloff(p)*0.08,flash);
    result.radiance+=mix(haze,light,cloudAerial(t))*delta;
    sumDistance+=t*delta;
    result.trans*=layer;
  }
  result.centroid=sumDistance/max(1.-result.trans,0.00001);
  result.entry=slab.x; result.exit=slab.y;
  return result;
}

@compute @workgroup_size(8,8)
fn marchWeather(@builtin(global_invocation_id) id:vec3u) {
  let size=textureDimensions(cloudOut);
  if(any(id.xy>=size)){return;}
  let uv=(vec2f(id.xy)+0.5)/vec2f(size);
  let cameraRay=worldRay(uv);
  var ray=cameraRay;
  var origin=f.eye.xyz;
  if(waterEyeDepth()>0.){
    let window=skyWaterRay(cameraRay);
    if(window.w<=0.){
      textureStore(cloudOut,id.xy,vec4f(0.));
      textureStore(depthOut,id.xy,vec4f(0.));
      return;
    }
    ray=window.xyz;
    origin=skyWeatherOrigin(cameraRay);
  }
  let random=skyRand(id.x+id.y*4099u+u32(f.light.w)*104729u);
  let jitter=0.16+0.68*random;
  let steps=select(select(24u,48u,f.view.z>=1.),60u,f.view.z>=2.);
  let sunSteps=select(5u,6u,f.view.z>=2.);
  let haze=clearSky(ray);
  let ambient=clearSky(vec3f(0.,1.,0.))*1.18+vec3f(0.00020,0.00045,0.0009);
  let cloud=marchCloud(origin,ray,ambient,haze,steps,sunSteps,jitter,true);
  let rain=marchRain(origin,ray,ambient,haze,1.-jitter,true);
  let rainFirst=f.eye.y<cloudFloor()||ray.y>0.;
  let rgb=select(cloud.radiance+cloud.trans*rain.radiance,rain.radiance+rain.trans*cloud.radiance,rainFirst);
  let alpha=1.-rain.trans*cloud.trans;
  let wc=(1.-cloud.trans)*select(1.,rain.trans,rainFirst);
  let wr=(1.-rain.trans)*select(cloud.trans,1.,rainFirst);
  let d=(cloud.centroid*wc+rain.centroid*wr)/max(wc+wr,0.00001);
  textureStore(cloudOut,id.xy,vec4f(rgb,alpha));
  textureStore(depthOut,id.xy,vec4f(d,cloud.entry,cloud.exit,-log(max(cloud.trans,0.001)))*vec4f(0.001,0.001,0.001,1.));
}

@compute @workgroup_size(8,8)
fn bakeShadow(@builtin(global_invocation_id) id:vec3u) {
  let size=textureDimensions(shadowOut);
  if(any(id.xy>=size)){return;}
  let xz=(vec2f(id.xy)+0.5)/vec2f(size)*SHADOW_PERIOD;
  var mask=1.;
  if(f.sun.y>0.008&&f.weather.x>0.015){
    let p=vec3f(xz.x,f.misc.y,xz.y);
    let start=(cloudFloor()-p.y)/f.sun.y;
    let top=(cloudCeiling()-p.y)/f.sun.y;
    let ds=min(top-start,16000.)/12.;
    var tau=0.;
    for(var i=0u;i<12u;i++){
      let q=p+f.sun.xyz*(start+(f32(i)+0.5)*ds);
      tau+=cloudDensity(q,true)*ds;
    }
    mask=exp(-tau);
  }
  textureStore(shadowOut,id.xy,vec4f(mask,mask,mask,1.));
}

@compute @workgroup_size(8,8)
fn bakeEnvironment(@builtin(global_invocation_id) id:vec3u) {
  let size=textureDimensions(environmentOut);
  if(any(id.xy>=size)){return;}
  let ray=airDirection((vec2f(id.xy)+0.5)/vec2f(size));
  let haze=clearSky(ray);
  let ambient=clearSky(vec3f(0.,1.,0.))*1.18+vec3f(0.00020,0.00045,0.0009);
  let cloud=marchCloud(f.eye.xyz,ray,ambient,haze,14u,3u,0.5,false);
  let rain=marchRain(f.eye.xyz,ray,ambient,haze,0.5,false);
  let rainFirst=f.eye.y<cloudFloor()||ray.y>0.;
  let rgb=select(cloud.radiance+cloud.trans*rain.radiance,rain.radiance+rain.trans*cloud.radiance,rainFirst);
  textureStore(environmentOut,id.xy,vec4f(rgb+cloud.trans*rain.trans*haze,1.));
}
`,jr=`
@group(1) @binding(0) var currentCloud:texture_2d<f32>;
@group(1) @binding(1) var currentDepth:texture_2d<f32>;
@group(1) @binding(2) var previousCloud:texture_2d<f32>;
@group(1) @binding(3) var previousDepth:texture_2d<f32>;
@group(1) @binding(4) var historySampler:sampler;
@group(1) @binding(5) var resolvedCloud:texture_storage_2d<rgba16float,write>;
@group(1) @binding(6) var resolvedDepth:texture_storage_2d<rgba16float,write>;
@group(1) @binding(7) var<uniform> historyState:vec4u;

@compute @workgroup_size(8,8)
fn reprojectWeather(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(resolvedCloud);
  if(any(id.xy>=size)){return;}
  let pixel=vec2i(id.xy);
  let uv=(vec2f(id.xy)+0.5)/vec2f(size);
  let now=textureLoad(currentCloud,pixel,0);
  let depth=textureLoad(currentDepth,pixel,0);
  let wind=f.wind.xy*clamp(f.forward.w,0.,0.20);
  let representative=f.eye.xyz+worldRay(uv)*depth.x*1000.-vec3f(wind.x,0.,wind.y);
  let pUV=prevUV(representative);
  let prevRay=representative-f.prevEye.xyz;
  let inBounds=all(pUV>=0.5/vec2f(size))&&all(pUV<=1.-0.5/vec2f(size));
  var mixed=now;
  if(historyState.x!=0u&&depth.x>0.001&&inBounds&&dot(prevRay,f.prevForward.xyz)>0.01&&f.misc.w<0.5&&f.forward.w<0.21&&waterEyeDepth()<=0.&&f.prevEye.y>=f.misc.y){
    let prev=textureSampleLevel(previousCloud,historySampler,pUV,0.);
    let dPrev=textureLoad(previousDepth,vec2i(pUV*vec2f(size)),0).x;
    let predictedDistance=0.001*length(prevRay);
    let disocclusion=1.-smoothstep(max(0.09,0.09*depth.x),max(0.26,0.22*depth.x),abs(dPrev-predictedDistance));
    if(disocclusion>0.&&dPrev>0.001){
      var lo=now; var hi=now;
      for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
        let neighbor=textureLoad(currentCloud,clamp(pixel+vec2i(x,y),vec2i(0),vec2i(size)-1),0);
        lo=min(lo,neighbor); hi=max(hi,neighbor);
      }}
      let velocity=length((uv-pUV)*vec2f(size));
      let confidence=disocclusion*(1.-smoothstep(0.10,0.40,abs(prev.a-now.a)));
      let historyWeight=confidence*mix(0.91,0.65,smoothstep(1.,18.,velocity))*(1.-0.23*f.weather.z);
      mixed=mix(now,clamp(prev,lo,hi),historyWeight);
    }
  }
  textureStore(resolvedCloud,id.xy,mixed);
  textureStore(resolvedDepth,id.xy,depth);
}
`,Xr=Tt+`
@group(1) @binding(0) var probeSource:texture_2d<f32>;
@group(1) @binding(1) var probeSampler:sampler;
@group(1) @binding(2) var probeOutput:texture_storage_2d<rgba16float,write>;
@group(1) @binding(3) var<uniform> probeRoughness:vec4f;
fn probeRead(d:vec3f)->vec3f {return textureSampleLevel(probeSource,probeSampler,airMapDirection(d),0.).rgb;}
fn probeSequence(i:u32,n:u32)->vec2f {return vec2f((f32(i)+0.5)/f32(n),f32(reverseBits(i))*2.3283064365386963e-10);}
@compute @workgroup_size(8,8)
fn bakeDiffuse(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(probeOutput);
  if(any(id.xy>=size)){return;}
  let n=airDirection((vec2f(id.xy)+0.5)/vec2f(size));
  let basis=skyBasis(n);
  var sum=vec3f(0.);
  for(var i=0u;i<48u;i++){
    let uv=probeSequence(i,48u);
    let phi=SKY_TAU*uv.y;
    let r=sqrt(uv.x);
    sum+=probeRead(basis*vec3f(cos(phi)*r,sin(phi)*r,sqrt(1.-uv.x)));
  }
  textureStore(probeOutput,id.xy,vec4f(sum/48.,1.));
}
@compute @workgroup_size(8,8)
fn bakeSpecular(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(probeOutput);
  if(any(id.xy>=size)){return;}
  let n=airDirection((vec2f(id.xy)+0.5)/vec2f(size));
  let rough=probeRoughness.x;
  if(rough<0.001){textureStore(probeOutput,id.xy,vec4f(probeRead(n),1.));return;}
  let alpha=rough*rough;
  let basis=skyBasis(n);
  var sum=vec3f(0.); var weight=0.;
  for(var i=0u;i<48u;i++){
    let uv=probeSequence(i,48u);
    let cosTheta=sqrt((1.-uv.x)/(1.+(alpha*alpha-1.)*uv.x));
    let sinTheta=sqrt(max(1.-cosTheta*cosTheta,0.));
    let h=basis*vec3f(cos(SKY_TAU*uv.y)*sinTheta,sin(SKY_TAU*uv.y)*sinTheta,cosTheta);
    let l=reflect(-n,h);
    let nl=max(0.,dot(n,l));
    if(nl>0.){sum+=probeRead(l)*nl;weight+=nl;}
  }
  textureStore(probeOutput,id.xy,vec4f(sum/max(weight,0.0001),1.));
}
`,Yr=Wa+$a+`
@group(1) @binding(0) var drawWeather:texture_2d<f32>;
@group(1) @binding(1) var drawDepth:texture_2d<f32>;
@group(1) @binding(2) var<storage,read> skyBolts:array<vec4f,${St*2}>;

struct SkyVertex {@builtin(position) position:vec4f, @location(0) uv:vec2f};
@vertex fn skyVertex(@builtin(vertex_index) ix:u32)->SkyVertex {
  let uv=vec2f(f32((ix<<1u)&2u),f32(ix&2u));
  return SkyVertex(vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),0.,1.),uv);
}
fn skyDiscAndStars(ray:vec3f, pixelAngle:f32)->vec3f {
  if (skyGroundDistance(skyEyeHeight(),ray.y)>=0.) {return vec3f(0.);}
  let sunDist=length(cross(ray,f.sun.xyz));
  let sunRadius=0.00465;
  var rgb=vec3f(0.);
  if(dot(ray,f.sun.xyz)>0.&&sunDist<sunRadius+2.*pixelAngle){
    let c=1.-smoothstep(sunRadius-pixelAngle,sunRadius+pixelAngle,sunDist);
    let limb=0.56+0.44*sqrt(max(1.-pow(sunDist/sunRadius,2.),0.));
    rgb+=skySunIrradiance(f.eye.xyz)*c*limb*6.8;
  }
  let moonDist=length(cross(ray,f.moon.xyz));
  let moonRadius=0.00475;
  if(dot(ray,f.moon.xyz)>0.&&moonDist<moonRadius+2.*pixelAngle){
    let c=1.-smoothstep(moonRadius-pixelAngle,moonRadius+pixelAngle,moonDist);
    let normal=normalize((ray-f.moon.xyz*dot(ray,f.moon.xyz))/moonRadius-f.moon.xyz*sqrt(max(1.-pow(moonDist/moonRadius,2.),0.)));
    let lit=skyUnit(dot(normal,f.sun.xyz));
    let crater=0.80+0.20*sin(normal.x*26.+4.*sin(normal.y*22.))*sin(normal.z*19.-normal.y*7.);
    rgb+=vec3f(0.92,0.95,1.)*skyTransmittance(skyEyeHeight(),ray.y)*c*(0.003+1.6*crater*lit);
  }
  let night=1.-smoothstep(-0.15,-0.047,f.sun.y);
  if(night>0.001&&ray.y>0.004){
    let skyUv=vec2f(atan2(ray.z,ray.x+1e-20)/SKY_TAU+0.5,asin(clamp(ray.y,-1.,1.))/SKY_PI+0.5);
    let grid=skyUv*vec2f(510.,255.);
    let cell=vec2u(floor(grid));
    let seed=cell.x*6827u+cell.y*1973u;
    let magnitude=skyRand(seed);
    if(magnitude>0.926){
      let star=vec2f(skyRand(seed+17u),skyRand(seed+627u))*0.72+0.14;
      let delta=(fract(grid)-star)*vec2f(max(0.2,sqrt(max(1.-ray.y*ray.y,0.))),1.);
      let point=exp(-dot(delta,delta)*135.);
      let twinkle=0.90+0.10*sin(f.eye.w*3.+f32(seed&127u));
      rgb+=vec3f(0.74,0.83,1.)*point*twinkle*0.15*night*smoothstep(0.004,0.20,ray.y)*pow((magnitude-0.926)/0.074,2.1);
    }
  }
  return rgb;
}

// Closest points on a forward sight ray and one finite lightning channel segment.
fn skyRaySegment(o:vec3f,r:vec3f,a:vec3f,b:vec3f)->vec2f {
  let v=b-a; let w=o-a;
  let vv=dot(v,v); let rv=dot(r,v); let rw=dot(r,w); let vw=dot(v,w);
  var u=clamp((vw-rv*rw)/max(vv-rv*rv,0.00001),0.,1.);
  let t=max(dot(a+v*u-o,r),0.);
  if(t==0.){u=clamp(vw/max(vv,0.00001),0.,1.);}
  let d=distance(o+r*t,a+v*u);
  return vec2f(d,t);
}
fn skyBoltEmission(origin:vec3f,ray:vec3f,depth:vec4f,pixelAngle:f32,weatherAlpha:f32)->vec3f {
  let count=u32(clamp(f.misc.w,0.,f32(${St})));
  if(f.misc.z<0.0001||count==0u){return vec3f(0.);}
  let first=skyBolts[0].xyz;
  let finalPoint=skyBolts[2u*min(31u,count-1u)+1u].xyz;
  let centerRay=(first+finalPoint)*.5-origin;
  let extent=0.56*distance(first,finalPoint)+225.;
  if(dot(centerRay,ray)<-extent||length(cross(centerRay,ray))>extent){return vec3f(0.);}
  var peak=0.;
  let groundDist=skyGroundDistance(max(origin.y-f.misc.y,0.08),ray.y);
  for(var i=0u;i<count;i++){
    let a=skyBolts[2u*i];
    let b=skyBolts[2u*i+1u];
    let hit=skyRaySegment(origin,ray,a.xyz,b.xyz);
    if(hit.y<0.05||(groundDist>=0.&&hit.y>groundDist+1.)){continue;}
    let pix=max(.12,hit.y*pixelAngle);
    let width=max(b.w,pix*.67);
    if(hit.x>width*18.){continue;}
    let core=exp(-0.5*pow(hit.x/width,2.))*min(1.,b.w/pix+.23);
    let glow=exp(-hit.x/(width*2.7))*.20+exp(-hit.x/(width*7.4))*.043;
    let fraction=smoothstep(depth.y,max(depth.y+0.001,depth.z),hit.y*0.001);
    let blocked=exp(-depth.w*fraction);
    let rain=1.-(1.-exp(-0.00024*hit.y))*f.weather.z*min(weatherAlpha+0.26,1.);
    peak=max(peak,(core+glow)*a.w*blocked*rain);
  }
  return vec3f(0.65,0.77,1.)*peak*f.misc.z*7.5;
}
fn skyNearRain(ray:vec3f,pixelAngle:f32)->vec3f {
  if(f.weather.z<0.055){return vec3f(0.);}
  var sum=0.;
  // Three world-anchored, perspective scales show falling streaks amidst the volumetric rain shafts.
  for(var i=0u;i<3u;i++){
    let t=6.+f32(i)*9.;
    let p=f.eye.xyz+t*ray;
    if(p.y<=f.misc.y){continue;}
    let drift=p.xz-f.wind.zw+f.wind.xy*p.y/27.;
    let q=vec3f(drift.x,(p.y+f.eye.w*(17.+f32(i)*3.))*0.67,drift.y)*(0.91+0.43*f32(i));
    let c=vec3i(floor(q));
    let key=bitcast<u32>(c.x)*7561u+bitcast<u32>(c.y)*9749u+bitcast<u32>(c.z)*19603u;
    if(skyRand(key)>f.weather.z*0.42){continue;}
    let local=fract(q)-vec3f(vec2f(0.18)+0.64*vec2f(skyRand(key+17u),skyRand(key+29u)),0.5).xzy;
    let r=0.009+0.6*t*pixelAngle;
    let d=length(local.xz);
    let line=(1.-smoothstep(r*0.18,r,d))*(1.-smoothstep(0.035,0.27,abs(local.y)));
    sum+=line*exp(-0.028*t);
  }
  return (skyRadiance(vec3f(0.,0.9,0.436))*0.29+vec3f(0.031,0.046,0.064)*f.misc.z)*sum*f.weather.z;
}
@fragment fn skyFragment(v:SkyVertex)->@location(0) vec4f {
  let cameraRay=worldRay(v.uv);
  let baseAngle=max(0.00009,length(dpdx(cameraRay))+length(dpdy(cameraRay)))*0.48;
  let weather=textureSampleLevel(drawWeather,skyLookupSampler,clamp(v.uv,0.5/vec2f(textureDimensions(drawWeather)),1.-0.5/vec2f(textureDimensions(drawWeather))),0.);
  let depth=textureLoad(drawDepth,clamp(vec2i(v.uv*vec2f(textureDimensions(drawDepth))),vec2i(0),vec2i(textureDimensions(drawDepth))-1),0);
  let eyeDepth=waterEyeDepth();
  if(eyeDepth>0.){
    let window=skyWaterRay(cameraRay);
    let ambient=skyRadiance(vec3f(0.,1.,0.))+vec3f(.00012,.00032,.00075);
    // Outside the window, no sky leaks through the totally reflecting interface.
    let path=select(38.+eyeDepth,eyeDepth/max(cameraRay.y,.12),window.w>0.);
    let trans=exp(-waterExtinction*path);
    let inscatter=(waterScattering/waterExtinction)*(1.-trans)*ambient*exp(-eyeDepth*.045)*.55;
    var radiance=inscatter;
    if(window.w>0.){
      let ray=window.xyz;
      let angle=baseAngle*min(3.2,waterToAirIOR/max(.43,ray.y));
      let air=weather.rgb+(skyRadiance(ray)+skyDiscAndStars(ray,angle))*(1.-weather.a);
      let flash=skyBoltEmission(skyWeatherOrigin(cameraRay),ray,depth,angle,weather.a);
      radiance+=(air+flash)*window.w*trans;
    }
    return vec4f(displayRGB(radiance),1.);
  }
  let behind=skyRadiance(cameraRay)+skyDiscAndStars(cameraRay,baseAngle);
  let flash=skyBoltEmission(f.eye.xyz,cameraRay,depth,baseAngle,weather.a);
  return vec4f(displayRGB(weather.rgb+behind*(1.-weather.a)+flash+skyNearRain(cameraRay,baseAngle)),1.);
}
`,Kr="rgba16float",ba=[192,64],Sa=[48,32],ka=[240,120],Ma=[160,160],st=[128,64],za=[32,16],yt=6,Aa=new WeakMap;function Ha(t){let e=Aa.get(t);if(!e){const a=GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT|GPUShaderStage.COMPUTE;e=t.createBindGroupLayout({label:"Surface atmosphere and environment",entries:[{binding:0,visibility:a,sampler:{type:"filtering"}},{binding:6,visibility:a,sampler:{type:"filtering"}},...[1,2,3,4,5,7].map(r=>({binding:r,visibility:a,texture:{sampleType:"float"}}))]}),Aa.set(t,e)}return e}async function Zr(t,e,a,r){const i=(g,M)=>t.createShaderModule({label:g,code:M}),s=i("Atmospheric scattering LUTs",ue+Wr),n=i("Weather: volumetric noise generators",Hr),l=i("Weather: cloud and rain integration",ue+Vr),o=i("Weather: camera reprojection",ue+jr),h=i("Weather: IBL convolutions",ue+Xr),c=i("Weather: sky compositing",ue+Yr),d=Ha(t),v=t.createBindGroupLayout({label:"Sky background frame",entries:[{binding:0,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,buffer:{type:"uniform"}}]}),f=t.createBindGroupLayout({label:"Sky background resolved weather",entries:[{binding:0,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:"float"}},{binding:1,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:"float"}},{binding:2,visibility:GPUShaderStage.FRAGMENT,buffer:{type:"read-only-storage",minBindingSize:3072}}]}),m=(g,M)=>t.createComputePipelineAsync({label:M,layout:"auto",compute:{module:g,entryPoint:M}}),p=[[s,"bakeTrans"],[s,"bakeMultiple"],[s,"bakeSky"],[n,"bakeBase"],[n,"bakeDetail"],[n,"bakeCurl"],[l,"marchWeather"],[l,"bakeShadow"],[l,"bakeEnvironment"],[o,"reprojectWeather"],[h,"bakeDiffuse"],[h,"bakeSpecular"]],[x,w]=await Promise.all([Promise.all(p.map(([g,M])=>m(g,M))),t.createRenderPipelineAsync({label:"Atmospheric fullscreen background",layout:t.createPipelineLayout({bindGroupLayouts:[v,f,d]}),vertex:{module:c,entryPoint:"skyVertex"},fragment:{module:c,entryPoint:"skyFragment",targets:[{format:r}]},primitive:{topology:"triangle-list"}})]),[b,z,A,S,q,k,E,P,R,B,U,I]=x,G=t.createSampler({label:"Atmosphere lookup: wrapped longitude",addressModeU:"repeat",minFilter:"linear",magFilter:"linear",mipmapFilter:"linear"}),V=t.createSampler({label:"Atmosphere lookup: clamped edges",minFilter:"linear",magFilter:"linear"}),K=t.createSampler({label:"Atmosphere noise: periodic volume",addressModeU:"repeat",addressModeV:"repeat",addressModeW:"repeat",minFilter:"linear",magFilter:"linear"}),H=[],Q=[],ne=(g,M,_=1)=>t.createTexture({label:g,size:M,mipLevelCount:_,format:Kr,usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING}),X=(g,M,_=1)=>{const F=ne(g,M,_);return H.push(F),F},J=(g,M)=>{const _=t.createTexture({label:g,size:[M,M,M],dimension:"3d",format:"rgba8unorm",usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING});return H.push(_),_},oe=(g,M=!1,_=0)=>{const F=t.createBuffer({label:"Atmosphere immutable parameters",size:16,usage:GPUBufferUsage.UNIFORM,mappedAtCreation:!0}),fe=F.getMappedRange();return M?new Uint32Array(fe).set([g,_]):new Float32Array(fe)[0]=g,F.unmap(),Q.push(F),F},T=(g,M,_)=>t.createBindGroup({label:_,layout:g,entries:M.map(([F,fe])=>({binding:F,resource:fe}))}),C=(g,M,_)=>T(g.getBindGroupLayout(M),_),u=g=>C(g,0,[[0,{buffer:e}]]),y=[];try{const g={transmittance:X("Atmospheric transmittance",ba),multipleScattering:X("Atmospheric multiple scattering",Sa),skyView:X("Directional atmospheric radiance",ka),cloudShadow:X("Periodic cloud shadow",Ma),environment:X("Weather-inclusive lighting environment",st),diffuse:X("Diffuse irradiance over pi",za),specular:X("GGX prefiltered radiance",st,yt)},M=g.transmittance.createView(),_=g.multipleScattering.createView(),F=g.skyView.createView(),fe=g.cloudShadow.createView(),Ne=g.environment.createView(),we=g.diffuse.createView(),lt=g.specular.createView(),Xe=J("Base Worley–Perlin noise",it).createView(),he=J("Detail Worley noise",32).createView(),Ye=J("Divergence-free curl noise",32).createView(),Oe=D=>T(d,[[0,G],[1,M],[2,F],[3,fe],[4,we],[5,lt],[6,K],[7,D]],"Surface atmospheric inputs"),ct=T(v,[[0,{buffer:e}]]),ge=t.createBuffer({label:"Atmosphere cloud bake fade",size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});Q.push(ge);const Ke=new Float32Array(4),Ze=[[0,Xe],[1,he],[2,Ye],[3,K],[11,{buffer:ge}]],Qe=[...Ze,[4,F],[5,M],[6,G]],Ae=C(b,1,[[0,M]]),xe=C(z,1,[[0,_],[1,V],[2,M]]),Ft=u(A),Re=C(A,1,[[0,F],[1,V],[2,M],[3,_]]),Nt=Array.from({length:Math.ceil(it/Wt)},(D,ee)=>{const $=ee*Wt,te=Math.min(Wt,it-$);return{slices:te,group:C(S,0,[[0,Xe],[1,{buffer:oe($,!0,te)}]])}}),na=C(q,0,[[0,he]]),oa=C(k,0,[[0,Ye]]),O=u(E),W=u(B),ie=u(P),se=C(P,1,[...Ze,[9,fe]]),Je=u(R),Ct=C(R,1,[...Qe,[10,Ne]]),Bt=C(U,1,[[0,Ne],[1,G],[2,we]]),qe=Array.from({length:yt},(D,ee)=>C(I,1,[[0,Ne],[1,G],[2,g.specular.createView({baseMipLevel:ee,mipLevelCount:1})],[3,{buffer:oe(ee/(yt-1))}]])),ut=oe(1,!0),dt=oe(0,!0);let pe,Ot=[],Ue=0,Ie=!1,Ge=!1,et=0,la=0,ca=0,We=0,ua=!1,qt;const ir=(D,ee,$=2)=>{if(Ge)return;const te=t.limits.maxTextureDimension2D,ce=Math.min(te,Math.max(1,Math.ceil(D/$)||1)),$e=Math.min(te,Math.max(1,Math.ceil(ee/$)||1));if(pe?.width===ce&&pe.height===$e)return;const Se=[],Pe=Te=>{const Ce=ne(Te,[ce,$e]);return Se.push(Ce),Ce.createView()};try{const Te=Pe("Weather current radiance"),Ce=Pe("Weather current distance"),ht=[Pe("Weather radiance A"),Pe("Weather radiance B")],Ut=[Pe("Weather distance A"),Pe("Weather distance B")],sr=C(E,1,[...Qe,[7,Te],[8,Ce]]),pt=(ke,or)=>C(B,1,[[0,Te],[1,Ce],[2,ht[1-ke]],[3,Ut[1-ke]],[4,V],[5,ht[ke]],[6,Ut[ke]],[7,{buffer:or}]]),da=ke=>T(f,[[0,ht[ke]],[1,Ut[ke]],[2,{buffer:a}]]),nr={width:ce,height:$e,owned:Se,march:sr,history:[pt(0,ut),pt(1,ut)],emptyHistory:[pt(0,dt),pt(1,dt)],draw:[da(0),da(1)]};for(const ke of y)ke.destroy();y.splice(0,y.length,...Se),Ot=ht.map(Oe),pe=nr,Ue=0,Ie=!1}catch(Te){for(const Ce of Se)Ce.destroy();throw Te}},ft=(D,ee,$,te,ce,$e=1)=>{const Se=D.beginComputePass({label:ee.label});Se.setPipeline(ee);for(const[Pe,Te]of $)Se.setBindGroup(Pe,Te);Se.dispatchWorkgroups(te,ce,$e),Se.end()},be=(D,ee,$,te)=>ft(D,ee,$,Math.ceil(te[0]/8),Math.ceil(te[1]/8));return{resize:ir,encode:D=>{if(Ge)return;if(la<Nt.length){const{group:$,slices:te}=Nt[la++],ce=Math.ceil(it/4);ft(D,S,[[0,$]],ce,ce,Math.ceil(te/4)),ca+=te}else ua||(ua=!0,t.queue.onSubmittedWorkDone().then(()=>{Ge||(qt=performance.now())},()=>{}));et===0&&(ft(D,q,[[0,na]],8,8,8),ft(D,k,[[0,oa]],8,8,8),be(D,b,[[1,Ae]],ba),be(D,z,[[1,xe]],Sa));let ee=!1;if(qt!==void 0&&We<1){const $=Math.min(1,(performance.now()-qt)/$r);We=$*$*(3-2*$),ee=We===1,Ke[0]=We,t.queue.writeBuffer(ge,0,Ke)}if(et%3===0&&be(D,A,[[0,Ft],[1,Re]],ka),(et%3===0||ee)&&be(D,P,[[0,ie],[1,se]],Ma),et%6===0||ee){be(D,R,[[0,Je],[1,Ct]],st),be(D,U,[[1,Bt]],za);for(let $=0;$<yt;$++)be(D,I,[[1,qe[$]]],[st[0]>>$,st[1]>>$])}if(pe){const{width:$,height:te}=pe;be(D,E,[[0,O],[1,pe.march]],[$,te]);const ce=Ie&&Ue===0?1:0;be(D,B,[[0,W],[1,Ie&&We===1&&!ee?pe.history[ce]:pe.emptyHistory[ce]]],[$,te]),Ue=ce,Ie=!0}et++},draw:D=>{Ge||!pe||!Ie||(D.setPipeline(w),D.setBindGroup(0,ct),D.setBindGroup(1,pe.draw[Ue]),D.setBindGroup(2,Ot[Ue]),D.draw(3))},destroy:()=>{if(!Ge){Ge=!0;for(const D of[...y,...H])D.destroy();for(const D of Q)D.destroy();y.length=0,H.length=0,Q.length=0,pe=void 0}},invalidateHistory:()=>{Ie=!1},sampleLayout:d,get sampleGroup(){return Ot[Ue]},sampler:G,textures:g,get cloudReadyProgress(){return ca/it},get cloudFade(){return We}}}catch(g){for(const M of[...y,...H])M.destroy();for(const M of Q)M.destroy();throw g}}const Va=`
const seaDetileAngle = array<f32,4>(.24,-.31,.27,-.19);
const seaDetileOffset = array<vec2f,4>(vec2f(.382,.607),vec2f(-.513,.277),vec2f(.751,-.311),vec2f(-.265,-.629));
struct SeaBlend { alternate:vec2f, weight:f32, gain:f32 }
struct SurfaceSea { slope:vec2f, foam:f32, variance:f32 }
fn surfHash(p:vec2f)->f32 {
  let q=fract(vec3f(p.x,p.y,p.x)*vec3f(.1031,.11369,.13787));
  let r=q+vec3f(dot(q,q.yzx+vec3f(19.19)));
  return fract((r.x+r.y)*r.z);
}
fn surfNoise(p:vec2f)->f32 {
  let i=floor(p);let r=fract(p);let t=r*r*(3.-2.*r);
  let a=mix(surfHash(i),surfHash(i+vec2f(1.,0.)),t.x);
  let b=mix(surfHash(i+vec2f(0.,1.)),surfHash(i+vec2f(1.)),t.x);
  return mix(a,b,t.y);
}
fn seaBlend(p:vec2f,layer:i32)->SeaBlend {
  let tileLength=seaPatch[layer];
  let w=mix(.16,.84,smoothstep(.12,.88,surfNoise(p/(tileLength*.62)+vec2f(f32(layer)*7.31,9.3))));
  let g=inverseSqrt((1.-w)*(1.-w)+w*w);
  return SeaBlend(seaRotate(p,seaDetileAngle[layer])+tileLength*seaDetileOffset[layer],w,g);
}
fn seaDecorrelatedDisplacement(p:vec2f,layer:i32)->vec3f {
  let blend=seaBlend(p,layer);
  let a=oceanSampleDisplacement(p,layer).xyz;let b=oceanSampleDisplacement(blend.alternate,layer).xyz;
  let push=seaRotate(b.xz,-seaDetileAngle[layer]);
  return blend.gain*mix(a,vec3f(push.x,b.y,push.y),blend.weight);
}
fn seaDecorrelatedNormal(p:vec2f,layer:i32)->vec3f {
  let blend=seaBlend(p,layer);
  let a=oceanSampleNormalFoam(p,layer).xyz;let b=oceanSampleNormalFoam(blend.alternate,layer).xyz;
  let slope=blend.gain*mix(a.xy,seaRotate(b.xy,-seaDetileAngle[layer]),blend.weight);
  return vec3f(slope,mix(a.z,b.z,blend.weight));
}
fn surfaceWaveDisplacement(p:vec2f,depth:f32,footprint:f32)->vec3f {
  let longWeight=seaShelter(depth);let shortWeight=shortShelter(depth);
  var result=vec3f(0.);
  if(max(longWeight,shortWeight)>.0005){for(var layer=0;layer<4;layer++){
    let tileLength=seaPatch[layer];let resolved=1.-smoothstep(.055*tileLength,.18*tileLength,footprint);
    if(resolved>0.){result+=seaDecorrelatedDisplacement(p,layer)*resolved*select(longWeight,shortWeight,layer==0);}
  }}
  let bore=shoreBore(p,depth,f.eye.w).x*(1.-smoothstep(.65,2.1,footprint));
  return result*vec3f(smoothstep(-.19,.88,depth),1.,smoothstep(-.19,.88,depth))+vec3f(0.,bore,0.);
}
fn surfaceWaveNormals(p:vec2f,depth:f32,footprint:f32)->SurfaceSea {
  let longWeight=seaShelter(depth);let shortWeight=shortShelter(depth);
  let bore=shoreBore(p,depth,f.eye.w)*(1.-smoothstep(.34,2.1,footprint));
  var result=SurfaceSea(bore.yz,bore.w,0.);
  if(max(longWeight,shortWeight)>.0005){
    let energy=.28+1.6*clamp(f.weather.w,0.,1.);
    // 6.5 m/s, N=256: integrated slope variance from the four JONSWAP/TMA
    // bands. Transfer filtered energy instead of turning far water into a mirror.
    let bandVariance=vec4f(.00420,.00194,.00164,.000675)*energy;
    for(var layer=0;layer<4;layer++){
      let tileLength=seaPatch[layer];let resolved=1.-smoothstep(.014*tileLength,.083*tileLength,footprint);
      let shelter=select(longWeight,shortWeight,layer==0);
      result.variance+=bandVariance[layer]*shelter*shelter*(1.-resolved*resolved);
      if(resolved>0.){
        let n=seaDecorrelatedNormal(p,layer);
        result.slope+=n.xy*resolved*shelter;
        result.foam=max(result.foam,n.z*resolved*shelter);
      }
    }
  }
  return result;
}
`,ja=`
const SURF_PI=3.14159265359;

struct SurfacePoint {
  @builtin(position) clip:vec4f,
  @location(0) world:vec3f,
  @location(1) base:vec2f,
  @location(2) displacement:f32,
}
struct ModelPoint {
  @builtin(position) clip:vec4f,
  @location(0) world:vec3f,
  @location(1) @interpolate(flat) normal:vec3f,
  @location(2) @interpolate(flat) kind:f32,
}
fn surfUnit(x:f32)->f32 {return clamp(x,0.,1.);}
fn surfGrid(cell:vec2f)->vec2f {
  let step=select(select(.85,.60,f.view.z>=1.5),1.20,f.view.z<.5);
  return (floor(f.eye.xz/step)+cell)*step;
}
@vertex fn bedVertex(@location(0) cell:vec2f)->SurfacePoint {
  let xz=surfGrid(cell);let p=vec3f(xz.x,bed(xz),xz.y);
  return SurfacePoint(worldClip(p),p,xz,0.);
}
@vertex fn waterVertex(@location(0) cell:vec2f)->SurfacePoint {
  let xz=surfGrid(cell);let h=bed(xz);
  let footprint=max(.14,max(abs(cell.x),abs(cell.y))*.012);
  let outer=1.-smoothstep(7800.,12000.,length(xz-f.eye.xz));
  var d=vec3f(0.);
  if(outer>0.){d=surfaceWaveDisplacement(xz,f.misc.y-h,footprint)*outer;}
  let p=vec3f(xz.x+d.x,f.misc.y+d.y,xz.y+d.z);
  return SurfacePoint(worldClip(p),p,xz,d.y);
}
@vertex fn modelVertex(@location(0) p:vec3f,@location(1) n:vec3f,
    @location(2) origin:vec4f,@location(3) shape:vec4f)->ModelPoint {
  let w=coastWeights();let isRock=origin.w>1.5;
  let s=coastModelScale(select(w.y,w.w,isRock));
  var anchor=origin.z;
  if(isRock && s>0.){anchor+=bedReef(origin.xy)*.37;}
  let xz=origin.xy+seaRotate(p.xz*shape.xz,shape.w)*s;
  let pos=vec3f(xz.x,(p.y*shape.y+anchor)*s,xz.y);
  let slope=seaRotate(n.xz/shape.xz,shape.w);
  return ModelPoint(worldClip(pos),pos,normalize(vec3f(slope.x,n.y/shape.y,slope.y)),origin.w);
}

// Two nearest squared distances give the thin cell borders of salt and foam.
fn surfWorley(p:vec2f)->vec2f {
  let l=floor(p);let fpart=fract(p);var closest=10.;var next=10.;
  for(var iy=-1;iy<=1;iy++){
    for(var ix=-1;ix<=1;ix++){
      let o=vec2f(f32(ix),f32(iy));let h=surfHash(l+o);
      let point=vec2f(h,surfHash(l+o+vec2f(19.5,31.9)))*.83+.085;
      let d=o+point-fpart;let d2=dot(d,d);
      next=min(next,max(closest,d2));closest=min(closest,d2);
    }
  }
  return sqrt(vec2f(closest,next));
}
fn surfSaltCrust(p:vec2f,footprint:f32)->f32 {
  let detail=1.-smoothstep(.085,.42,footprint);
  if(detail<.005){return .62;}
  let cell=surfWorley(p*2.3+vec2f(31.,-13.));
  return mix(.62,.42+.51*smoothstep(.02,.15,cell.y-cell.x),detail);
}
fn sandPhase(p:vec2f)->vec2f {
  let w=normalize(f.wind.xy+vec2f(.28,.65));let across=vec2f(-w.y,w.x);
  let crosswind=dot(p,across);
  let downwind=dot(p,w);let terrain=surfNoise(p*.54)-.5;
  let bend=2.3*sin(crosswind*.67+downwind*.31)+.97*sin(crosswind*2.9-downwind*.67)+terrain*5.6;
  return vec2f(19.8*downwind+bend,31.7*downwind+7.4*crosswind+1.6*bend);
}
fn stoneColor(p:vec3f,footprint:f32)->vec3f {
  let k=1.-smoothstep(.23,.91,footprint);
  let marble=surfNoise(p.xz*.78+vec2f(p.y*.47,-p.y*.45));
  let strata=p.y*6.9+p.x*.47-p.z*.29+2.7*marble;
  let fractured=.38+.49*marble+k*(.20*sin(strata)-.21*smoothstep(.69,.98,cos(strata)));
  return mix(vec3f(.083,.091,.101),vec3f(.235,.216,.184),surfUnit(fractured));
}
fn whiteAlbedo(kind:f32)->vec3f {return mix(vec3f(.64,.68,.73),vec3f(.86,.87,.84),1.-kind);}
fn surfaceAlbedo(p:vec3f,footprint:f32,w:vec4f)->vec3f {
  var rgb=vec3f(.12,.15,.155)*max(0.,1.-dot(w,vec4f(1.)))+vec3f(.71,.74,.77)*w.y;
  if(w.x>.001){
    let fp=1.-smoothstep(.024,.092,footprint);
    let g=mix(.5,surfNoise(p.xz*13.8),fp);
    let phase=sandPhase(p.xz);
    let crest=sin(phase.x)*.71+.29*sin(phase.y);
    let tint=.57*surfNoise(p.xz*.38)+.18*surfNoise(p.xz*1.75)+.16*g+.09*(.5+.5*fp*crest);
    rgb+=mix(vec3f(.33,.216,.125),vec3f(.65,.48,.29),tint)*w.x;
  }
  if(w.z>.001){
    let crust=surfSaltCrust(p.xz,footprint);
    let minerals=surfNoise(p.xz*.16);
    rgb+=mix(vec3f(.43,.445,.49),vec3f(.90,.865,.75),.28*minerals+.72*crust)*w.z;
  }
  if(w.w>.001){rgb+=stoneColor(p,footprint)*w.w;}
  return rgb;
}
fn surfaceMaterialNormal(p:vec3f,n:vec3f,footprint:f32,w:vec4f)->vec3f {
  let fade=1.-smoothstep(.023,.077,footprint);
  if(fade<.005 || w.x<.006){return n;}
  let wind=normalize(f.wind.xy+vec2f(.28,.65));
  let phase=sandPhase(p.xz);
  let strength=(.61+.39*surfNoise(p.xz*1.24))*smoothstep(-.28,.05,p.y-f.misc.y);
  let ripples=.029*cos(phase.x)+.011*cos(phase.y);
  return normalize(n-vec3f(wind.x,0.,wind.y)*ripples*w.x*fade*strength);
}
// Replay the same shoaling wave that drives the visible water and buoyancy.
// A wetting event leaves a short-lived high film plus a slower draining stain;
// it is world-space and independent of camera movement and frame rate.
fn swashWetness(p:vec2f,depth:f32,sand:f32,footprint:f32)->f32 {
  if(sand<.002 || depth<-.68 || depth>.46){return 0.;}
  let now=f.eye.w;
  var envelope=0.;
  for(var i=0;i<6;i++){
    let age=f32(i)*.78;
    let height=shoreBore(p,depth,now-age).x;
    let hit=smoothstep(-.037,.064,depth+height);
    let retained=.64*exp(-age*.31)+.36*exp(-age*1.37);
    envelope=max(envelope,hit*retained);
  }
  let flow=sin(sandPhase(p).x+.86)*(.50-surfNoise(p*2.34));
  return clamp(envelope*(1.+.21*flow*(1.-smoothstep(.035,.18,footprint))),0.,1.);
}
fn surfaceWetness(p:vec3f,w:vec4f,footprint:f32)->f32 {
  let depth=f.misc.y-p.y;
  let stain=.70*(1.-smoothstep(.04,.77,p.y-f.misc.y))*(w.w+.33*w.y+.71*w.z);
  let damp=smoothstep(-.055,.15,depth);
  let history=swashWetness(p.xz,depth,w.x,footprint);
  return max(max(damp,mix(stain,history,w.x)),f.weather.z*(.33+.36*w.w));
}
fn surfFar(rgb:vec3f,ray:vec3f,distance:f32)->vec3f {
  if(distance<82.){return rgb;}
  let dir=normalize(vec3f(ray.x,max(ray.y,.0007),ray.z));
  let limit=smoothstep(2200.,18000.,distance);
  let haze=mix(skySpecular(dir,.24),skyRadiance(dir),limit);
  let aerial=1.-exp(-distance*mix(.000072,.00029,f.moon.w*f.weather.x));
  return mix(rgb,haze,max(aerial,smoothstep(6500.,32000.,distance)));
}
fn surfFresnel(cosTheta:f32,f0:f32)->f32 {
  let q=1.-surfUnit(cosTheta);let q2=q*q;return f0+(1.-f0)*q*q2*q2;
}
fn surfDielectric(cosIncident:f32,eta:f32)->f32 {
  let c=surfUnit(cosIncident);let t2=1.-eta*eta*(1.-c*c);
  if(t2<=0.){return 1.;}
  let t=sqrt(t2);
  let rs=(eta*c-t)/max(.0001,eta*c+t);
  let rp=(c-eta*t)/max(.0001,c+eta*t);
  return .5*(rs*rs+rp*rp);
}
fn surfGGX(n:vec3f,v:vec3f,l:vec3f,roughness:f32,f0:f32)->f32 {
  let hv=v+l;let h=hv*inverseSqrt(max(1e-8,dot(hv,hv)));
  let nv=max(.0004,dot(n,v));let nl=max(0.,dot(n,l));let nh=surfUnit(dot(n,h));
  let a2=roughness*roughness;let a4=a2*a2;
  let den=nh*nh*(a4-1.)+1.;let d=a4/max(1e-8,SURF_PI*den*den);
  let g=.5/max(.00017,nl*sqrt(nv*nv*(1.-a4)+a4)+nv*sqrt(nl*nl*(1.-a4)+a4));
  return min(19.,d*g*nl*surfFresnel(dot(h,v),f0));
}
struct SurfLight { sun:vec3f, moon:vec3f, flash:vec3f, flashDir:vec3f }
fn surfLight(p:vec3f)->SurfLight {
  let delta=f.light.xyz-p;
  let dir=delta*inverseSqrt(max(.001,dot(delta,delta)));
  let flash=skyLightningIrradiance(p);
  return SurfLight(skySunIrradiance(p)*skyCloudShadow(p),skyMoonIrradiance(p),flash,dir);
}
fn surfLambert(n:vec3f,lamp:SurfLight)->vec3f {
  return skyDiffuse(n)+(lamp.sun*max(0.,dot(n,f.sun.xyz))+lamp.moon*max(0.,dot(n,f.moon.xyz))
    +lamp.flash*max(0.,dot(n,lamp.flashDir)))/SURF_PI;
}
fn surfGloss(n:vec3f,v:vec3f,lamp:SurfLight,r:f32,f0:f32)->vec3f {
  return lamp.sun*surfGGX(n,v,f.sun.xyz,r,f0)+lamp.moon*surfGGX(n,v,f.moon.xyz,r,f0)
    +lamp.flash*surfGGX(n,v,lamp.flashDir,max(r,.092),f0);
}
fn surfKey()->vec3f {return select(f.moon.xyz,f.sun.xyz,f.sun.y>0.);}
fn surfExtinction(w:vec4f)->vec3f {
  return mix(waterExtinction,vec3f(.53,.125,.061),.50*w.y+.74*w.z);
}
fn surfScatter(lamp:SurfLight,w:vec4f)->vec3f {
  let up=vec3f(0.,1.,0.);let submersion=waterEyeDepth();
  if(submersion>0.){
    // Match the underwater sky's asymptote so its background and the surface
    // converge after long water paths. Direct penetrative light fades faster.
    let ambient=skyRadiance(up)+vec3f(.00012,.00032,.00075);
    return (waterScattering/surfExtinction(w))*ambient*exp(-submersion*.045)*.55
      +waterScattering*(lamp.sun*.075+lamp.flash*.14)*exp(-submersion*.22);
  }
  return waterScattering*(vec3f(.045)+skyDiffuse(up)*1.36+lamp.sun*.12+lamp.flash*.14);
}
fn surfWindow(airRay:vec3f,roughness:f32)->vec3f {
  // The atmosphere's screen weather LUT is already Snell-warped for a
  // submerged eye. Invert that projection before reading it; the unwarped
  // directional environment remains valid when the ray leaves the viewport.
  let flat=airRay.xz/waterToAirIOR;
  let waterRay=vec3f(flat.x,sqrt(max(0.,1.-dot(flat,flat))),flat.y);
  let z=dot(waterRay,f.forward.xyz);
  let uv=vec2f(.5)+vec2f(.5,-.5)*vec2f(dot(waterRay,f.right.xyz)/f.right.w,dot(waterRay,f.up.xyz))/(max(.001,z)*f.up.w);
  let env=skySpecular(airRay,roughness);
  if(z<=0.||any(uv<vec2f(0.))||any(uv>vec2f(1.))){return env;}
  let cloud=textureSampleLevel(skyCloudView,skyLookupSampler,uv,0.);
  let edge=min(uv,1.-uv);
  let sharp=smoothstep(.0,.04,min(edge.x,edge.y))*(1.-smoothstep(.15,.43,roughness));
  return mix(env,skyRadiance(airRay)*(1.-cloud.a)+cloud.rgb,sharp);
}
fn surfUnderwater(rad:vec3f,distance:f32,height:f32,w:vec4f,lamp:SurfLight)->vec3f {
  let eyeDepth=waterEyeDepth();
  if(eyeDepth<=0.){return rad;}
  let above=max(0.,height-f.misc.y);
  let lengthInWater=distance*eyeDepth/max(.0001,eyeDepth+above);
  let trans=waterBeer(surfExtinction(w),lengthInWater);
  return rad*trans+surfScatter(lamp,w)*(1.-trans);
}

fn surfRain(p:vec2f,footprint:f32,depth:f32)->vec2f {
  let rain=f.weather.z*(1.-smoothstep(.10,.40,footprint))*smoothstep(.0,.082,depth);
  if(rain<.006){return vec2f(0.);}
  let field=p*1.54;let corner=floor(field-.5);var slope=vec2f(0.);
  for(var j=0;j<2;j++){
    for(var i=0;i<2;i++){
      let cell=corner+vec2f(f32(i),f32(j));let seed=surfHash(cell+vec2f(71.9));
      let pos=cell+vec2f(.22+.56*seed,.22+.56*surfHash(cell-30.));
      let delta=field-pos;let r=length(delta);
      let phase=fract(f.eye.w*(.56+.49*seed)+surfHash(cell+vec2f(8.53)));
      let ring=(r-.06-.64*phase)*14.;
      let pulse=sin(ring*2.38)*exp(-ring*ring*.41);
      slope+=delta/max(.02,r)*pulse*(1.-phase)*smoothstep(0.,.12,phase);
    }
  }
  return slope*.20*rain;
}
fn surfCapillary(p:vec2f,footprint:f32,w:vec4f,depth:f32)->vec3f {
  let speed=length(f.wind.xy);let wind=normalize(f.wind.xy+vec2f(.26,.38));
  let crosswind=vec2f(-wind.y,wind.x);let clock=f.eye.w;
  let q=vec2f(dot(p,wind),dot(p,crosswind));
  let amp=(.029+.052*smoothstep(.5,14.,speed))*(1.-.88*w.z-.49*w.y)*smoothstep(-.008,.09,depth);
  let fade=1.-smoothstep(.023,.16,footprint);
  var slope=vec2f(0.);
  if(fade>.005){
    let patchiness=surfNoise(p*.81)*3.2;
    let phases=q*vec2f(50.,79.)+vec2f(2.3*cos(q.y*13.7),1.37*sin(q.x*21.2))+patchiness-clock*vec2f(13.2,19.1);
    slope=(cos(phases.x)*wind+.35*sin(phases.y)*crosswind)*amp*fade;
  }
  return vec3f(slope,.57*amp*amp*(1.-fade*fade));
}
fn foamCells(p:vec2f,footprint:f32,field:f32)->vec2f {
  let drift=f.wind.zw*.018;
  var mask=.72;var bubbles=.73;
  if(footprint<.37){
    let q=(p-drift)*3.9+vec2f(surfNoise(p*.47),surfNoise(p*.49+18.4))*.76;
    let coarse=surfWorley(q);
    let rim=1.-smoothstep(.024,.24,coarse.y-coarse.x);
    mask=mix(max(rim,smoothstep(.38,.93,field)),.72,smoothstep(.12,.37,footprint));
    if(footprint<.064 && field>.20){
      let fine=surfWorley(seaRotate(p-drift*.73,.63)*22.);
      let lacing=.64+.36*smoothstep(.017,.13,fine.y-fine.x);
      bubbles=mix(lacing,.74,smoothstep(.012,.064,footprint));
    }
  }
  return vec2f(clamp(field*mask*(.72+.35*bubbles),0.,.94),.87+.13*bubbles);
}
fn coastFoamPotential(p:vec3f,h:f32,depth:f32,aa:f32,crest:f32,w:vec4f,fftFoam:f32,slope:vec2f)->f32 {
  let undisturbed=f.misc.y-h;
  let shear=smoothstep(.12,.59,length(slope));
  let breaker=(w.x+.78*w.w)*(1.-smoothstep(.18,1.20,undisturbed))*smoothstep(-.07,.27,undisturbed);
  let advancing=shoreBore(p.xz,undisturbed,f.eye.w).w;
  let blotch=.37+.63*smoothstep(.28,.65,surfNoise(p.xz*.39+f.wind.zw*.028));
  let front=advancing*smoothstep(-aa,.16,depth)*exp(-max(0.,depth)*1.46)*blotch;
  return max(fftFoam*blotch,max(0.,breaker*shear*.34+front*.68))*smoothstep(-.09,.075,depth+.13*crest);
}
`,Qr=ja+`
@group(0) @binding(1) var reefGroundLight:texture_2d<f32>;
fn surfGroundVisibility(p:vec3f,w:vec4f)->vec2f {
  let far=max(abs(p.x),abs(p.z));let reef=smoothstep(.25,.91,w.w)*(1.-smoothstep(80.,89.,far));
  if(reef<.001){return vec2f(1.);}
  return mix(vec2f(1.),textureSampleLevel(reefGroundLight,seaSampler,p.xz/180.+.5,0.).xy,reef);
}
fn builtLambert(p:vec3f,n:vec3f,lamp:SurfLight,visibility:vec2f,withPool:bool)->vec3f {
  let diffuse=skyDiffuse(n);
  let bounce=diffuse*visibility.y;
  var lighting=bounce+(surfLambert(n,lamp)-diffuse)*visibility.x;
  if(withPool){
    let key=surfKey();let penumbra=poolLightVisibility(p,n,key);
    lighting=bounce+(lighting-bounce)*penumbra+poolBounce(p,n,key)*(diffuse+lamp.sun*.33+lamp.moon*.24);
  }
  return lighting;
}
fn causticRay(q:vec2f,footprint:f32)->vec3f {
  let s=seaDecorrelatedNormal(q,0).xy*.72+oceanSampleNormalFoam(q,1).xy*.37;
  let micro=sin(vec2f(q.x*4.7+q.y*2.8,q.y*4.2-q.x*3.1)+f.eye.w*vec2f(2.1,-1.7));
  let slopes=s+micro*.11*(1.-smoothstep(.13,.48,footprint));
  return refract(-f.sun.xyz,normalize(vec3f(-slopes.x,1.,-slopes.y)),1./waterToAirIOR);
}
fn causticProject(q:vec2f,p:vec3f,n:vec3f,footprint:f32)->vec3f {
  let o=vec3f(q.x,f.misc.y,q.y);let ray=causticRay(q,footprint);
  let cosReceive=max(.042,-dot(ray,n));
  return o+ray*clamp(dot(o-p,n)/cosReceive,0.,25.);
}
// Differentiate the projected footprint on the actual receiver plane, not x/z.
// This also focuses light onto the vertical step risers and side walls.
fn surfCaustic(p:vec3f,n:vec3f,footprint:f32,lamp:SurfLight,withPool:bool)->vec3f {
  let depth=f.misc.y-p.y;
  let fade=smoothstep(.015,.16,depth)*(1.-smoothstep(.23,.73,footprint))*exp(-depth*.56);
  if(f.sun.y<.024 || depth<.02 || fade<.008){return vec3f(0.);}
  let flat=refract(-f.sun.xyz,vec3f(0.,1.,0.),1./waterToAirIOR);
  let received=max(0.,-dot(flat,n));
  if(received<.032){return vec3f(0.);}
  let dist=depth/max(.19,-flat.y);let q=p.xz-flat.xz*dist;
  let e=max(.044,footprint*.57);
  let a=(causticProject(q+vec2f(e,0.),p,n,footprint)-causticProject(q-vec2f(e,0.),p,n,footprint))/(2.*e);
  let b=(causticProject(q+vec2f(0.,e),p,n,footprint)-causticProject(q-vec2f(0.,e),p,n,footprint))/(2.*e);
  let jac=length(cross(a,b))*received/max(.20,-flat.y);
  let focus=min(vec3f(5.),1./max(vec3f(.105),abs(jac+vec3f(.032,0.,-.032))));
  var shadow=1.;
  if(withPool){
    let entry=vec3f(q.x,f.misc.y+.026,q.y);
    let interrupted=poolRefract(p+n*.025,-flat,dist).kind>=0.;
    let blocked=poolRefract(entry,f.sun.xyz,44.).kind>=0.;
    shadow=select(1.,.04,interrupted||blocked);
  }
  return lamp.sun*max(f.sun.y,0.)*received*max(focus-vec3f(.88),vec3f(0.))*fade*shadow*.61;
}
fn groundReceiver(p:vec3f,n:vec3f,lamp:SurfLight,w:vec4f,footprint:f32)->vec3f {
  let withPool=w.y>.026;
  let depth=f.misc.y-p.y;
  var light=builtLambert(p,n,lamp,surfGroundVisibility(p,w),withPool);
  if(depth>.014){light+=surfCaustic(p,n,footprint,lamp,withPool);}
  return light;
}
fn submergedReceiver(p:vec3f,n:vec3f,lamp:SurfLight,w:vec4f,footprint:f32,kind:f32)->vec3f {
  let d=max(0.,f.misc.y-p.y);
  let direct=groundReceiver(p,n,lamp,w,footprint);
  let beam=waterBeer(surfExtinction(w),d/max(.27,sqrt(.56+.44*f.sun.y*f.sun.y)));
  if(kind<0.){return surfaceAlbedo(p,footprint,w)*direct*beam;}
  return whiteAlbedo(kind)*direct*beam;
}

@fragment fn bedFragment(input:SurfacePoint)->@location(0) vec4f {
  let p=input.world;let footprint=max(length(dpdx(p.xz)),length(dpdy(p.xz)));
  let weights=coastWeights();let n=surfaceMaterialNormal(p,bedNormal(bedField(p.xz)),footprint,weights);
  let delta=f.eye.xyz-p;let distance=length(delta);let v=delta/max(.001,distance);
  let lamp=surfLight(p);let color=surfaceAlbedo(p,footprint,weights);
  let wet=surfaceWetness(p,weights,footprint);
  let roughness=mix(.74,.24+.19*weights.w-.09*weights.z,wet);
  let fresnel=wet*surfFresnel(dot(n,v),.028);
  let reflection=skySpecular(reflect(-v,n),roughness);
  let receiver=groundReceiver(p,n,lamp,weights,footprint);
  let darker=mix(1.,.58,wet*(.75+.25*weights.x+.25*weights.w));
  var rad=color*receiver*darker*(1.-fresnel)+reflection*fresnel
    +surfGloss(n,v,lamp,roughness,.026)*(.11+.42*wet);
  if(waterEyeDepth()>0.){
    let depth=max(0.,f.misc.y-p.y);
    rad=surfUnderwater(rad*waterBeer(surfExtinction(weights),depth/.76),distance,p.y,weights,lamp);
  }else{rad=surfFar(rad,-v,distance);}
  return vec4f(displayRGB(rad),1.);
}
@fragment fn modelFragment(input:ModelPoint)->@location(0) vec4f {
  let p=input.world;let footprint=max(length(dpdx(p)),length(dpdy(p)));
  let delta=f.eye.xyz-p;let distance=length(delta);let v=delta/max(.001,distance);
  let n=input.normal;let lamp=surfLight(p);let weights=coastWeights();let rock=input.kind>1.5;
  let depth=f.misc.y-p.y;
  var color=whiteAlbedo(input.kind);var visibility=vec2f(1.);var wet=max(f.weather.z*.31,smoothstep(-.46,.01,depth));
  if(rock){
    color=stoneColor(p,footprint);
    let wash=1.-smoothstep(.19,.97,abs(depth+.13*shoreBore(p.xz,depth,f.eye.w).x));
    wet=max(wet,max(wash*.83,f.weather.z*.72));
    visibility=surfGroundVisibility(p,weights);
  }
  let contact=.76+.24*smoothstep(.02,1.56,p.y-bed(p.xz));
  var irradiance=builtLambert(p,n,lamp,visibility,!rock);
  if(depth>0.){irradiance+=surfCaustic(p,n,footprint,lamp,!rock);}
  let r=mix(select(.64,.80,rock),select(.26,.205,rock),wet);
  let glossy=surfGloss(n,v,lamp,r,.031);
  let env=skySpecular(reflect(-v,n),r);
  let f0=wet*surfFresnel(dot(n,v),.037);
  var rad=color*irradiance*contact*mix(1.,select(.78,.48,rock),wet)*(1.-f0)+glossy+env*f0;
  if(waterEyeDepth()>0.){
    rad=surfUnderwater(rad*waterBeer(surfExtinction(weights),max(0.,depth)/.76),distance,p.y,weights,lamp);
  }else{rad=surfFar(rad,-v,distance);}
  return vec4f(displayRGB(rad),1.);
}

fn surfTraceBed(p:vec3f,ray:vec3f,localDepth:f32)->vec4f {
  let inv=1./max(.12,-ray.y);var travel=min(42.,max(localDepth,0.)*inv);
  for(var i=0;i<2;i++){
    let q=p+ray*travel;let h=bedField(q.xz);
    let derivative=min(-.085,ray.y-dot(h.yz,ray.xz));
    travel=clamp(travel-(q.y-h.x)/derivative,0.,42.);
  }
  let floor=p+ray*travel;
  return vec4f(bedField(floor.xz),travel);
}

@fragment fn waterFragment(input:SurfacePoint)->@location(0) vec4f {
  let p=input.world;let footprint=max(length(dpdx(input.base)),length(dpdy(input.base)));
  let h=bed(p.xz);let depth=p.y-h;
  let aa=clamp(fwidth(depth)*.68,.008,.135);
  // A dry pixel contributes no color and the water pass never writes depth.
  // Pixel footprint antialiases the start of the 0–12 cm advancing film.
  let cover=smoothstep(-aa,.12+aa*.30,depth);
  if(cover<=0.){return vec4f(0.);}
  let w=coastWeights();let undisturbed=f.misc.y-h;
  let delta=f.eye.xyz-p;let distance=length(delta);let v=delta/max(.001,distance);
  let above=waterEyeDepth()<=0.;
  if(above && distance>32000.){
    return vec4f(displayRGB(surfFar(vec3f(0.),-v,distance)),1.);
  }
  let lamp=surfLight(p);let scatter=surfScatter(lamp,w);let extinction=surfExtinction(w);
  let waves=surfaceWaveNormals(input.base,undisturbed,footprint);
  let capillary=surfCapillary(p.xz,footprint,w,depth);
  let slope=waves.slope+capillary.xy+surfRain(p.xz,footprint,depth);
  let upNormal=normalize(vec3f(-slope.x,1.,-slope.y));
  let face=select(-upNormal,upNormal,above);
  let bias=smoothstep(.005,.12,abs(v.y))*(1.-smoothstep(-.30,.025,dot(face,v)));
  let n=normalize(mix(face,vec3f(0.,select(-1.,1.,above),0.),bias*.85));
  let r=clamp(pow(.069*.069*.069*.069+.38*(waves.variance+capillary.z)+.007*f.weather.z,.25),.061,.48);
  let eta=select(waterToAirIOR,1./waterToAirIOR,above);
  let fresnel=surfDielectric(dot(n,v),eta);
  let ray=refract(-v,n,eta);
  let reflected=reflect(-v,n);
  if(!above){
    // Below the critical angle there is a sky window. Outside it the reflected
    // ray remains in water (no zero-vector normalization or fictitious sky).
    var reflectedWater=scatter;
    if(reflected.y<-.12 && depth<13.){
      let local=surfTraceBed(p,reflected,depth);
      let q=p+reflected*local.w;
      let tr=waterBeer(extinction,local.w);
      reflectedWater=submergedReceiver(q,bedNormal(local.xyz),lamp,w,max(.20,footprint),-1.)*tr+scatter*(1.-tr);
    }
    var window=vec3f(0.);
    if(fresnel<.999 && ray.y>0.){window=surfWindow(ray,r);}
    let tr=waterBeer(extinction,distance);
    let through=mix(window,reflectedWater,fresnel);
    return vec4f(displayRGB(through*tr+scatter*(1.-tr)),cover);
  }

  var env=sharpEnvironment(normalize(vec3f(reflected.x,max(.0002,reflected.y),reflected.z)),r);
  if(w.y>.025 && distance<91.){
    let hit=poolRefract(p+upNormal*.017,reflected,54.);
    if(hit.kind>=0.){
      let wall=p+upNormal*.017+reflected*hit.travel;
      let wallLight=builtLambert(wall,hit.normal,surfLight(wall),vec2f(1.),true)
        +surfCaustic(wall,hit.normal,footprint,lamp,true);
      env=mix(whiteAlbedo(hit.kind)*wallLight,env,smoothstep(.14,.43,r));
    }
  }
  var transmission=scatter;
  if(depth<28. && distance<620. && ray.y<-.055){
    let floor=surfTraceBed(p,ray,depth);var t=floor.w;var normal=bedNormal(floor.xyz);var kind=-1.;
    if(w.y>.025){
      let hit=poolRefract(p,ray,t);
      if(hit.kind>=0.){normal=hit.normal;t=hit.travel;kind=hit.kind;}
    }
    let q=p+ray*t;let beer=waterBeer(extinction,t);
    let lit=submergedReceiver(q,normal,lamp,w,footprint*(1.+.084*t),kind);
    let through=lit*beer*(1.-.53*w.z*smoothstep(.014,.20,depth))+scatter*(1.-beer);
    transmission=mix(through,scatter,max(smoothstep(14.,28.,depth),smoothstep(290.,620.,distance)));
  }
  let crest=smoothstep(.07,.96,input.displacement)*smoothstep(.11,.67,length(slope));
  let forward=pow(surfUnit(dot(-v,f.sun.xyz)),4.);
  transmission+=crest*forward*lamp.sun*waterBeer(extinction,.8+1.6*(1.-crest))*vec3f(.017,.068,.084);
  let direct=surfGloss(n,v,lamp,r,.02037)*(1.-.54*w.z);

  let shear=smoothstep(.12,.59,length(slope));
  let wash=rockWash(p,input.displacement)*(.48+.52*shear);
  let potential=max(wash,coastFoamPotential(p,h,depth,aa,input.displacement,w,waves.foam,slope));
  var bubbles=vec2f(0.,1.);
  if(potential>.024){bubbles=foamCells(input.base,footprint,potential);}
  let foam=surfLambert(upNormal,lamp)*vec3f(.72,.80,.83)*bubbles.y;
  let lit=mix(transmission*(1.-fresnel)+env*fresnel+direct,foam,bubbles.x);
  let sheet=mix(.32+.68*fresnel,1.,smoothstep(0.,.12,depth));
  let opacity=cover*max(sheet,bubbles.x);
  return vec4f(displayRGB(surfFar(lit,-v,distance)),opacity);
}
`,Jr=ja+`
fn coastKey(p:vec3f,n:vec3f,lamp:SurfLight,footprint:f32)->vec3f {
  var radiance=surfLambert(n,lamp);
  let depth=f.misc.y-p.y;
  let fade=smoothstep(.02,.23,depth)*(1.-smoothstep(.085,.44,footprint))*exp(-depth*.71);
  if(depth>0. && fade>.012 && f.sun.y>.025){
    // Cheap refracted near-field focusing for the unobstructed shore, using
    // the real FFT slope and ignoring architectural occluders.
    let q=p.xz-f.sun.xz*depth*.70;
    let d=max(.072,footprint*.46);
    let nx0=oceanSampleNormalFoam(q-vec2f(d,0.),0).x;
    let nx1=oceanSampleNormalFoam(q+vec2f(d,0.),0).x;
    let nz0=oceanSampleNormalFoam(q-vec2f(0.,d),0).y;
    let nz1=oceanSampleNormalFoam(q+vec2f(0.,d),0).y;
    let curvature=(vec2f(nx1,nz1)-vec2f(nx0,nz0))/(2.*d);
    let focus=1./max(.22,abs((1.+curvature.x*depth*.5)*(1.+curvature.y*depth*.5)));
    radiance+=lamp.sun*max(0.,f.sun.y)*max(0.,focus-1.)*fade*.38;
  }
  return radiance;
}
@fragment fn coastBedFragment(input:SurfacePoint)->@location(0) vec4f {
  let p=input.world;let footprint=max(length(dpdx(p.xz)),length(dpdy(p.xz)));
  let w=coastWeights();let n=surfaceMaterialNormal(p,bedNormal(bedField(p.xz)),footprint,w);
  let delta=f.eye.xyz-p;let distance=length(delta);let v=delta/max(.001,distance);
  let lamp=surfLight(p);let wet=surfaceWetness(p,w,footprint);
  let roughness=mix(.74,.24+.19*w.w-.09*w.z,wet);
  let f0=wet*surfFresnel(dot(n,v),.028);
  let receiver=coastKey(p,n,lamp,footprint);
  let reflectance=skySpecular(reflect(-v,n),roughness)*f0;
  var lit=surfaceAlbedo(p,footprint,w)*receiver*mix(1.,.58,wet*(.75+.25*w.x+.25*w.w))*(1.-f0)
    +reflectance+surfGloss(n,v,lamp,roughness,.026)*(.11+.42*wet);
  if(waterEyeDepth()>0.){
    lit=surfUnderwater(lit*waterBeer(surfExtinction(w),max(0.,f.misc.y-p.y)/.76),distance,p.y,w,lamp);
  }else{lit=surfFar(lit,-v,distance);}
  return vec4f(displayRGB(lit),1.);
}
@fragment fn coastModelFragment(input:ModelPoint)->@location(0) vec4f {
  let p=input.world;let n=input.normal;let w=coastWeights();let lamp=surfLight(p);
  let delta=f.eye.xyz-p;let distance=length(delta);let v=delta/max(.001,distance);
  let rock=input.kind>1.5;let fp=max(length(dpdx(p)),length(dpdy(p)));
  let material=select(whiteAlbedo(input.kind),stoneColor(p,fp),rock);
  let wet=max(f.weather.z*.49,smoothstep(-.46,.01,f.misc.y-p.y));
  let r=mix(.67,select(.27,.20,rock),wet);
  let gloss=surfGloss(n,v,lamp,r,.031);
  var lit=material*surfLambert(n,lamp)*mix(1.,select(.78,.48,rock),wet)+gloss;
  if(waterEyeDepth()>0.){lit=surfUnderwater(lit,distance,p.y,w,lamp);}
  else{lit=surfFar(lit,-v,distance);}
  return vec4f(displayRGB(lit),1.);
}
@fragment fn coastWaterFragment(input:SurfacePoint)->@location(0) vec4f {
  let p=input.world;let fp=max(length(dpdx(input.base)),length(dpdy(input.base)));
  let h=bed(p.xz);let depth=p.y-h;let aa=clamp(fwidth(depth)*.68,.008,.135);
  let cover=smoothstep(-aa,.12+aa*.30,depth);
  if(cover<=0.){return vec4f(0.);}
  let delta=f.eye.xyz-p;let distance=length(delta);let v=delta/max(.001,distance);
  let w=coastWeights();let above=waterEyeDepth()<=0.;
  if(above && distance>32000.){return vec4f(displayRGB(surfFar(vec3f(0.),-v,distance)),1.);}
  let waves=surfaceWaveNormals(input.base,f.misc.y-h,fp);
  let capillary=surfCapillary(p.xz,fp,w,depth);let slope=waves.slope+capillary.xy+surfRain(p.xz,fp,depth);
  let up=normalize(vec3f(-slope.x,1.,-slope.y));
  let face=select(-up,up,above);
  let bias=smoothstep(.005,.12,abs(v.y))*(1.-smoothstep(-.30,.025,dot(face,v)));
  let n=normalize(mix(face,vec3f(0.,select(-1.,1.,above),0.),bias*.85));
  let r=clamp(pow(.069*.069*.069*.069+.38*(waves.variance+capillary.z)+.007*f.weather.z,.25),.061,.48);
  let eta=select(waterToAirIOR,1./waterToAirIOR,above);
  let fresnel=surfDielectric(dot(n,v),eta);let ray=refract(-v,n,eta);
  let refl=reflect(-v,n);
  let lamp=surfLight(p);let scatter=surfScatter(lamp,w);let e=surfExtinction(w);
  if(!above){
    var window=vec3f(0.);
    if(fresnel<.999 && ray.y>0.){window=surfWindow(ray,r);}
    let reflected=mix(scatter,scatter*1.38,1.-smoothstep(.02,.88,abs(refl.y)));
    let tr=waterBeer(e,distance);
    return vec4f(displayRGB(mix(window,reflected,fresnel)*tr+scatter*(1.-tr)),cover);
  }
  let env=sharpEnvironment(normalize(vec3f(refl.x,max(.0002,refl.y),refl.z)),r);
  var through=scatter;
  if(depth<22. && distance<380. && ray.y<-.075){
    let inv=1./max(.15,-ray.y);
    let guess=p.xz+ray.xz*max(0.,depth)*inv;
    let floor=bedField(guess);let t=clamp((p.y-floor.x)*inv,0.,30.);
    let q=vec3f(guess.x,floor.x,guess.y);let tr=waterBeer(e,t);
    let floorFP=fp*(1.+.084*t);
    let source=surfaceAlbedo(q,floorFP,w)*coastKey(q,bedNormal(floor),lamp,floorFP);
    let attenuated=source*tr*waterBeer(e,max(0.,f.misc.y-q.y)/.76)*(1.-.53*w.z*smoothstep(.014,.20,depth));
    through=mix(attenuated+scatter*(1.-tr),scatter,max(smoothstep(12.,22.,depth),smoothstep(230.,380.,distance)));
  }
  let crest=smoothstep(.07,.96,input.displacement)*smoothstep(.11,.67,length(slope));
  let forward=pow(surfUnit(dot(-v,f.sun.xyz)),4.);
  through+=crest*forward*lamp.sun*waterBeer(e,.8+1.6*(1.-crest))*vec3f(.017,.068,.084);
  let direct=surfGloss(n,v,lamp,r,.02037)*(1.-.54*w.z);
  let potential=coastFoamPotential(p,h,depth,aa,input.displacement,w,waves.foam,slope);
  var foam=vec2f(0.,1.);
  if(potential>.024){foam=foamCells(input.base,fp,potential);}
  let foamLit=surfLambert(up,lamp)*vec3f(.72,.80,.83)*foam.y;
  let lit=mix(through*(1.-fresnel)+env*fresnel+direct,foamLit,foam.x);
  let opacity=cover*max(foam.x,mix(.32+.68*fresnel,1.,smoothstep(0.,.12,depth)));
  return vec4f(displayRGB(surfFar(lit,-v,distance)),opacity);
}
`,Mt=[{length:11.3,rotation:0},{length:43.7,rotation:.59},{length:157,rotation:-1.03},{length:491,rotation:1.41}],Ee=Mt.length,ei=3.3,ti=33*Math.PI/180,ai=[4,1,.25],ot=`const seaPatch=array<f32,4>(${Mt.map(t=>t.length.toFixed(1))});
const seaRotation=array<f32,4>(${Mt.map(t=>t.rotation.toFixed(2))});
fn seaRotate(p:vec2f,a:f32)->vec2f{return vec2f(cos(a)*p.x-sin(a)*p.y,sin(a)*p.x+cos(a)*p.y);}
fn shortShelter(depth:f32)->f32{return smoothstep(-.10,.47,depth)*(1.-.52*f.beds.z-.97*f.beds.w);}
fn seaShelter(depth:f32)->f32{return smoothstep(-0.29,0.82,depth)*(1.-0.89*f.beds.z-0.975*f.beds.w);}`,ra=2,Xa=`
fn oceanAtlasUv(worldXZ: vec2f, cascade: i32, side: f32) -> vec2f {
  let q = seaRotate(worldXZ, seaRotation[cascade]);
  let uv = fract(q / seaPatch[cascade] + vec2f(0.5));
  let pitch = side + ${ra}.0;
  return vec2f(uv.x, (f32(cascade) * pitch + 1.0 + uv.y * side) / (4.0 * pitch));
}
fn oceanSampleDisplacement(worldXZ: vec2f, cascade: i32) -> vec4f {
  return textureSampleLevel(dispMap, seaSampler, oceanAtlasUv(worldXZ, cascade, f32(textureDimensions(dispMap).x)), 0.0);
}
fn oceanSampleNormalFoam(worldXZ: vec2f, cascade: i32) -> vec4f {
  return textureSampleLevel(normMap, seaSampler, oceanAtlasUv(worldXZ, cascade, f32(textureDimensions(normMap).x)), 0.0);
}
`,ri=`${ue}${ot}
struct H0 { v: array<vec2f>, };
@group(1) @binding(0) var<storage, read_write> h0: H0;
const N: u32 = __N__;
const PI: f32 = 3.14159265359;
const G: f32 = 9.81;

fn hash(v:u32)->u32 {var x=(v^(v>>16u))*0x7feb352du;x=(x^(x>>15u))*0x846ca68bu;return x^(x>>16u);}
fn gaussian(seed:u32)->vec2f {
  let r=sqrt(-2.*log((f32(hash(seed+839u)>>8u)+0.5)/16777216.));
  let phi=2.*PI*f32(hash(seed+59843u)>>8u)/16777216.;
  return r*vec2f(cos(phi),sin(phi));
}
fn band(k:f32,c:u32)->f32 {
  let cuts=array<f32,3>(${ai.map(t=>t.toFixed(2))});var w=1.;
  if(c<3u){w*=smoothstep(cuts[c]*0.75,cuts[c]*1.25,k);}
  if(c>0u){w*=1.-smoothstep(cuts[c-1u]*0.75,cuts[c-1u]*1.25,k);}return w;
}
// S(omega) normalized to the requested variance Hs^2/16. The integral of the
// dimensionless JONSWAP shape at gamma=3.3 is 0.3049896.
fn jonswap(omega:f32,peak:f32,hs:f32)->f32 {
  let x=omega/peak; let inverse=1./x; let inverse2=inverse*inverse;
  let sigma=select(.09,.07,x<1.); let offset=(x-1.)/sigma;
  let peakEnhancement=pow(${ei},exp(-.5*offset*offset));
  return hs*hs*inverse2*inverse2*inverse*exp(-1.25*inverse2*inverse2)*peakEnhancement/(16.*.3049896*peak);
}
@compute @workgroup_size(8,8,1) fn main(@builtin(global_invocation_id) id:vec3u){
  let c=id.z;let index=(c*N+id.y)*N+id.x;let dk=2.*PI/seaPatch[c];
  let q=select(vec2f(id.xy),vec2f(id.xy)-f32(N),id.xy>vec2u(N/2u));let k=seaRotate(q*dk,-seaRotation[c]);let m=length(k);
  if(m==0.||any(id.xy==vec2u(N/2u))){h0.v[index]=vec2f(0.);return;}
  let speed=length(f.wind.xy);
  let windDirection=select(vec2f(1.,0.),f.wind.xy/max(speed,0.001),speed>0.001);
  let swellDirection=seaRotate(windDirection,${ti.toFixed(8)});
  let kh=m*72.; let th=tanh(kh); let omega=sqrt(G*m*th);
  let groupSpeed=0.5*G*(th+kh*(1.-th*th))/omega;
  let depthFrequency=omega*sqrt(72./G);
  // TMA finite-depth correction and polar Jacobian d(omega)/dk / |k|.
  let tma=select(1.-0.5*pow(max(2.-depthFrequency,0.),2.),0.5*depthFrequency*depthFrequency,depthFrequency<1.);
  let cellArea=band(m,c)*tma*groupSpeed*dk*dk/m;
  // With positive time in exp(i*(k*x + omega*t)), propagation is toward -k.
  let aw=max(0.,dot(-k/m,windDirection));let asw=max(0.,dot(-k/m,swellDirection));
  let aw2=aw*aw;let asw4=asw*asw*asw*asw;
  let windSpread=.06/(2.*PI)+.94*aw2*aw2*8./(3.*PI);
  let swellSpread=asw4*asw4*128./(35.*PI);
  let windPeak=.855*G/clamp(speed,.5,18.);
  let windHeight=.46*pow(speed/5.,1.53);
  let swellHeight=mix(.26,.64,smoothstep(0.,17.,speed));
  let windVariance=cellArea*windSpread*jonswap(omega,windPeak,windHeight);
  let swellVariance=cellArea*swellSpread*jonswap(omega,2.*PI/10.5,swellHeight);
  // Independent seeds preserve the two spectra's variance when they overlap.
  h0.v[index]=.5*(gaussian(index)*sqrt(windVariance)+gaussian(index^0x9e3779b9u)*sqrt(swellVariance));
}
`,ii=`${ue}${ot}
struct H0 { v: array<vec2f>, };
struct Spectrum { v: array<vec4f>, };
@group(1) @binding(0) var<storage, read> h0: H0;
@group(1) @binding(1) var<storage, read_write> spectrum: Spectrum;
const N: u32 = __N__;
const PI2: f32 = 6.28318530718;
const G: f32 = 9.81;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  if (gid.x >= N || gid.y >= N || gid.z >= 4u) { return; }
  let c = gid.z;
  let index = c * N * N + gid.y * N + gid.x;
  let ix = i32(gid.x);
  let iy = i32(gid.y);
  let sx = select(f32(gid.x), f32(gid.x) - f32(N), gid.x > N / 2u);
  let sy = select(f32(gid.y), f32(gid.y) - f32(N), gid.y > N / 2u);
  let lengths = seaPatch;
  let rotations = seaRotation;
  let a = rotations[c];
  let cs = cos(a);
  let sn = sin(a);
  let kk = PI2 * vec2f(sx, sy) / lengths[c];
  let kmag=max(length(kk),1e-8);let omega=sqrt(G*kmag*tanh(kmag*72.));
  let h=h0.v[index];let neg=h0.v[c*N*N+((N-gid.y)%N)*N+((N-gid.x)%N)];
  let t=omega*f.eye.w;let co=cos(t);let si=sin(t);
  let ht=vec2f((h.x+neg.x)*co-(h.y+neg.y)*si,(h.x-neg.x)*si+(h.y-neg.y)*co);
  let unit=kk/kmag;
  spectrum.v[index]=vec4f(ht,unit.y*ht.x+unit.x*ht.y,unit.y*ht.y-unit.x*ht.x);
}
`;function si(t){if(t!==128&&t!==256)throw new RangeError("Ocean FFT resolution must be 128 or 256");return`
const N: u32 = ${t}u;
const LOG_N: u32 = ${Math.log2(t)}u;
const PI2: f32 = 6.28318530718;
@group(0) @binding(0) var<storage, read> source: array<vec4f>;
@group(0) @binding(1) var<storage, read_write> destination: array<vec4f>;
var<workgroup> samples: array<vec4f, ${t}>;
var<workgroup> twiddles: array<vec2f, ${t/2}>;

fn cmul(a:vec2f,b:vec2f)->vec2f {return vec2f(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}

@compute @workgroup_size(${t/2})
fn main(@builtin(local_invocation_index) lane: u32, @builtin(workgroup_id) group: vec3u) {
  let row=group.x;
  let base=group.y*N*N;
  let sourceRow=base+row*N;
  samples[reverseBits(2u*lane)>>(32u-LOG_N)]=source[sourceRow+2u*lane];
  samples[reverseBits(2u*lane+1u)>>(32u-LOG_N)]=source[sourceRow+2u*lane+1u];
  let angle=PI2*f32(lane)/f32(N);
  twiddles[lane]=vec2f(cos(angle),sin(angle));
  workgroupBarrier();
  for(var stage=0u;stage<LOG_N;stage++) {
    let span=1u<<stage;
    let j=lane&(span-1u);
    let i=(lane-j)*2u+j;
    let w=twiddles[j*(N/(span*2u))];
    let a=samples[i];
    let b=samples[i+span];
    let bw=vec4f(cmul(b.xy,w),cmul(b.zw,w));
    // Each invocation exclusively owns its pair during a stage.
    samples[i]=a+bw;
    samples[i+span]=a-bw;
    workgroupBarrier();
  }
  destination[base+(2u*lane)*N+row]=samples[2u*lane];
  destination[base+(2u*lane+1u)*N+row]=samples[2u*lane+1u];
}
`}const ni=`${ue}${ot}
struct Spectrum { v: array<vec4f>, };
@group(1) @binding(0) var<storage, read> spatial: Spectrum;
// Pack both signed fields in storage buffers, then transfer to ordinary 2D textures.
// This avoids storage-image array writes and typed array sampling in the Metal path.
@group(1) @binding(1) var<storage, read_write> displacementPixels: array<vec2u>;
@group(1) @binding(2) var<storage, read_write> normalPixels: array<vec2u>;
@group(1) @binding(3) var<storage, read_write> foam: array<f32>;
struct Params { n: u32, pad0: u32, pad1: u32, pad2: u32, };
@group(1) @binding(4) var<uniform> p: Params;

fn packPixel(v:vec4f)->vec2u{return vec2u(pack2x16float(v.xy),pack2x16float(v.zw));}
fn writePixel(i:u32,d:vec2u,m:vec2u){displacementPixels[i]=d;normalPixels[i]=m;}
fn cell(c:u32,x:u32,y:u32)->vec4f{return spatial.v[(c*p.n+y%p.n)*p.n+x%p.n];}
@compute @workgroup_size(8,8,1) fn main(@builtin(global_invocation_id) gid:vec3u){
 let c=gid.z;let x=gid.x;let y=gid.y;let h=cell(c,x,y);let scale=0.5*f32(p.n)/seaPatch[c];
 let dx=(cell(c,x+1u,y)-cell(c,x+p.n-1u,y))*scale;let dz=(cell(c,x,y+1u)-cell(c,x,y+p.n-1u))*scale;
 let chop=-1.52;let jac=(1.+chop*dx.z)*(1.+chop*dz.w)-chop*chop*dz.z*dx.w;
 let fold=1.-smoothstep(0.44,0.77,jac);let index=(c*p.n+y)*p.n+x;
 let newFoam=max(fold,foam[index]*exp(-f.forward.w*0.78));foam[index]=newFoam;
 let push=seaRotate(h.zw*chop,-seaRotation[c]);let displacement=vec3f(push.x,h.x,push.y);
 let normal=vec3f(seaRotate(vec2f(dx.x,dz.x),-seaRotation[c])/max(0.52,jac),newFoam);

  let d=packPixel(vec4f(displacement,1.));let m=packPixel(vec4f(normal,1.));
  let base=c*(p.n+${ra}u)*p.n+x;
  writePixel(base+(y+1u)*p.n,d,m);
  if(y==p.n-1u){writePixel(base,d,m);}
  if(y==0u){writePixel(base+(p.n+1u)*p.n,d,m);}
}
`,oi=`${ue}${wt}${jt}${ot}
@group(1) @binding(0) var dispMap: texture_2d<f32>;
@group(1) @binding(1) var normMap: texture_2d<f32>;
@group(1) @binding(2) var<storage, read_write> probes: array<vec4f>;
@group(1) @binding(3) var seaSampler:sampler;
${Xa}${Va}
fn writeProbe(index:u32,worldXZ:vec2f){
  // Invert the small choppy horizontal shift so the probe stays at the
  // requested Eulerian XZ, instead of riding the displaced mesh vertex.
  var p=worldXZ;
  for(var i=0u;i<3u;i++) {
    let d=surfaceWaveDisplacement(p,f.misc.y-bed(p),0.);
    p=worldXZ-d.xz;
  }
  let depth=f.misc.y-bed(p);
  let waveHeight=surfaceWaveDisplacement(p,depth,0.).y;
  var foam=surfaceWaveNormals(p,depth,0.).foam;
  let sea=f.misc.y+waveHeight;
  var floorHeight=bed(worldXZ);
  if(f.beds.z>.5){floorHeight=poolProbeFloor(worldXZ,sea,floorHeight);}
  let depthBelowSea=max(0.,sea-floorHeight);
  let wet=vec3f(worldXZ.x,sea,worldXZ.y);
  foam=max(foam,rockWash(wet,waveHeight));
  foam=max(foam,(f.beds.y+f.misc.x)*(1.-smoothstep(.02,.46,abs(depthBelowSea-.07)))*smoothstep(-.03,.12,waveHeight)*select(0.,1.,depthBelowSea>0.));
  probes[index*2u]=vec4f(worldXZ.x,sea,worldXZ.y,waveHeight);
  probes[index*2u+1u]=vec4f(depthBelowSea,foam,f.eye.w,0.);
}
@compute @workgroup_size(1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  if (gid.x != 0u) { return; }
  // Sample at fixed fractional texel positions independently of terrain and camera.
  // Alpha markers distinguish a transferred field from an untouched/zero texture.
  for(var c=0;c<4;c++){
    var energy=vec2f(0.);var valid=0.;
    for(var i=0u;i<32u;i++){
      let q=(vec2f(vec2u((i*13u)%37u,(i*17u)%41u))+vec2f(0.39,0.61))/vec2f(37.,41.)-0.5;
      let p=seaRotate(q*seaPatch[c],-seaRotation[c]);
      let d=oceanSampleDisplacement(p,c);let n=oceanSampleNormalFoam(p,c);
      if(d.w==1. && n.w==1. && abs(d.y)<=32. && all(abs(n.xy)<=vec2f(32.))){
        energy+=vec2f(d.y*d.y,dot(n.xy,n.xy));valid+=1.;
      }
    }
    probes[10+c]=vec4f(sqrt(energy/max(1.,valid)),valid,0.);
  }
  let r = 6.0;
  writeProbe(0u, f.eye.xz + vec2f(0.0, r));
  writeProbe(1u, f.eye.xz + vec2f(0.0, -r));
  writeProbe(2u, f.eye.xz + vec2f(r, 0.0));
  writeProbe(3u, f.eye.xz + vec2f(-r, 0.0));
  writeProbe(4u, f.eye.xz);
}
`,Ra=(t,e)=>t.replaceAll("__N__",String(e)),li=(t,e)=>Math.ceil(t/e),Pa=new WeakMap;function Ya(t){let e=Pa.get(t);if(!e){const a=GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT;e=t.createBindGroupLayout({label:"Ocean surface sampling",entries:[{binding:0,visibility:a,texture:{sampleType:"float"}},{binding:1,visibility:a,texture:{sampleType:"float"}},{binding:2,visibility:a,sampler:{type:"filtering"}}]}),Pa.set(t,e)}return e}function Ta(t,e){const a=e*8;return{position:[t[a],t[a+1],t[a+2]],height:t[a+3],depth:t[a+4],foam:t[a+5]}}async function Ea(t,e,a){const r=si(a),i=a*a*Ee,s=Ya(t),n=GPUShaderStage.COMPUTE,l=(k,E,P)=>({binding:k,visibility:n,buffer:{type:E,minBindingSize:P}}),o=k=>({binding:k,visibility:n,texture:{sampleType:"float"}}),h=k=>t.createBindGroupLayout({entries:k}),c=h([l(0,"uniform",kt)]),d=h([l(0,"storage")]),v=h([l(0,"read-only-storage"),l(1,"storage")]),f=h([l(0,"read-only-storage"),l(1,"storage")]),m=h([l(0,"read-only-storage"),l(1,"storage"),l(2,"storage"),l(3,"storage"),l(4,"uniform",16)]),p=(k,E,P)=>t.createComputePipelineAsync({label:k,layout:t.createPipelineLayout({bindGroupLayouts:P}),compute:{module:t.createShaderModule({code:E,label:k}),entryPoint:"main"}}),[x,w,b,z]=await Promise.all([p("ocean-init",Ra(ri,a),[c,d]),p("ocean-evolve",Ra(ii,a),[c,v]),p("ocean-fft",r,[f]),p("ocean-post",ni,[c,m])]),A=[],S=(k,E,P,R=!1)=>{const B=t.createBuffer({label:k,size:E,usage:P,mappedAtCreation:R});return A.push(B),B},q=()=>{for(const k of A)k.destroy();A.length=0};try{const k=GPUBufferUsage.STORAGE,E=S("ocean-h0",i*8,k),P=S("ocean-spectrum-a",i*16,k),R=S("ocean-transposed-spectrum-b",i*16,k),B=S("ocean-foam",i*4,k),U=(a+ra)*Ee,I={width:a,height:U,depthOrArrayLayers:1},G=a*8,V=O=>S(O,G*U,k|GPUBufferUsage.COPY_SRC),K=O=>{const W=t.createTexture({label:O,size:I,format:"rgba16float",usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});return A.push(W),W},H=V("ocean-displacement-pixels"),Q=V("ocean-normal-foam-pixels"),ne=K("ocean-displacement"),X=K("ocean-normal-foam"),J=ne.createView(),oe=X.createView(),T=t.createSampler({addressModeU:"repeat",magFilter:"linear",minFilter:"linear"}),C=(O,W)=>t.createBindGroup({layout:O,entries:W.map((ie,se)=>({binding:se,resource:ie}))}),u=C(s,[J,oe,T]),y=C(c,[{buffer:e,size:kt}]),g=C(d,[{buffer:E}]),M=C(v,[{buffer:E},{buffer:P}]),_=[C(f,[{buffer:P},{buffer:R}]),C(f,[{buffer:R},{buffer:P}])],F=S("ocean-post-params",16,GPUBufferUsage.UNIFORM,!0);new Uint32Array(F.getMappedRange())[0]=a,F.unmap();const fe=C(m,[{buffer:P},{buffer:H},{buffer:Q},{buffer:B},{buffer:F}]),Ne=(10+Ee)*16,we=li(a,8);let lt=1/0,Xe=1/0,he=!1,Ye=!1,Oe=!1,ct=!1,ge=null,Ke=null,Ze=null,Qe=0,Ae=null,xe;const Ft=async()=>{const O=h([o(0),o(1),l(2,"storage"),{binding:3,visibility:n,sampler:{type:"filtering"}}]),W=await p("ocean-probe",oi,[c,O]);if(he)return;const ie=S("ocean-probe-out",Ne,k|GPUBufferUsage.COPY_SRC),se=S("ocean-probe-readback",Ne,GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST),Je=C(O,[J,oe,{buffer:ie},T]);xe={pipeline:W,group:Je,output:ie,readback:se}},Re=(O,W,ie,se,Je,Ct=1,Bt=W.label)=>{const qe=O.beginComputePass({label:Bt});qe.setPipeline(W),ie.forEach((ut,dt)=>qe.setBindGroup(dt,ut)),qe.dispatchWorkgroups(se,Je,Ct),qe.end()};return{encode:(O,W,ie)=>{if(he)return;Math.hypot(W-lt,ie-Xe)>.09&&(Re(O,x,[y,g],we,we,Ee),lt=W,Xe=ie),Re(O,w,[y,M],we,we,Ee),Re(O,b,[_[0]],a,Ee,1,"ocean-fft-rows"),Re(O,b,[_[1]],a,Ee,1,"ocean-fft-columns"),Re(O,z,[y,fe],we,we,Ee),O.copyBufferToTexture({buffer:H,bytesPerRow:G},{texture:ne},I),O.copyBufferToTexture({buffer:Q,bytesPerRow:G},{texture:X},I);const se=performance.now();Oe=!1,Ye=!0,xe&&!Ae&&se>=Qe&&(Oe=!0,Qe=se+46,Re(O,xe.pipeline,[y,xe.group],1,1),O.copyBufferToBuffer(xe.output,0,xe.readback,0,Ne))},afterSubmit:async()=>{if(he||!Ye)return ge;if(!ct){ct=!0;try{await Ft()}catch(W){if(!he)throw W}return ge}if(Ae)return Ae;if(!Oe||!xe)return ge;const O=xe.readback;return Oe=!1,Ae=O.mapAsync(GPUMapMode.READ).then(()=>{if(he)return null;const W=new Float32Array(O.getMappedRange());try{return ge=[0,1,2,3].map(ie=>Ta(W,ie)),Ke={...Ta(W,4),time:W[38]},Ze=Mt.map((ie,se)=>({heightRms:W[40+4*se],slopeRms:W[41+4*se],validSamples:W[42+4*se]})),ge}finally{O.unmap()}}).catch(W=>{if(!he)throw W;return null}).finally(()=>{Ae=null}),Ae},getProbes:()=>ge,getCameraWaterLevel:()=>Ke,getField:()=>Ze,sampleLayout:s,sampleGroup:u,displacement:J,normalFoam:oe,destroy:()=>{he||(he=!0,q())}}}catch(k){throw q(),k}}const ci=`
@group(1) @binding(0) var dispMap: texture_2d<f32>;
@group(1) @binding(1) var normMap: texture_2d<f32>;
@group(1) @binding(2) var seaSampler: sampler;
`;function ui(t,e){const a=[],r=[],i=new Map,s=t/2,n=t/4;function l(o,h){const c=`${o},${h}`,d=i.get(c);if(d!==void 0)return d;const v=a.length/2;return a.push(o,h),i.set(c,v),v}for(let o=0;o<e;o+=1){const h=2**o;for(let c=-s;c<s;c+=1)for(let d=-s;d<s;d+=1){if(o>0&&d>=-n&&d<n&&c>=-n&&c<n)continue;const f=l(d*h,c*h),m=l((d+1)*h,c*h),p=l((d+1)*h,(c+1)*h),x=l(d*h,(c+1)*h);if(o>0&&c===n&&d>=-n&&d<n){const w=l((d+.5)*h,c*h);r.push(f,w,x,w,p,x,w,m,p)}else if(o>0&&d===-n-1&&c>=-n&&c<n){const w=l((d+1)*h,(c+.5)*h);r.push(f,m,w,f,w,x,w,p,x)}else if(o>0&&c===-n-1&&d>=-n&&d<n){const w=l((d+.5)*h,(c+1)*h);r.push(f,m,w,m,p,w,f,w,x)}else if(o>0&&d===n&&c>=-n&&c<n){const w=l(d*h,(c+.5)*h);r.push(f,m,w,m,p,w,w,p,x)}else r.push(f,m,p,f,p,x)}}return{vertices:new Float32Array(a),indices:new Uint16Array(r)}}const Da=[[-.5,0,-.5],[.5,0,-.5],[.5,0,.5],[-.5,0,.5],[-.5,1,-.5],[.5,1,-.5],[.5,1,.5],[-.5,1,.5]],di=[[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0],[4,7,6,5],[0,1,2,3]],La=[-1,-.87,-.69,-.51,-.35,-.25,-.2,-.03,.17,.27,.33,.53,.72,.88,1];function fi(){const t=[];function e(i,s,n,l){const o=i[s],h=i[n],c=i[l],d=h[0]-o[0],v=h[1]-o[1],f=h[2]-o[2],m=c[0]-o[0],p=c[1]-o[1],x=c[2]-o[2],w=v*x-f*p,b=f*m-d*x,z=d*p-v*m,A=Math.hypot(w,b,z);if(!(A<1e-8))for(const S of[o,h,c])t.push(...S,w/A,b/A,z/A)}for(const[i,s,n,l]of di)e(Da,i,s,n),e(Da,i,n,l);const a=t.length/6,r=24;for(let i=0;i<r;i++)for(let s=0;s<La.length-1;s++){const n=[];for(const[l,o]of[[0,0],[0,1],[1,1],[1,0]]){const h=2*Math.PI*(i+l)/r,c=La[s+o],d=c+.044*(1-c*c)*Math.sin(3*h+7*c);n.push(Tr(h,d))}e(n,0,1,2),e(n,0,2,3)}return{vertices:new Float32Array(t),boxVertexCount:a,rockVertexCount:t.length/6-a}}const Ka=t=>t.toFixed(5),Kt=Ve.map(([t,e,a,r,i,s,n])=>[t,a+s/2,e,i/2,s/2,n/2,r]),_a=t=>Kt.map(e=>`vec3f(${e.slice(t,t+3).map(Ka)})`).join(","),Fa=`
const BOX_COUNT=${Kt.length};
const poolCenters=array<vec3f,BOX_COUNT>(${_a(0)});
const poolExtents=array<vec3f,BOX_COUNT>(${_a(3)});
const poolKinds=array<f32,BOX_COUNT>(${Kt.map(t=>Ka(t[6])).join(",")});
struct PoolHit { normal:vec3f, travel:f32, kind:f32 }
// Slabs preserve all vertical risers, wall faces and the sides of submerged pillars.
fn poolRefract(p:vec3f,ray:vec3f,maxT:f32)->PoolHit {
  var hit=PoolHit(vec3f(0.,1.,0.),maxT,-1.);
  let s=coastModelScale(coastWeights().y);
  if(s<.015 || any(abs(p.xz)>vec2f(118.))){return hit;}
  let epsilon=select(vec3f(-1e-6),vec3f(1e-6),ray>=vec3f(0.));
  let inv=1./select(ray,epsilon,abs(ray)<vec3f(1e-6));
  for(var i=0;i<BOX_COUNT;i++){
    let center=vec3f(poolCenters[i].x,poolCenters[i].y*s,poolCenters[i].z);
    let e=poolExtents[i]*s;let t0=(center-e-p)*inv;let t1=(center+e-p)*inv;
    let a=min(t0,t1);let b=max(t0,t1);let t=max(a.x,max(a.y,a.z));
    if(t>.001 && t<hit.travel && t<=min(b.x,min(b.y,b.z))){
      hit=PoolHit(normalize(select(vec3f(0.),-sign(ray),a==vec3f(t))),t,poolKinds[i]);
    }
  }
  return hit;
}
fn poolLightVisibility(p:vec3f,n:vec3f,l:vec3f)->f32 {
  let s=coastModelScale(coastWeights().y);
  if(s<.015 || abs(p.x)>27. || p.z < -40. || p.z>19.){return 1.;}
  let o=p+n*.024;
  let tangent=normalize(vec3f(-l.z,.014,l.x));let across=cross(tangent,l);
  let a=poolRefract(o,l,55.).kind;
  let b=poolRefract(o,normalize(l+.025*tangent+.021*across),55.).kind;
  let c=poolRefract(o,normalize(l-.024*tangent-.016*across),55.).kind;
  return 1.-s*(.50*f32(a>=0.)+.25*f32(b>=0.)+.25*f32(c>=0.));
}
// Finite emitting patches on pool walls/roof are a soft first-bounce approximation.
// Integrating their solid angle prevents hard seams when walking up the steps.
fn poolBounce(p:vec3f,n:vec3f,l:vec3f)->vec3f {
  let s=coastModelScale(coastWeights().y);
  if(s<.015 || abs(p.x)>29. || p.z < -45. || p.z>25.){return vec3f(0.);}
  let facing=array<vec3f,4>(vec3f(-1.,0.,0.),vec3f(1.,0.,0.),vec3f(0.,0.,1.),vec3f(0.,-1.,0.));
  let sources=array<vec3f,4>(vec3f(14.35,2.1,clamp(p.z,-31.,8.)),vec3f(-17.45,1.3,clamp(p.z,-30.,7.)),
    vec3f(clamp(p.x,-16.,13.),1.8,-30.35),vec3f(clamp(p.x,7.3,17.2),4.3,clamp(p.z,-29.,4.)));
  var form=0.;
  for(var i=0u;i<4u;i++){
    let source=vec3f(sources[i].x,sources[i].y*s,sources[i].z);let d=source-p;
    let rr=dot(d,d);let v=d*inverseSqrt(max(.002,rr));let face=facing[i];
    let area=select(24.,8.,i==3u);
    form+=max(0.,dot(n,v))*max(0.,dot(face,-v))*area/(area+rr)*(.22+.78*max(0.,dot(face,l)));
  }
  let boundary=s*(1.-smoothstep(15.,26.,abs(p.x)))*smoothstep(-44.,-31.,p.z)*(1.-smoothstep(11.,24.,p.z));
  return vec3f(.84,.9,1.)*form*boundary*.22;
}
fn reefSceneDistance(p:vec3f)->f32 {
  return min(.48*(p.y-bedReef(p.xz)),reefRockDistance(p));
}
fn reefArchitecturalLight(p:vec3f,n:vec3f,l:vec3f)->vec2f {
  let start=p+n*.045;var penumbra=1.;var t=.105;
  for(var j=0;j<14;j++){
    let d=reefSceneDistance(start+l*t);penumbra=min(penumbra,8.*d/t);
    t+=clamp(d,.075,9.);if(d<.008||t>58.){break;}
  }
  var ao=0.;for(var j=1;j<=4;j++){
    let r=.16*f32(j*j);ao+=max(0.,r-reefSceneDistance(start+n*r))/(r*f32(j+1));
  }
  return vec2f(clamp(penumbra,0.,1.),clamp(1.-ao*.68,.32,1.));
}`;function gt(t,e,a,r){const i=t.createBuffer({label:e,usage:r,size:a.byteLength+3&-4,mappedAtCreation:!0});return new Uint8Array(i.getMappedRange()).set(new Uint8Array(a.buffer,a.byteOffset,a.byteLength)),i.unmap(),i}const xt=256;async function hi(t,e,a,r,i,s){const n=t.createBindGroupLayout({label:"Surface frame",entries:[{binding:0,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,buffer:{type:"uniform",minBindingSize:kt}},{binding:1,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:"float"}}]}),l=t.createPipelineLayout({label:"Surface layout",bindGroupLayouts:[n,Ya(t),Ha(t)]}),o=ot+ci+Xa+Va+Wa,h=t.createShaderModule({label:"Coast, salt flats and sea optics",code:ue+wt+Ua+o+Jr}),c=[{arrayStride:8,attributes:[{shaderLocation:0,offset:0,format:"float32x2"}]}],d=[{arrayStride:24,attributes:[{shaderLocation:0,offset:0,format:"float32x3"},{shaderLocation:1,offset:12,format:"float32x3"}]},{arrayStride:32,stepMode:"instance",attributes:[{shaderLocation:2,offset:0,format:"float32x4"},{shaderLocation:3,offset:16,format:"float32x4"}]}],v={color:{srcFactor:"src-alpha",dstFactor:"one-minus-src-alpha"},alpha:{srcFactor:"one",dstFactor:"one-minus-src-alpha"}},f=(u,y,g,M,_,F)=>t.createRenderPipelineAsync({label:y,layout:l,vertex:{module:u,entryPoint:g,buffers:_},fragment:{module:u,entryPoint:M,targets:[{format:r,blend:F}]},primitive:{topology:"triangle-list",cullMode:"none"},depthStencil:{format:"depth32float",depthWriteEnabled:!F,depthCompare:"greater-equal"}}),[m,p,x,w,b]=await Promise.all([f(h,"Open coast clipmap terrain","bedVertex","coastBedFragment",c),f(h,"Unoccluded solid materials","modelVertex","coastModelFragment",d),f(h,"Open coast wave optics","waterVertex","coastWaterFragment",c,v),i,s]),z=t.createTexture({label:"Reef ground shadow and AO",size:[xt,xt],format:"rgba8unorm",usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING}),A=z.createView(),S=[{binding:0,resource:{buffer:e,size:kt}},{binding:1,resource:A}],q=t.createBindGroup({label:"Surface frame",layout:n,entries:S}),k=ui(40,14),E=fi(),P=gt(t,"Stitched clipmap vertices",k.vertices,GPUBufferUsage.VERTEX),R=gt(t,"Stitched clipmap triangles",k.indices,GPUBufferUsage.INDEX),B=gt(t,"White model and reef facets",E.vertices,GPUBufferUsage.VERTEX),U=gt(t,"White model and reef placements",new Float32Array([...Ve,...Vt].flat()),GPUBufferUsage.VERTEX);let I=b,G=!1,V=!1,K=!1,H=!1,Q=1/0,ne=1/0,X=1/0,J=-1,oe,T;async function C(){if(G)return;const u=t.createShaderModule({label:"Architectural water and reef optics",code:ue+wt+jt+Fa+o+Qr}),y=t.createShaderModule({label:"Reef SDF illumination",code:ue+wt+jt+Fa+`
      @group(0) @binding(1) var outMap:texture_storage_2d<rgba8unorm,write>;
      @compute @workgroup_size(8,8) fn bakeRelief(@builtin(global_invocation_id) id:vec3u){
        let xz=((vec2f(id.xy)+.5)/vec2f(textureDimensions(outMap))-.5)*180.;
        let field=bedField(xz);let p=vec3f(xz.x,field.x,xz.y);let normal=bedNormal(field);
        let vis=reefArchitecturalLight(p,normal,select(f.moon.xyz,f.sun.xyz,f.sun.y>0.));
        textureStore(outMap,id.xy,vec4f(vis,0.,1.));
      }`}),[g,M,_,F]=await Promise.all([f(u,"Occluded pool and reef bed","bedVertex","bedFragment",c),f(u,"White architecture and fractured basalt","modelVertex","modelFragment",d),f(u,"Pool water and refracted walls","waterVertex","waterFragment",c,v),t.createComputePipelineAsync({layout:"auto",compute:{entryPoint:"bakeRelief",module:y}})]);if(G)return;const fe=t.createBindGroup({layout:F.getBindGroupLayout(0),entries:S});T={bed:g,model:M,water:_,relief:F,group:fe}}return{prepareDetail(){return oe??=C()},setOcean(u){I=u},encode(u,y){const g=y[52];if(K=y[50]>.05,H=g>.05,V=!!T&&(K||H),!T||g<.23){J=-1;return}const _=y[33]>0?32:36;if(Math.abs(g-J)<.065&&Math.hypot(y[_]-Q,y[_+1]-ne,y[_+2]-X)<.006)return;Q=y[_],ne=y[_+1],X=y[_+2],J=g;const F=u.beginComputePass({label:"Update reef relief"});F.setPipeline(T.relief),F.setBindGroup(0,T.group),F.dispatchWorkgroups(xt/8,xt/8),F.end()},draw(u){const y=V?T:void 0;u.setBindGroup(0,q),u.setBindGroup(1,I.sampleGroup),u.setBindGroup(2,w.sampleGroup),u.setPipeline(y?.bed??m),u.setVertexBuffer(0,P),u.setIndexBuffer(R,"uint16"),u.drawIndexed(k.indices.length),(K||H)&&(u.setPipeline(y?.model??p),u.setVertexBuffer(0,B),u.setVertexBuffer(1,U),K&&u.draw(E.boxVertexCount,Ve.length),H&&u.draw(E.rockVertexCount,Vt.length,E.boxVertexCount,Ve.length)),u.setPipeline(y?.water??x),u.setVertexBuffer(0,P),u.drawIndexed(k.indices.length)},destroy(){G=!0,z.destroy(),P.destroy(),R.destroy(),B.destroy(),U.destroy()}}}const L={submitted:0,completed:0,firstLightMs:0,firstFrameMs:0,firstGpuDoneMs:0,deviceReadyMs:0,pipelinesReadyMs:0,surfaceDetailMs:0,cloudsVisibleMs:0,cloudsFullMs:0,cpuMs:0,fps:0,frameMs:0,scale:1,shaderErrors:0,audioReady:!1,fftSize:0,fftPasses:0,cloudReadyProgress:0,cloudFade:0,underwaterDepth:0,seaLevel:0};class pi{constructor(e,a,r){this.canvas=e,this.world=a,this.audio=r}canvas;world;audio;device;context;format;uniform;bolts;depth;sky;ocean;surface;running=!1;disposed=!1;last=0;smoothed=0;fftSize=256;pendingSize=null;generation=0;weakAdapter=!1;autoScale=1;slowTime=0;fastTime=0;packed=new Float32Array(64);desiredSize(){return this.world.quality==="low"||this.weakAdapter&&this.world.quality==="auto"?128:256}firstLight;async start(){if(!navigator.gpu)throw new Error("WebGPU is not available.");const e=navigator.gpu.requestAdapter({powerPreference:"high-performance"});this.firstLight=Ir(this.canvas,this.world,()=>{L.firstLightMs=performance.now()});let a=performance.now();const r=i=>{this.running||this.disposed||(this.world.step(Math.min(.1,(i-a)/1e3)),a=i,this.audio.update(this.world.audioFrame,null),requestAnimationFrame(r))};requestAnimationFrame(r);try{await this.initialize(e)}catch(i){throw this.dispose(),i}}async initialize(e){window.__worldStats=L;const a=await e;if(!a)throw new Error("No WebGPU adapter.");this.weakAdapter=!!a.info?.isFallbackAdapter||matchMedia("(pointer:coarse)").matches&&navigator.hardwareConcurrency<=4,this.device=await a.requestDevice(),L.deviceReadyMs=performance.now(),this.device.addEventListener("uncapturederror",n=>{L.shaderErrors++,this.fail(n.error.message)}),this.device.lost.then(n=>{this.disposed||this.fail(`GPU device lost: ${n.message}`)});const r=this.canvas.getContext("webgpu");if(!r)throw new Error("No WebGPU canvas context.");this.context=r,this.format=navigator.gpu.getPreferredCanvasFormat(),this.uniform=this.device.createBuffer({size:256,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST,label:"frame-uniform"}),this.bolts=this.device.createBuffer({size:this.world.boltPoints.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST,label:"lightning channels"}),this.fftSize=this.desiredSize();const i=Zr(this.device,this.uniform,this.bolts,this.format),s=Ea(this.device,this.uniform,this.fftSize);try{[this.sky,this.ocean,this.surface]=await Promise.all([i,s,hi(this.device,this.uniform,this.bolts,this.format,i,s)])}catch(n){throw L.shaderErrors++,this.dispose(),n}this.disposed||(L.pipelinesReadyMs=performance.now(),L.fftSize=this.fftSize,L.fftPasses=2,this.running=!0,this.resize(),addEventListener("resize",this.resize,{passive:!0}),requestAnimationFrame(this.tick))}updateOcean(){const e=this.desiredSize();if(e===this.pendingSize)return;const a=++this.generation;this.pendingSize=null,e!==this.fftSize&&(this.pendingSize=e,Ea(this.device,this.uniform,e).then(r=>{if(this.disposed||a!==this.generation){r.destroy();return}const i=this.ocean;this.surface.setOcean(r),this.ocean=r,this.fftSize=e,L.fftSize=e,this.pendingSize=null,i.destroy()},r=>{a===this.generation&&!this.disposed&&this.fail(String(r))}))}resize=()=>{if(!this.running)return;this.updateOcean();const e=this.world.quality,a=Math.min(devicePixelRatio||1,2)*(e==="low"?.65:e==="auto"?this.autoScale:1),r=Math.min(this.device.limits.maxTextureDimension2D,Math.max(1,Math.floor(innerWidth*a))),i=Math.min(this.device.limits.maxTextureDimension2D,Math.max(1,Math.floor(innerHeight*a)));(this.canvas.width!==r||this.canvas.height!==i||!this.depth)&&(this.canvas.width=r,this.canvas.height=i,this.context.configure({device:this.device,format:this.format,alphaMode:"opaque",usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC}),this.depth?.destroy(),this.depth=this.device.createTexture({size:[r,i],format:"depth32float",usage:GPUTextureUsage.RENDER_ATTACHMENT,label:"world depth"})),this.sky.resize(r,i,e==="low"?4:e==="high"?2:3),this.world.resetHistory(),this.sky.invalidateHistory(),L.scale=a};tick=e=>{if(!this.running)return;const a=this.last?e-this.last:0;this.last=e;const r=performance.now();this.world.step(Math.min(.1,(a||16.667)/1e3),this.ocean.getCameraWaterLevel());const i=this.packed;this.world.pack(i,this.canvas.width,this.canvas.height,this.world.quality==="low"?0:this.world.quality==="high"?2:1);const s=this.device.queue;s.writeBuffer(this.uniform,0,i),i[55]>0&&s.writeBuffer(this.bolts,0,this.world.boltPoints),this.audio.update(this.world.audioFrame,this.ocean.getProbes());const n=this.device.createCommandEncoder({label:"nature frame"});this.ocean.encode(n,i[40],i[41]),this.sky.encode(n),this.surface.encode(n,i);const l=this.context.getCurrentTexture().createView(),o=n.beginRenderPass({colorAttachments:[{view:l,loadOp:"clear",storeOp:"store",clearValue:[0,0,0,1]}]});this.sky.draw(o),o.end();const h=n.beginRenderPass({colorAttachments:[{view:l,loadOp:"load",storeOp:"store"}],depthStencilAttachment:{view:this.depth.createView(),depthLoadOp:"clear",depthClearValue:0,depthStoreOp:"discard"}});this.surface.draw(h),h.end(),s.submit([n.finish()]);const c=this.ocean;c.afterSubmit().catch(v=>{this.running&&this.ocean===c&&this.fail(String(v))});const d=++L.submitted;(d===1||d%15===0)&&s.onSubmittedWorkDone().then(()=>{this.running&&(L.completed=d,d===1&&(L.firstGpuDoneMs=performance.now(),this.firstLight?.finish(),this.surface.prepareDetail().then(()=>{L.surfaceDetailMs=performance.now()},v=>{this.running&&(L.shaderErrors++,this.fail(String(v)))})))},()=>{}),a>0&&(this.smoothed=this.smoothed?.92*this.smoothed+.08*a:a,L.frameMs=this.smoothed,L.fps=1e3/this.smoothed),L.cpuMs=performance.now()-r,d===1&&(L.firstFrameMs=performance.now()),L.cloudReadyProgress=this.sky.cloudReadyProgress,L.cloudFade=this.sky.cloudFade,L.underwaterDepth=i[19],L.seaLevel=i[53],!L.cloudsVisibleMs&&L.cloudFade>0&&(L.cloudsVisibleMs=performance.now()),!L.cloudsFullMs&&L.cloudFade===1&&(L.cloudsFullMs=performance.now()),window.__worldProbes=this.ocean.getProbes(),window.__worldOceanField=this.ocean.getField(),this.world.quality==="auto"&&d>60&&a<125&&!document.hidden&&(this.slowTime=this.smoothed>19?this.slowTime+a:0,this.fastTime=this.smoothed<17?this.fastTime+a:0,(this.slowTime>1500&&this.autoScale>.65||this.fastTime>14e3&&this.autoScale<1)&&(this.autoScale=Math.max(.65,Math.min(1,this.autoScale+(this.slowTime>1500?-.12:.06))),this.slowTime=0,this.fastTime=0,this.resize())),requestAnimationFrame(this.tick)};fail(e){this.disposed||(this.dispose(),this.canvas.dispatchEvent(new CustomEvent("world-error",{detail:e})))}dispose(){this.firstLight?.dispose(),this.running=!1,this.disposed=!0,removeEventListener("resize",this.resize),this.depth?.destroy(),this.sky?.destroy(),this.ocean?.destroy(),this.surface?.destroy(),this.uniform?.destroy(),this.bolts?.destroy(),this.device?.destroy()}}const mi=new Set(["auto","low","medium","high"]),Za=["cloud","windSpeed","rain","storm"],vi=500;function yi(t){const[e,a,r]=t.camera.position,s={terrain:aa[t.terrain.weights.indexOf(Math.max(...t.terrain.weights))],time:t.time.toISOString(),lat:t.latitude,lon:t.longitude,flow:t.timeScale,live:+t.realTime,drift:+t.autoDrift,...Object.fromEntries(Za.map(n=>[n,t.baseline[n]])),x:e,y:a,z:r,yaw:t.camera.yaw,pitch:t.camera.pitch,fov:t.camera.fov,quality:t.quality};return new URLSearchParams(Object.entries(s).map(([n,l])=>[n,String(l)])).toString()}function gi(t){const e=new URLSearchParams(t.replace(/^#/,"")),a=(n,l,o,h)=>{const c=e.get(n);return c?.trim()&&Number.isFinite(+c)?Math.min(h,Math.max(o,+c)):l},r=new Nr({time:e.get("time")||void 0,latitude:a("lat",31.23,-90,90),longitude:a("lon",121.47,-180,180),timeScale:a("flow",1,0,3600)}),i=aa.find(n=>n===e.get("terrain"));i&&r.setTerrainPreset(i);for(const n of Za)r.baseline[n]=a(n,r.baseline[n],0,n==="windSpeed"?30:1);for(const[n,l]of["x","y","z"].entries())r.camera.position[n]=a(l,r.camera.position[n],-1e7,1e7);r.camera.yaw=a("yaw",r.camera.yaw,-1e9,1e9),r.camera.pitch=a("pitch",r.camera.pitch,-1.45,1.45),r.camera.fov=a("fov",r.camera.fov,35*Math.PI/180,105*Math.PI/180),e.get("live")==="1"&&r.setTimeScale("sync"),e.has("drift")&&(r.autoDrift=e.get("drift")==="1");const s=e.get("quality");return s&&mi.has(s)&&r.setQuality(s),r.resetHistory(),r}function xi(t,e,a){let r;const i=()=>{clearTimeout(r),r=void 0},s=()=>{i();const n=e(),l=`#${yi(t)}`;return n.hash!==l&&(n.hash=l,a(n)),n.href};return{cancel:i,flush:s,schedule(){i(),r=setTimeout(s,vi)},flushPending(){r!==void 0&&s()}}}const zt=document.documentElement.lang.startsWith("zh"),nt=document.querySelector("#app"),Fe=document.querySelector("#world-canvas"),Zt=document.querySelector("#start-card"),wi=document.querySelector("#start"),Na=document.querySelector("#start-title"),Qt=document.querySelector("#controls"),At=document.querySelector("#audio-unlock"),Ca=document.querySelector("#unsupported"),Qa=document.querySelector("#status"),Rt=matchMedia("(prefers-reduced-motion: no-preference)"),de=gi(location.hash),re=new yr,Ja=new pi(Fe,de,re),bi=new URLSearchParams(location.hash.slice(1)).has("x"),ia=document.querySelectorAll("[data-tool-language]"),ze=xi(de,()=>new URL(location.href),t=>{history.replaceState(history.state,"",t),Ba(t,ia)});let ye="prelaunch",Et=!1,je=0,er=!1,Be,Dt,$t=!1;const Lt=new AbortController,tr=new AbortController;function _t(){er=!0,je&&(cancelAnimationFrame(je),je=0,ye==="entered"&&ze.schedule())}function ar(){if(!Et||ye!=="entered"||er||bi||!Rt.matches)return;const[t,,e]=de.cameraBasis().forward;let a=0,r=0;const i=s=>{if(!Rt.matches){_t();return}a||=s;const n=Math.min(1,(s-a)/1200),l=n*n*(3-2*n),o=(l-r)*2.4;de.camera.position[0]+=t*o,de.camera.position[2]+=e*o,de.collideCamera(),r=l,n<1?je=requestAnimationFrame(i):(je=0,ze.schedule())};je=requestAnimationFrame(i)}function Si(t){_t();const e=Be?Number(getComputedStyle(Fe).opacity):1;Be?.cancel();const a=()=>{de.setTerrainPreset(t),Dt?.updateTerrain(),ze.schedule()};if(!Rt.matches||!Et){Be=void 0,a();return}const r=Fe.animate([{opacity:e},{opacity:.1}],{duration:110,fill:"forwards",easing:"ease-out"});Be=r,r.finished.then(()=>{Be===r&&(a(),Be=Fe.animate([{opacity:.1},{opacity:1}],{duration:170,easing:"ease-out"}),r.cancel())},()=>{})}function bt(){L.audioReady=re.isUnlocked,ye==="entered"&&(re.isUnlocked&&document.activeElement===At&&nt.focus({preventScroll:!0}),At.hidden=re.isUnlocked,Dt?.updateAudio())}function sa(){if(ye!=="entered"||re.isUnlocked)return;if($t){re.unlock();return}$t=!0,de.setAudioEnabled(!0),re.setEnabled(!0);const t=re.unlock();re.audioContext?.addEventListener("statechange",bt,{signal:tr.signal}),bt();const e=()=>{$t=!1,bt(),ye==="entered"&&!re.isUnlocked&&(Qa.textContent=zt?"声音尚未启用。可再次点击启用声音。":"Sound is not enabled. Use Enable sound to try again.")};t.then(e,e)}function ki(){if(!re.isUnlocked){sa();return}de.setAudioEnabled(!de.audio.enabled),re.setEnabled(de.audio.enabled),bt()}function Jt(){Na.classList.add("visually-hidden"),nt.prepend(Na),Zt.hidden=!0}function ea(t){if(ye==="failed")return;const e=ye==="entered";ye="failed",Lt.abort(),tr.abort(),_t(),Be?.cancel(),Dt?.destroy(),ze.cancel(),re.setEnabled(!1),Jt(),Fe.hidden=Qt.hidden=At.hidden=!0,Ca.hidden=!1,e&&Ca.focus({preventScroll:!0}),t!==void 0&&console.error(t)}function rr(){if(ye==="prelaunch"){if(ye="entered",Lt.abort(),sa(),nt.dataset.entered="",nt.focus({preventScroll:!0}),Fe.tabIndex=0,Zt.inert=!0,Rt.matches){const t=Zt.animate([{opacity:1},{opacity:0}],{duration:500,fill:"forwards",easing:"ease-out"});t.finished.then(()=>{Jt(),t.cancel()},()=>{})}else Jt();Dt=Ur(de,Fe,{root:Qt,lang:zt?"zh":"en",changeTerrain:Si,takeOver:_t,audioReady:()=>re.isUnlocked,onAudioToggle:ki,setSpatial:t=>re.setSpatial(t),setVolume:t=>re.setVolume(t),setQuality:()=>{Et&&Ja.resize()},onChange:ze.schedule,shareURL:ze.flush}),Qt.hidden=!1,Qa.textContent=zt?"已进入世界。按 H 打开控制。":"Entered the world. Press H for controls.",ar()}}wi.addEventListener("click",rr,{signal:Lt.signal});window.addEventListener("keydown",t=>{!t.repeat&&(t.key==="Enter"||t.key===" ")&&!Ht(t)&&(t.preventDefault(),rr())},{signal:Lt.signal});At.addEventListener("click",sa);Fe.addEventListener("world-error",t=>ea(t.detail));window.addEventListener("pagehide",ze.flushPending);document.addEventListener("visibilitychange",()=>{document.hidden&&ze.flushPending()});for(const t of ia)t.addEventListener("click",()=>{ye==="entered"&&ze.flush()});location.hash&&Ba(new URL(location.href),ia);document.querySelector('.skip-link[href="#app"]')?.addEventListener("click",t=>{t.preventDefault(),nt.focus()});navigator.gpu?Ja.start().then(()=>{Et=!0,ar()},ea):ea();if("serviceWorker"in navigator){const t=zt?"../":"./";navigator.serviceWorker.register(`${t}sw.js`,{scope:t}).catch(()=>{})}"modelContext"in document&&import(new URL("../webmcp.mjs",import.meta.url).href).then(({registerActions:e})=>e({solarPosition:Xt,lunarPosition:Yt})).catch(()=>{});
