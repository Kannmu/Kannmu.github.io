function Gi(e){const t=a=>`kannmu-games:${e}:${a}`,r=a=>`kannmu-tools:${e}:${a}`;return Object.freeze({get(a,i=null){try{const o=localStorage.getItem(t(a));if(o!==null)return JSON.parse(o)??i;const n=localStorage.getItem(r(a));return n===null?i:(localStorage.setItem(t(a),n),localStorage.removeItem(r(a)),JSON.parse(n)??i)}catch{return i}},set(a,i){try{return localStorage.setItem(t(a),JSON.stringify(i)),!0}catch{return!1}},remove(a){try{return localStorage.removeItem(t(a)),!0}catch{return!1}}})}async function Ni(e){if(!navigator.clipboard)throw new Error("Clipboard is unavailable");await navigator.clipboard.writeText(String(e))}function Za(e,t=document.querySelectorAll("[data-site-language]")){for(const r of t){const a=new URL(r.href);if(a.origin!==e.origin||a.pathname===e.pathname)continue;const i=a.searchParams.get("lang");a.search=e.search,a.searchParams.delete("lang"),i&&i===r.hreflang&&a.searchParams.set("lang",i),a.hash=e.hash,r.href=a.href}}const Ci={en:{copied:"Link copied.",manual:"Select and copy this link."},zh:{copied:"已复制链接。",manual:"请选择并复制此链接。"}};function Bi({status:e,field:t,reveal:r=t,copied:a,manual:i,clearAfter:o=0}){const n=e.ownerDocument,c=Ci[n.documentElement.lang.toLowerCase().startsWith("zh")?"zh":"en"];a??=c.copied,i??=c.manual;let s=0,f,l,u,d="";e.setAttribute("aria-atomic","true");function p(){l&&(l.removeAttribute("data-copied"),u===null?l.removeAttribute("title"):u!==void 0&&l.setAttribute("title",u),u=l=void 0)}function m({manualValue:w}={}){if(s++,clearTimeout(f),p(),w!==void 0&&!r.hidden){t.value=w;return}r.hidden=!0,t.value="",delete e.dataset.copyState,e.textContent=""}function h(w,P){d=P===d?`${P} `:P,e.dataset.copyState=w,e.textContent=d}async function x(w,{button:P,updateTitle:g=!1,retainManual:k=!1}={}){const z=++s,L=n.activeElement,_=String(w);clearTimeout(f),p();try{await Ni(_)}catch{if(z!==s)return;t.value=_,r.hidden=!1,h("manual",typeof i=="function"?i(_):i),n.activeElement===L&&(t.focus(),t.select());return}z===s&&(m({manualValue:k?_:void 0}),h("copied",typeof a=="function"?a(_):a),l=P,l?.setAttribute("data-copied",""),l&&g&&(u=l.getAttribute("title"),l.setAttribute("title",typeof a=="function"?a(_):a)),o>0&&(f=setTimeout(m,o)))}return{copy:x,reset:m}}function qi(e,{signal:t,allowed:r=()=>!0,canHold:a=()=>!0,onChange:i,onError:o,retryRawOnAnyError:n=!1,legacyTimeout:c=0}={}){const s=e.ownerDocument,f=s.defaultView,l=()=>s.pointerLockElement===e;let u,d=!1,p=!1,m=!1,h=!1;function x(){u?.timer!==void 0&&f.clearTimeout(u.timer),u=void 0}function w(){!m||u||p||h||(s.removeEventListener("pointerlockchange",g),s.removeEventListener("pointerlockerror",L))}function P(){u&&(u.cancelled=!0),!(p||!l()&&!d)&&(p=!0,l()&&(x(),h=!1,s.exitPointerLock()))}function g(){if(l()){if(p)return;if(m||h&&!u||u?.cancelled||!a()){P();return}x(),h=!1,d||(d=!0,i?.(!0,!1))}else{const b=d,T=p;p=d=!1,b&&!m&&i?.(!1,T),w()}}function k(b){u===b&&(x(),!b.cancelled&&!m&&o?.(),w())}function z(b,T){if(b.timer!==void 0&&f.clearTimeout(b.timer),b.timer=void 0,!r()||typeof e.requestPointerLock!="function"||typeof s.exitPointerLock!="function"){k(b);return}b.raw=T,b.promised=!1;const S=(E,R=!1)=>{u===b&&(T&&!b.cancelled&&(R||n||E?.name==="NotSupportedError")?z(b,!1):k(b))};b.reject=S;try{const E=T?e.requestPointerLock({unadjustedMovement:!0}):e.requestPointerLock();typeof E?.then=="function"?(b.promised=!0,E.then(()=>{u===b&&(l()?g():k(b))},S)):c>0&&u===b&&b.reject===S&&(b.timer=f.setTimeout(()=>{if(!(u!==b||b.reject!==S)){if(l()){g();return}h=!0,k(b)}},c))}catch(E){S(E)}}function L(){u&&!u.promised&&u.reject(void 0,!0)}s.addEventListener("pointerlockchange",g),s.addEventListener("pointerlockerror",L);function _(){m=!0,P(),w()}return t?.aborted?_():t?.addEventListener("abort",_,{once:!0}),{get locked(){return l()},get active(){return d&&l()&&!p},get engaged(){return l()||d||p},get busy(){return!!u||p||l()},request(){m||this.busy||!a()||z(u={cancelled:!1},!0)},release:P}}const ct=4,nr=8,Ui=64,Wi=343,$i=ct+ct+1+nr,wr=$i,ae=(e,t=0)=>{const r=Number(e);return Number.isFinite(r)?r:t};function $e(e,t=[0,0,0]){return!Array.isArray(e)||e.length<3?t:[ae(e[0]),ae(e[1]),ae(e[2])]}function Ee(e){return Math.min(1,Math.max(0,ae(e)))}function wt(e,t){return Math.hypot(e[0]-t[0],e[1]-t[1],e[2]-t[2])}const Hi=256;function ua(e,t){if(!Array.isArray(e)||!e.length)return[$e(t)];const r=Math.min(e.length,Hi);return Array.from({length:r},(a,i)=>$e(e[Math.round(i*(e.length-1)/Math.max(1,r-1))]))}function Yt(e,t,r){return[e[0]+(t[0]-e[0])*r,e[1]+(t[1]-e[1])*r,e[2]+(t[2]-e[2])*r]}function da(e){const t=[e[0]],r=[0];for(const a of e.slice(1)){const i=wt(t[t.length-1],a);!(i>1e-8)||!Number.isFinite(i)||(t.push(a),r.push(r[r.length-1]+i))}return{points:t,arc:r,length:r[r.length-1]}}function pa(e,t,r,a){const{points:i,arc:o,length:n}=e;if(n===0){const s=wt(i[0],t);return[{position:i[0],near:s,far:s,weight:a,arc:0}]}let c=0;return Array.from({length:r},(s,f)=>{const l=n*f/r,u=n*(f+1)/r,d=(l+u)/2;let p=1/0,m=0,h=i[c];for(;c<o.length-1&&o[c]<u;){const x=i[c],w=i[c+1],P=o[c],g=o[c+1],k=g-P;d>=P&&d<=g&&(h=Yt(x,w,(d-P)/k));const z=Math.max(0,(l-P)/k),L=Math.min(1,(u-P)/k),_=((t[0]-x[0])*(w[0]-x[0])+(t[1]-x[1])*(w[1]-x[1])+(t[2]-x[2])*(w[2]-x[2]))/(k*k);if(p=Math.min(p,wt(t,Yt(x,w,Math.max(z,Math.min(L,_))))),m=Math.max(m,wt(t,Yt(x,w,z)),wt(t,Yt(x,w,L))),g>u)break;c++}return{position:h,near:p,far:m,weight:a/r,arc:f/r}})}function Vi(e,t){const r=da(ua(e.segments,e.origin)),a=pa(r,t,Ui,1);for(const f of e.branches?.slice(0,5)??[]){const l=da(ua(f.points,e.origin)),u=Math.min(.09,.4*Ee(f.strength)*l.length/Math.max(1,r.length));u>0&&a.push(...pa(l,t,1,u))}const i=[];for(let f=1;f<r.points.length-1;f++){const l=r.points[f-1],u=r.points[f],d=r.points[f+1],p=(r.arc[f]-r.arc[f-1])*(r.arc[f+1]-r.arc[f]),m=((u[0]-l[0])*(d[0]-u[0])+(u[1]-l[1])*(d[1]-u[1])+(u[2]-l[2])*(d[2]-u[2]))/p,h=wt(u,t);m<.96&&h<=1200&&i.push({position:u,distance:h,bend:Math.sqrt(Ee((1-m)*.5)),arc:r.arc[f]})}i.sort((f,l)=>f.distance-l.distance||l.bend-f.bend);const o=i[0],n=o&&i.find(f=>Math.abs(f.arc-o.arc)>=Math.max(32,r.length*.08)&&f.distance-o.distance>=Wi*.024),c=(o?n?[o,n]:[o]:[]).map(({position:f,distance:l,bend:u})=>({position:f,distance:l,bend:u})),s=e.strokes?.length?e.strokes.slice(0,3).map(f=>({delay:Ee(f.delay),strength:Ee(f.strength)})):[{delay:0,strength:1}];return{id:ae(e.id),end:e.end&&$e(e.end),age:Math.max(0,ae(e.age)),energy:Ee(e.energy),cells:a,kinks:c,strokes:s}}function ji(e,t,r,a){const i=273.15+Math.max(-40,Math.min(55,ae(r,15))),o=i/293.15,n=Math.max(800,Math.min(1200,ae(a,1013.25)))/1013.25,c=100*Ee(t)*10**(-6.8346*(273.16/i)**1.261+4.6151)/n,s=n*(24+40400*c*(.02+c)/(.391+c)),f=n*(9+280*c*Math.exp(-4.17*(o**(-1/3)-1)))/Math.sqrt(o),l=Math.max(0,Math.min(24e3,ae(e))),u=l*l;return 8.686*u*(184e-13*Math.sqrt(o)/n+o**-2.5*(.01275*Math.exp(-2239.1/i)/(s+u/s)+.1068*Math.exp(-3352/i)/(f+u/f)))}function Xi(e,t,r){if(typeof r!="function")return 0;const a=t[0]-e[0],i=t[2]-e[2],o=Math.hypot(a,i);if(!Number.isFinite(o)||o<1)return 0;const n=Math.min(16,Math.max(2,Math.ceil(o/5)));let c=0;const s=ae(r(e[0],e[2]),e[1]-1.5),f=ae(r(t[0],t[2]),t[1]-1.5);for(let l=1;l<n;l+=1){const u=l/n,d=e[0]+a*u,p=e[2]+i*u,m=e[1]+(t[1]-e[1])*u,h=ae(r(d,p),0),x=s+(f-s)*u;h>Math.max(m,x)-.25&&(c+=1)}return Math.min(1,c/Math.max(1,n-1))}function Yi(e){return{position:$e(e.position),height:ae(e.height),depth:Math.max(0,ae(e.depth)),foam:Ee(e.foam)}}function Zi(e,t=[],r,a=e?.lightning??e?.weather?.lightning){const i=e?.weather,o=e?.camera,n=$e(o?.position??e?.position),c=i?.wind??e?.wind,s=c&&typeof c=="object"&&"vector"in c?c:void 0,f=$e(s?s.vector:c),l=Math.max(0,ae(s?.speed,Math.hypot(f[0],f[1],f[2]))),u=[n[0]-f[0]*8,n[1]+2,n[2]-f[2]*8],d=e?.terrainHeight??e?.groundHeight,p=Xi(n,u,d),m=Ee(i?.humidity??e?.humidity??.5),h=ae(i?.temperature??e?.temperature,15),x=Math.max(800,Math.min(1200,ae(i?.pressure??e?.pressure,1013))),w=L=>ji(L,m,h,x),P=Array.isArray(a)?a.slice(-nr).map(L=>Vi(L,n)):[],g=e?.groundHeight??d,k=ae(e?.seaLevel),z=Array.from({length:ct},(L,_)=>{const b=t?.[_];if(b)return Yi(b);const T=_*Math.PI/2,S=n[0]+6*Math.sin(T),E=n[2]+6*Math.cos(T);return{position:[S,k,E],height:0,depth:g?Math.max(0,k-ae(g(S,E),k)):0,foam:0}});return{shore:Ee((e.terrainWeights?.[1]??0)+(e.terrainWeights?.[4]??0)),shelter:Ee((e.terrainWeights?.[2]??0)+(e.terrainWeights?.[3]??0)),elapsed:Math.max(0,ae(e?.elapsed)),listener:n,rain:Ee(i?.rain??e?.rain),humidity:m,temperature:h,pressure:x,absorption:[w(58),w(185),w(950),w(2950)],wind:{x:f[0],y:f[1],z:f[2],speed:l,gust:Ee(s?.gust),occlusion:p},waves:Ee(i?.waves?.energy??e?.waveEnergy),probes:z,lightning:P}}const Ki=new URL(""+new URL("audio.worklet-CHD2WwOi.js",import.meta.url).href,import.meta.url),Pt=2*ct+1,Ji=.8,Vr=(e,t=0)=>Number.isFinite(e)?e:t,Dt=e=>Math.min(1,Math.max(0,Vr(e)));function Lt(e,t,r){if(!e)return;const a=e.context.currentTime,i=e.gain;if(typeof i.cancelAndHoldAtTime=="function")i.cancelAndHoldAtTime(a);else{const o=Vr(i.value);i.cancelScheduledValues(a),i.setValueAtTime(o,a)}i.linearRampToValueAtTime(Dt(t),a+r)}function Qi(e,t,r,a){return{...Zi(e,t,void 0,a),spatial:r,forward:$e(e.forward,[0,0,-1]),up:$e(e.up,[0,1,0]),pool:Dt(e.terrainWeights?.[2]??0),reef:Dt(e.terrainWeights?.[4]??0)}}class eo{context;node;limiter;master;entry;split;mix;dry;wet;underwaterFilter;sources=[];thunderPans=[];latestFrame;latestProbes=[];lastPostedAt=-1/0;postedBolts=new Set;underwaterMix=0;enabled=!0;spatial=!0;volume=.65;entered=!1;disposed=!1;unlocking;workletUrl;ownsContext;constructor(t={}){this.context=t.context,this.ownsContext=!t.context,this.workletUrl=t.workletUrl??Ki}get isUnlocked(){return!!(this.entered&&this.context?.state==="running"&&!this.disposed)}get audioContext(){return this.context}unlock(){if(this.disposed)return Promise.resolve(!1);if(this.isUnlocked)return Promise.resolve(!0);if(this.unlocking)return this.context?.state==="suspended"&&this.context.resume().catch(()=>{}),this.unlocking;try{const t=this.context??=new AudioContext;if(t.state==="closed")return Promise.resolve(!1);const r=t.state==="running"?Promise.resolve():t.resume(),a=this.node?Promise.resolve():t.audioWorklet.addModule(this.workletUrl.toString());return this.unlocking=Promise.all([r,a]).then(()=>this.disposed||t.state!=="running"?!1:(this.node||this.createGraph(t),this.entered||(Lt(this.entry,1,Ji),this.entered=!0),this.latestFrame&&this.update(this.latestFrame,this.latestProbes),!0)).catch(()=>!1).finally(()=>{this.unlocking=void 0}),this.unlocking}catch{return Promise.resolve(!1)}}update(t,r=[]){if(this.disposed||(this.latestFrame=t,this.latestProbes=r??[],!this.node||this.context?.state!=="running"))return;const a=this.context.currentTime,i=t.lightning??t.weather?.lightning??[];if(a-this.lastPostedAt<1/30&&!i.some(f=>!this.postedBolts.has(f.id)))return;const o=i.slice(-nr).filter(f=>!this.postedBolts.has(f.id)),n=Qi(t,this.latestProbes,this.spatial,o);this.node.port.postMessage({type:"frame",frame:n}),this.lastPostedAt=a;for(const f of o)if(this.postedBolts.add(f.id),this.postedBolts.size>nr*8){const l=this.postedBolts.values().next();l.done||this.postedBolts.delete(l.value)}this.updatePositions(n);const c=Math.max(0,Vr(t.submergedDepth??0)),s=Dt(c/.09);(Math.abs(s-this.underwaterMix)>=.025||s!==this.underwaterMix&&(s===0||s===1))&&(this.underwaterMix=s,Lt(this.wet,s,.16),Lt(this.dry,1-s,.16))}setEnabled(t){this.enabled=!!t,Lt(this.master,this.enabled?this.volume:0,.09)}setSpatial(t){this.spatial!==t&&(this.spatial=t,this.sources.forEach(({gain:r,panner:a},i)=>{t?(this.split.disconnect(r,i),this.split.connect(a,i)):(this.split.disconnect(a,i),this.split.connect(r,i))}),this.lastPostedAt=-1/0)}setVolume(t){this.volume=Dt(t),this.enabled&&Lt(this.master,this.volume,.06)}dispose(){if(!this.disposed){this.disposed=!0,this.node?.port.postMessage({type:"reset"});for(const t of[this.node,this.limiter,this.split,this.mix,this.entry,this.master,this.dry,this.wet,this.underwaterFilter,...this.thunderPans])t?.disconnect();for(const{panner:t,gain:r}of this.sources)t.disconnect(),r.disconnect();this.sources.length=0,this.thunderPans.length=0,this.node=void 0,this.latestFrame=void 0,this.ownsContext&&this.context&&this.context.state!=="closed"&&this.context.close().catch(()=>{})}}createGraph(t){const r=this.mix=t.createGain();r.channelCount=2,r.channelCountMode="explicit";const a=this.master=t.createGain();a.gain.value=this.enabled?this.volume:0;const i=this.entry=t.createGain();i.gain.value=0;const o=this.dry=t.createGain(),n=this.wet=t.createGain();n.gain.value=0;const c=this.underwaterFilter=t.createBiquadFilter();c.type="lowpass",c.frequency.value=280,c.Q.value=-3.01;const s=new AudioWorkletNode(t,"kannmu-audio",{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[wr]}),f=this.limiter=new AudioWorkletNode(t,"kannmu-limiter",{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:"explicit"}),l=this.split=t.createChannelSplitter(wr);s.connect(l);for(let u=0;u<Pt;u++){const d=t.createPanner();d.panningModel="HRTF",d.distanceModel="inverse",d.refDistance=4,d.maxDistance=180,d.rolloffFactor=u===Pt-1?0:.55;const p=t.createGain();p.gain.value=u<ct?.79:.7,l.connect(this.spatial?d:p,u),d.connect(p).connect(r),this.sources.push({gain:p,panner:d})}for(let u=Pt;u<wr;u++){const d=t.createStereoPanner();d.pan.value=(u-Pt)%2?1:-1,l.connect(d,u),d.connect(r),this.thunderPans.push(d)}r.connect(o).connect(a),r.connect(c).connect(n).connect(a),a.connect(i).connect(f).connect(t.destination),this.node=s}updatePositions(t){const{listener:r,forward:a,up:i}=t,o=this.context.listener;o.positionX?(o.positionX.value=r[0],o.positionY.value=r[1],o.positionZ.value=r[2],o.forwardX.value=a[0],o.forwardY.value=a[1],o.forwardZ.value=a[2],o.upX.value=i[0],o.upY.value=i[1],o.upZ.value=i[2]):(o.setPosition(...r),o.setOrientation(...a,...i));const n=(l,u,d,p)=>{l.positionX?(l.positionX.value=u,l.positionY.value=d,l.positionZ.value=p):l.setPosition(u,d,p)};for(let l=0;l<ct;l++){const[u,d,p]=t.probes[l].position;n(this.sources[l].panner,u,d,p),n(this.sources[ct+l].panner,u,r[1]+1.2,p)}const{x:c,z:s,speed:f}=t.wind;n(this.sources[Pt-1].panner,r[0]-c/Math.max(1,f)*8,r[1]+2,r[2]-s/Math.max(1,f)*8)}}const to=new Set(["w","a","s","d","arrowup","arrowdown","arrowleft","arrowright"," ","q","c","e","shift"]),Ka='a[href], button, input, select, textarea, summary, [contenteditable]:not([contenteditable="false"]), [role="button"]',ro='input, select, textarea, [contenteditable]:not([contenteditable="false"])',ao='input:not([type="range"], [type="radio"], [type="checkbox"]), select, textarea, [contenteditable]:not([contenteditable="false"])',_r=(e,t,r)=>Math.min(r,Math.max(t,e)),io=1200,oo=250,Ja=.3,Qa=2.5,no={sensitivity:1};function so(e){const t=e;return{sensitivity:typeof t?.sensitivity=="number"&&Number.isFinite(t.sensitivity)?_r(t.sensitivity,Ja,Qa):no.sensitivity,invertY:t?.invertY===!0}}function er(e,t=Ka){return e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.target instanceof HTMLElement&&!!e.target.closest(t)}function ha(e){return"pointerType"in e&&!!e.pointerType&&e.pointerType!=="mouse"||!!e.sourceCapabilities?.firesTouchEvents}function lo(e,t,r,a){const{signal:i,onChange:o,takeOver:n,preferences:c,pad:s}=a,f=t.ownerDocument,l=f.defaultView,u=l.matchMedia("(pointer: coarse)"),d=new Set,p=new Map,m=new Map;let h,x=!1,w=-1/0;const P=(...y)=>+y.some(M=>d.has(M)||m.has(M)||[...p.values()].some(B=>B.key===M)),g=()=>{const y=P(" ","e"),M=P("q","c");e.setMovement(P("w","arrowup")-P("s","arrowdown"),P("d","arrowright")-P("a","arrowleft"),+(y>M),d.has("shift")),e.setDive(M>y)};function k(y,M){try{y.setPointerCapture(M)}catch{}}function z(y,M){y.hasPointerCapture(M)&&y.releasePointerCapture(M)}function L(){const y=h;h=void 0,y&&z(t,y.id)}function _(){d.size&&(d.clear(),g(),o())}function b(){const y=d.size||p.size||m.size;d.clear();for(const[M,{target:B}]of p)p.delete(M),z(B,M);for(const M of m.values())l.clearTimeout(M);m.clear(),y&&(g(),o()),L()}const T=a.createLock(t,{signal:i,legacyTimeout:800,canHold:()=>!u.matches&&r.hidden&&!f.hidden&&f.activeElement===t,onChange(y,M){y?L():(_(),M||(w=l.performance.now()+io)),a.onLockChange(y,!y&&!M)}});function S(y){!y.isTrusted||ha(y)||u.matches||l.performance.now()<w||T.request()}function E(y,M,B){if(!Number.isFinite(y)||!Number.isFinite(M)||!y&&!M||B&&Math.hypot(y,M)>oo)return;const X=c.sensitivity;let Y=y*(B?.00225:.004)*X,re=M*(B?.00225:.003)*X*(c.invertY?1:-1);if(B){const j=Math.min(1,.48/Math.hypot(Y,re));Y*=j,re*=j}n(),e.camera.yaw+=Y,e.camera.pitch=_r(e.camera.pitch+re,-1.45,1.45),o()}l.addEventListener("keydown",y=>{const M=y.key.toLowerCase();if(M==="escape"&&!T.engaged&&!er(y,"select")&&a.closeControls()){y.preventDefault();return}if(M==="h"&&!er(y,ao)){if(y.preventDefault(),y.repeat||!y.isTrusted)return;a.closeControls(!0)?S(y):(T.release(),a.openControls());return}const B=y.target instanceof Node&&r.contains(y.target),X=M===" "||M.startsWith("arrow");!to.has(M)||er(y,X?Ka:ro)||B&&X||(y.preventDefault(),!y.repeat&&(M!=="shift"&&n(),d.add(M),g()))},{signal:i}),l.addEventListener("keyup",y=>{d.delete(y.key.toLowerCase())&&(g(),o())},{signal:i});const R=()=>{b(),T.release()};l.addEventListener("blur",R,{signal:i}),l.addEventListener("pagehide",R,{signal:i}),f.addEventListener("visibilitychange",()=>{f.hidden&&R()},{signal:i}),f.addEventListener("focusin",y=>{y.target!==t&&(_(),T.release())},{signal:i}),u.addEventListener("change",()=>{u.matches&&T.release()},{signal:i}),i.addEventListener("abort",b,{once:!0}),f.addEventListener("mousemove",y=>{T.active&&!ha(y)&&E(y.movementX,y.movementY,!0)},{signal:i,passive:!0}),t.addEventListener("pointerdown",y=>{h||!y.isPrimary&&y.pointerType!=="touch"||y.button!==0||T.locked||(n(),y.pointerType==="touch"&&s&&(s.dataset.touchSeen=""),t.focus({preventScroll:!0}),x=!1,h={id:y.pointerId,x:y.clientX,y:y.clientY,travel:0},k(t,y.pointerId))},{signal:i}),t.addEventListener("pointermove",y=>{if(h?.id!==y.pointerId||T.locked)return;const M=y.clientX-h.x,B=y.clientY-h.y;h.x=y.clientX,h.y=y.clientY,h.travel+=Math.hypot(M,B),h.travel>5&&(x=!0),E(M,B,!1)},{signal:i}),t.addEventListener("click",y=>{if(!(!y.isTrusted||y.button!==0)){if(x){x=!1;return}a.closeControls(!0),S(y)}},{signal:i});const G=y=>{h?.id===y.pointerId&&L();const M=p.get(y.pointerId);M&&(p.delete(y.pointerId),z(M.target,y.pointerId),g(),o())};for(const y of["pointerup","pointercancel","lostpointercapture"])f.addEventListener(y,G,{signal:i});t.addEventListener("wheel",y=>{if(y.ctrlKey||!y.deltaY)return;n();const M=y.deltaMode===WheelEvent.DOM_DELTA_LINE?16:y.deltaMode===WheelEvent.DOM_DELTA_PAGE?t.clientHeight:1;e.camera.fov=_r(e.camera.fov+y.deltaY*M*8e-4,35*Math.PI/180,105*Math.PI/180),o()},{signal:i,passive:!0});for(const y of s?.querySelectorAll("[data-world-move]")??[]){const M=y.dataset.worldMove;y.addEventListener("pointerdown",B=>{!B.isTrusted||B.button!==0||(n(),p.set(B.pointerId,{key:M,target:y}),k(y,B.pointerId),g())},{signal:i}),y.addEventListener("click",B=>{!B.isTrusted||B.detail!==0||(n(),l.clearTimeout(m.get(M)),m.set(M,l.setTimeout(()=>{m.delete(M),g(),o()},180)),g())},{signal:i})}return{enter(y){t.focus({preventScroll:!0}),S(y)},release:T.release}}const tr=[-.73,-.57,-.67],rr=[.76,1.11,.65],ei=.105,ti=48,Er=.05,ri=.9,ai=.004,co=(e,t,r)=>Math.min(r,Math.max(t,e));function fo(e){const t=co((e-Er)/(ri-Er),0,1);return t*t*(3-2*t)}function uo(e){return e.map(([t,r,a,,i,o,n,c],s)=>({x:t,z:r,offset:(a+1)*.44,size:[i,o,n],cosine:Math.fround(Math.cos(c)),sine:Math.fround(Math.sin(c)),seed:.75+s*.625}))}function Qe(e,t,r){const a=Math.max(0,r-Math.abs(e-t));return Math.min(e,t)-a*a/(4*r)}function br(e){return Math.sqrt(e*e+.0081)}function ma(e){return e=Math.imul(e^e>>>16,2146121005),e=Math.imul(e^e>>>15,2221713035),((e^e>>>16)&65535)*(2/65535)-1}function va(e,t,r){const a=Math.floor(e),i=Math.floor(t),o=Math.floor(r),n=a+Math.imul(i,1543)+Math.imul(o,131071)|0,c=p=>p*p*(3-2*p),s=c(e-a),f=c(t-i),l=c(r-o),u=(p,m,h)=>p+(m-p)*h,d=p=>u(ma(p),ma(p+1),s);return u(u(d(n),d(n+1543),f),u(d(n+131071),d(n+132614),f),l)}function po(e,t,r,a){const i=4.4*t+.81*e-.61*r+.36*Math.sin(2.4*e+1.6*t+2.9*r+a),o=1.55*e+.12*t+.36*r+1.72*a,n=-.48*e-.17*t+1.42*r-.93*a;return .03*(.74-br(va(o,i,n)))+.012*(.67-br(va(2.04*o+.22*n+4.2,1.94*i-.18*o+a,2.03*n+.25*o-5.7)))+.014*(.68-br(Math.sin(2.75*i+a*.54)))}function Sr(e,t,r,a,i,o,n){const c=Math.abs(e),s=Math.abs(.5*e+.8660254*r),f=Math.abs(.5*e-.8660254*r),l=-Qe(-c,Qe(-s,-f,.033),.033)-a+.088*t,u=t-i-o*e-n*r;return-Qe(-l,-u,.104)}function ho(e,t){const[r,a,i]=e,o=r-.105*a+.048*Math.sin(3.3*a+2.2*i+t),n=i+.064*a+.043*Math.sin(2.8*a-2.6*r-t*.7),c=Sr(o+.196,a,n-.082,.344,.89+.047*Math.sin(t),.19,-.155),s=Sr(.927*(o-.191)-.375*(n-.078),a,.375*(o-.191)+.927*(n-.078),.304,.63+.067*Math.sin(1.7*t),-.155,.12),f=Sr(.974*(o-.027)+.227*(n+.199),a,-.227*(o-.027)+.974*(n+.199),.287,.75+.059*Math.sin(1.38*t+2.1),.11,.2),l=Qe(Qe(c,s,.067),f,.058);return-Qe(-l-po(r,a,i,t),a+.425,.084)}function mo([e,t,r]){const a=1.001*Math.hypot(Math.abs(e-.105*t)+.048*Math.abs(3.3*t+2.2*r),Math.abs(r+.064*t)+.043*Math.abs(2.8*t-2.6*e)),i=(l,u,d)=>Math.min(3*(l+u+d),3.464102*Math.hypot(l,u,d)),o=.36*Math.abs(2.4*e+1.6*t+2.9*r),n=4.4*t+.81*e-.61*r,c=1.55*e+.12*t+.36*r,s=-.48*e-.17*t+1.42*r,f=.03*i(Math.abs(c),Math.abs(n)+o,Math.abs(s))+.012*i(Math.abs(2.04*c+.22*s),Math.abs(1.94*n-.18*c)+1.94*o,Math.abs(2.03*s+.25*c))+.0385*(Math.abs(n)+o);return Math.max(a+.088*Math.abs(t),Math.abs(t)+.246*a)+f}function vo(e,t,r,a,i){const o=Qe(e,t,i),n=Math.abs(o)/Math.max(r,a,1e-8),c=Math.max(0,Math.abs(e-t)-i)/Math.max(r+a,1e-8),s=Math.abs(Math.min(e,t))/Math.max(e<=t?r:a,1e-8);return Math.max(n,Math.min(c,s))}function yo(e,t,r,a,i,o){const n=fo(a);if(n<ai)return r;let c=r;for(const s of i){const[f,l,u]=s.size.map(_=>_*n),d=e-s.x,p=t-s.z,m=(s.cosine*d+s.sine*p)/f,h=(s.cosine*p-s.sine*d)/u;if(m<tr[0]||m>rr[0]||h<tr[2]||h>rr[2])continue;const x=o(s.x,s.z)+s.offset*n,w=Math.min(f,l,u),P=ei,g=mo([0,1/l,0]),k=1/w;let z=x+rr[1]*l;const L=Math.max(c,x+tr[1]*l);for(let _=0;_<ti&&z>=L;_++){const b=ho([m,(z-x)/l,h],s.seed),T=(z-r)/w;if(Qe(b,T,P)<=4e-4){c=Math.max(c,z);break}z-=.97*vo(b,T,g,k,P)}}return c}const Ue=e=>e.toFixed(8),go=`
const REEF_LOCAL_MIN = vec3f(${tr.map(Ue)});
const REEF_LOCAL_MAX = vec3f(${rr.map(Ue)});
const REEF_JOIN = ${Ue(ei)};
const REEF_STEPS = ${ti}u;
const REEF_ACTIVE = ${Ue(ai)};
fn reefMorph(weight:f32)->f32 {return smoothstep(${Ue(Er)},${Ue(ri)},weight);}
fn reefSmin(a:f32,b:f32,k:f32)->f32 {
  let h=max(0.,k-abs(a-b));return min(a,b)-h*h/(4.*k);
}
fn reefRidge(x:f32)->f32 {return sqrt(x*x+.0081);}
fn reefFieldHash(cell:u32)->f32 {
  var key=(cell^(cell>>16u))*0x7feb352du;
  key=(key^(key>>15u))*0x846ca68bu;
  return f32((key^(key>>16u))&65535u)*(2./65535.)-1.;
}
fn reefValueLine(key:u32,x:f32)->f32 {return mix(reefFieldHash(key),reefFieldHash(key+1u),x);}
fn reefValue3(p:vec3f)->f32 {
  let i=vec3i(floor(p));let f0=fract(p);let s=f0*f0*(3.-2.*f0);
  let key=bitcast<u32>(i.x+1543*i.y+131071*i.z);
  return mix(mix(reefValueLine(key,s.x),reefValueLine(key+1543u,s.x),s.y),
    mix(reefValueLine(key+131071u,s.x),reefValueLine(key+132614u,s.x),s.y),s.z);
}
fn reefLayer(q:vec3f,seed:f32)->f32 {
  let g=dot(q,vec3f(.81,4.4,-.61))+.36*sin(dot(q,vec3f(2.4,1.6,2.9))+seed);
  let u=dot(q,vec3f(1.55,.12,.36))+1.72*seed;
  let w=dot(q,vec3f(-.48,-.17,1.42))-.93*seed;
  return .030*(.74-reefRidge(reefValue3(vec3f(u,g,w))))
    +.012*(.67-reefRidge(reefValue3(vec3f(2.04*u+.22*w+4.2,1.94*g-.18*u+seed,2.03*w+.25*u-5.7))))
    +.014*(.68-reefRidge(sin(2.75*g+.54*seed)));
}
fn reefColumn(x:f32,y:f32,z:f32,radius:f32,top:f32,tiltX:f32,tiltZ:f32)->f32 {
  let a=abs(x);let b=abs(.5*x+.8660254*z);let c=abs(.5*x-.8660254*z);
  let side=-reefSmin(-a,reefSmin(-b,-c,.033),.033)-radius+.088*y;
  return -reefSmin(-side,-(y-top-tiltX*x-tiltZ*z),.104);
}
fn reefLocal(q:vec3f,seed:f32)->f32 {
  let x=q.x;let y=q.y;let z=q.z;
  let u=x-.105*y+.048*sin(3.3*y+2.2*z+seed);
  let v=z+.064*y+.043*sin(2.8*y-2.6*x-seed*.7);
  let a=reefColumn(u+.196,y,v-.082,.344,.89+.047*sin(seed),.19,-.155);
  let b=reefColumn(.927*(u-.191)-.375*(v-.078),y,.375*(u-.191)+.927*(v-.078),.304,.63+.067*sin(1.7*seed),-.155,.12);
  let c=reefColumn(.974*(u-.027)+.227*(v+.199),y,-.227*(u-.027)+.974*(v+.199),.287,.75+.059*sin(1.38*seed+2.1),.11,.20);
  let bundle=reefSmin(reefSmin(a,b,.067),c,.058);
  return -reefSmin(-bundle-reefLayer(q,seed),y+.425,.084);
}
fn reefNoiseSlope(a:vec3f)->f32 {return min(3.*(a.x+a.y+a.z),3.464102*length(a));}
fn reefDirectionalBound(ray:vec3f)->f32 {
  let x=ray.x;let y=ray.y;let z=ray.z;
  let horizontal=1.001*length(vec2f(abs(x-.105*y)+.048*abs(3.3*y+2.2*z),abs(z+.064*y)+.043*abs(2.8*y-2.6*x)));
  let gw=.36*abs(dot(ray,vec3f(2.4,1.6,2.9)));let g=dot(ray,vec3f(.81,4.4,-.61));
  let u=dot(ray,vec3f(1.55,.12,.36));let w=dot(ray,vec3f(-.48,-.17,1.42));
  let strata=.030*reefNoiseSlope(vec3f(abs(u),abs(g)+gw,abs(w)))
    +.012*reefNoiseSlope(vec3f(abs(2.04*u+.22*w),abs(1.94*g-.18*u)+1.94*gw,abs(2.03*w+.25*u)))
    +.0385*(abs(g)+gw);
  return max(horizontal+.088*abs(y),abs(y)+.246*horizontal)+strata;
}
// Finite initial bounds are deliberately larger than all world ray ranges.
// A truly parallel component has an explicit containment test; no signed-epsilon bias.
fn reefRayBox(o:vec3f,r:vec3f)->vec2f {
  var range=vec2f(-1e20,1e20);
  for(var i=0u;i<3u;i++){
    if(r[i]==0.){
      if(o[i]<REEF_LOCAL_MIN[i] || o[i]>REEF_LOCAL_MAX[i]){return vec2f(1e20,-1e20);}
    }else{
      let a=(REEF_LOCAL_MIN[i]-o[i])/r[i];let b=(REEF_LOCAL_MAX[i]-o[i])/r[i];
      range=vec2f(max(range.x,min(a,b)),min(range.y,max(a,b)));
    }
  }
  return range;
}
fn reefTraceStep(a:f32,b:f32,bound:vec2f,k:f32)->f32 {
  let safe=abs(reefSmin(a,b,k))/max(1e-8,max(bound.x,bound.y));
  let sep=max(0.,abs(a-b)-k)/max(1e-8,bound.x+bound.y);
  let alone=abs(min(a,b))/max(1e-8,select(bound.y,bound.x,a<=b));
  return max(safe,min(sep,alone));
}
`;function xo(e){return go+`
const REEF_COUNT=${e.length}u;
struct ReefSpec { placement:vec4f, size:vec3f, yaw:vec2f }
const reefSpecs=array<ReefSpec,REEF_COUNT>(${e.map(({x:t,z:r,offset:a,size:i,cosine:o,sine:n,seed:c})=>`ReefSpec(vec4f(${[t,r,a,c].map(Ue)}),vec3f(${i.map(Ue)}),vec2f(${[o,n].map(Ue)}))`).join(",")});
struct ReefPose { center:vec3f, size:vec3f, yaw:vec2f, seed:f32, minSize:f32 }
fn reefWeight()->f32 {
  return max(f.misc.x,0.)/max(.00001,dot(max(f.beds,vec4f(0.)),vec4f(1.))+max(f.misc.x,0.));
}
fn reefPose(i:u32,s:f32)->ReefPose {
  let spec=reefSpecs[i];let p=spec.placement;let size=spec.size*s;
  return ReefPose(vec3f(p.x,bed(p.xy)+p.z*s,p.y),size,spec.yaw,p.w,min(size.x,min(size.y,size.z)));
}
fn reefLocalAxes(v:vec3f,yaw:vec2f)->vec3f {
  return vec3f(dot(yaw,v.xz),v.y,dot(yaw,v.zx*vec2f(1.,-1.)));
}
fn reefToVector(v:vec3f,yaw:vec2f)->vec3f {
  return vec3f(yaw.x*v.x-yaw.y*v.z,v.y,yaw.y*v.x+yaw.x*v.z);
}
fn reefToLocal(p:vec3f,r:ReefPose)->vec3f {return reefLocalAxes(p-r.center,r.yaw)/r.size;}
fn reefToWorld(q:vec3f,r:ReefPose)->vec3f {return r.center+reefToVector(q*r.size,r.yaw);}
fn reefParts(p:vec3f,q:vec3f,r:ReefPose)->vec2f {
  return vec2f(reefLocal(q,r.seed),(p.y-bed(p.xz))/r.minSize);
}
fn reefJoined(p:vec3f,r:ReefPose)->f32 {
  let parts=reefParts(p,reefToLocal(p,r),r);
  return reefSmin(parts.x,parts.y,REEF_JOIN);
}
fn reefNormal(p:vec3f,r:ReefPose,e:f32)->vec3f {
  // Central six samples in WORLD metres (includes inverse anisotropic transform and shelf).
  let x=vec3f(e,0.,0.);let y=vec3f(0.,e,0.);let z=vec3f(0.,0.,e);
  let n=vec3f(reefJoined(p+x,r)-reefJoined(p-x,r),reefJoined(p+y,r)-reefJoined(p-y,r),reefJoined(p+z,r)-reefJoined(p-z,r));
  return n*inverseSqrt(max(1e-14,dot(n,n)));
}
fn reefMorphShelfBound()->f32 {
  // Include the gradient-warped headland and the other blended beds.
  return mix(2.75,.81,reefWeight());
}
fn reefBedStepBound(ray:vec3f,r:ReefPose)->f32 {
  let w=reefWeight();
  return (abs(ray.y)+mix(2.75*length(ray.xz),.141*abs(ray.z),w))/r.minSize;
}
struct ReefHit { t:f32, ground:f32, instance:u32 }
const REEF_MISS=ReefHit(-1.,0.,0u);
fn reefMarch(o:vec3f,ray:vec3f,r:ReefPose,index:u32,minT:f32,maxT:f32,tolerance:f32,limit:u32)->ReefHit {
  let q0=reefToLocal(o,r);let v=reefLocalAxes(ray,r.yaw)/r.size;
  let box=reefRayBox(q0,v);var t=max(box.x,minT);let end=min(box.y,maxT);
  if(t>end){return REEF_MISS;}
  let bound=vec2f(reefDirectionalBound(v),reefBedStepBound(ray,r));
  let eps=clamp(tolerance/r.minSize,.0008,.0034);
  var anchor=t;var span=0.;var anchorSign=0.;var relax=2.1;var refined=false;
  for(var j=0u;j<REEF_STEPS;j++){
    if(j>=limit || t>end){break;}
    let p=o+ray*t;let q=q0+v*t;
    let parts=reefParts(p,q,r);let d=reefSmin(parts.x,parts.y,REEF_JOIN);
    let step=.97*reefTraceStep(parts.x,parts.y,bound,REEF_JOIN);
    // Enhanced sphere tracing: accept an over-relaxed probe only when the
    // two signed, conservative ray intervals overlap. Otherwise roll back to
    // the already certified endpoint; rejected probes count toward the cap.
    if(span>0. && (d*anchorSign<=0. || t-anchor>span+step)){
      t=anchor+span;span=0.;relax=1.12;continue;
    }
    if(abs(d)<=eps){
      // Do not redraw the ordinary shelf. Keep the true uplift (+ smooth rocky seam).
      if(parts.y<=min(eps*.42,.0006) || parts.x>=parts.y+REEF_JOIN){break;}
      // One local bracket per ray sharpens depth and avoids promoting an early
      // almost-tangent near miss to a surface metres ahead of the actual hit.
      if(!refined && j+1u<limit){
        refined=true;j++;
        let ahead=min(end,t+clamp(tolerance*3.,.018,.06));
        let farParts=reefParts(o+ray*ahead,q0+v*ahead,r);
        let farD=reefSmin(farParts.x,farParts.y,REEF_JOIN);
        if(d*farD<=0.){
          let w=abs(d)/max(1e-10,abs(d)+abs(farD));
          if(mix(parts.y,farParts.y,w)>0.){
            return ReefHit(mix(t,ahead,w),mix(parts.y,farParts.y,w)*r.minSize,index);
          }
        }
      }
      if(abs(d)<=eps*.24){return ReefHit(t,parts.y*r.minSize,index);}
    }
    anchor=t;span=step;anchorSign=sign(d);
    t=min(end,t+relax*step);
    if(t<=anchor){break;}
    if(t-anchor<=step){span=0.;}
    relax=min(3.2,relax+.16);
  }
  return REEF_MISS;
}
fn reefFootOverlaps(p:vec2f,i:u32,s:f32,margin:f32)->bool {
  let spec=reefSpecs[i];let d=p-spec.placement.xy;
  let q=vec2f(dot(spec.yaw,d),dot(spec.yaw,d.yx*vec2f(1.,-1.)));
  return all(q>=REEF_LOCAL_MIN.xz*spec.size.xz*s-vec2f(margin)) && all(q<=REEF_LOCAL_MAX.xz*spec.size.xz*s+vec2f(margin));
}
// Near-field wash / water coverage. Signed outside the shelf, true same zero
// as the proxy. Far-field sentinel is NOT a step distance; use reefSceneDistance.
fn reefRockDistance(p:vec3f)->f32 {
  let s=reefMorph(reefWeight());
  if(s<REEF_ACTIVE || any(abs(p.xz)>vec2f(85.))){return 1e3;}
  var d=1e3;let h=bed(p.xz);
  for(var i=0u;i<REEF_COUNT;i++){
    if(!reefFootOverlaps(p.xz,i,s,.72)){continue;}
    let r=reefPose(i,s);let q=reefToLocal(p,r);
    if(q.y<REEF_LOCAL_MIN.y-.72/r.size.y || q.y>REEF_LOCAL_MAX.y+.72/r.size.y){continue;}
    let a=reefLocal(q,r.seed);let b=(p.y-h)/r.minSize;
    // Outside the join band, do not report the ordinary shelf as rock/wash.
    let joined=select(a,reefSmin(a,b,REEF_JOIN),a<b+REEF_JOIN);
    d=min(d,joined*r.minSize);
  }
  return d;
}
// Conservative exterior estimate for the relief sampler; clamp its min step
// as appropriate for AO, not as a substitute for reefMarch primary depth.
fn reefSceneDistance(p:vec3f)->f32 {
  let s=reefMorph(reefWeight());let h=bed(p.xz);
  var d=(p.y-h)*inverseSqrt(1.+reefMorphShelfBound()*reefMorphShelfBound());
  if(s<REEF_ACTIVE){return d;}
  for(var i=0u;i<REEF_COUNT;i++){
    if(!reefFootOverlaps(p.xz,i,s,max(.12,d))){continue;}
    let r=reefPose(i,s);let q=reefToLocal(p,r);
    let gap=max(vec3f(0.),max(REEF_LOCAL_MIN-q,q-REEF_LOCAL_MAX));
    let bound=length(gap*r.size);
    if(bound>max(0.,d)){continue;}
    let n=reefSmin(reefLocal(q,r.seed),(p.y-h)/r.minSize,REEF_JOIN);
    d=min(d,n*r.minSize/2.95);
  }
  return d;
}
// Optional near-shore optical receiver. Limit travel before the bed/pool hit;
// exact ray-box intervals ensure distant rocks never execute an SDF loop.
fn reefTraceScene(o:vec3f,ray:vec3f,maxT:f32)->ReefHit {
  let s=reefMorph(reefWeight());var best=REEF_MISS;var end=maxT;
  if(s<REEF_ACTIVE || maxT<.012 || any(abs(o.xz)>vec2f(104.))){return best;}
  for(var i=0u;i<REEF_COUNT;i++){
    if(!reefFootOverlaps(o.xz,i,s,end*length(ray.xz))){continue;}
    let hit=reefMarch(o,ray,reefPose(i,s),i,.012,end,.016,24u);
    if(hit.t>=0.){best=hit;end=best.t;}
  }
  return best;
}
fn reefHitNormal(p:vec3f,hit:ReefHit)->vec3f {
  return reefNormal(p,reefPose(hit.instance,reefMorph(reefWeight())),.013);
}
fn reefGroundHeight(p:vec2f,base:f32)->f32 {
  let s=reefMorph(reefWeight());var highest=base;
  if(s<REEF_ACTIVE || any(abs(p)>vec2f(85.))){return highest;}
  for(var i=0u;i<REEF_COUNT;i++){
    if(!reefFootOverlaps(p,i,s,0.)){continue;}
    let r=reefPose(i,s);let top=r.center.y+REEF_LOCAL_MAX.y*r.size.y;
    let hit=reefMarch(vec3f(p.x,top,p.y),vec3f(0.,-1.,0.),r,i,0.,max(0.,top-highest),.001,REEF_STEPS);
    if(hit.t>=0.){highest=max(highest,top-hit.t);}
  }
  return highest;
}
`}function wo(e,t){let r=Math.imul(e,2654435761)^Math.imul(t,2246822519);return r=Math.imul(r^r>>>16,2146121005),r=Math.imul(r^r>>>15,2221713035),(r^r>>>16)>>>0}function Zt(e,t){const r=wo(e,t),a=r&1?-1:1,i=r&2?-1:1;return r&4?[a*Math.SQRT1_2,i*Math.SQRT1_2]:r&8?[a,0]:[0,i]}const ya=e=>e*e*e*(e*(6*e-15)+10),ga=e=>30*e*e*(e-1)*(e-1),qe=(e,t,r)=>e+(t-e)*r;function tt(e,t){const r=Math.floor(e),a=Math.floor(t),i=e-r,o=t-a,n=Zt(r,a),c=Zt(r+1,a),s=Zt(r,a+1),f=Zt(r+1,a+1),l=n[0]*i+n[1]*o,u=c[0]*(i-1)+c[1]*o,d=s[0]*i+s[1]*(o-1),p=f[0]*(i-1)+f[1]*(o-1),m=ya(i),h=ya(o),x=ga(i),w=ga(o),P=qe(l,u,m),g=qe(d,p,m);return[qe(P,g,h),qe(qe(n[0],c[0],m)+x*(u-l),qe(s[0],f[0],m)+x*(p-d),h),qe(qe(n[1],c[1],m),qe(s[1],f[1],m),h)+w*(g-P)]}const ii=[17.5,7,3.1,1.35];function oi(e,t){const[r,a,i]=tt(e*.006+23.2,t*.002-13.3),o=e*.011+21.71+r*.86,n=.011+.86*.006*a,c=.86*.002*i;let s=t-1.35,f=0,l=1;return ii.forEach((u,d)=>{const p=2**d,[m,h]=tt(o*p+d*9.3,17.21+d*7.7);s-=u*m,f-=u*h*p*n,l-=u*h*p*c}),[s,f,l]}const bo=`
fn noiseHash(cell:vec2i)->u32 {
  let bits=bitcast<vec2u>(cell);
  var h=(bits.x*0x9e3779b1u)^(bits.y*0x85ebca77u);
  h=(h^(h>>16u))*0x7feb352du;
  h=(h^(h>>15u))*0x846ca68bu;
  return h^(h>>16u);
}
fn noiseGradient(cell:vec2i)->vec2f {
  let h=noiseHash(cell);
  let signXY=select(vec2f(1.),vec2f(-1.),(vec2u(h)&vec2u(1u,2u))!=vec2u(0u));
  if((h&4u)!=0u){return signXY*.7071067812;}
  return signXY*select(vec2f(0.,1.),vec2f(1.,0.),(h&8u)!=0u);
}
fn noiseField(p:vec2f)->vec3f {
  let cell=vec2i(floor(p)); let uv=fract(p);
  let a=noiseGradient(cell); let b=noiseGradient(cell+vec2i(1,0));
  let c=noiseGradient(cell+vec2i(0,1)); let d=noiseGradient(cell+vec2i(1));
  let va=dot(a,uv);let vb=dot(b,uv-vec2f(1.,0.));
  let vc=dot(c,uv-vec2f(0.,1.));let vd=dot(d,uv-1.);
  let fade=uv*uv*uv*(uv*(uv*6.-15.)+10.);
  let deriv=30.*uv*uv*(uv-1.)*(uv-1.);
  let lo=mix(va,vb,fade.x);let hi=mix(vc,vd,fade.x);
  let gx=mix(mix(a.x,b.x,fade.x)+deriv.x*(vb-va),mix(c.x,d.x,fade.x)+deriv.x*(vd-vc),fade.y);
  let gz=mix(mix(a.y,b.y,fade.x),mix(c.y,d.y,fade.x),fade.y)+deriv.y*(hi-lo);
  return vec3f(mix(lo,hi,fade.y),gx,gz);
}
fn beachAxis(p:vec2f)->vec3f {
  let warp=noiseField(p*vec2f(.006,.002)+vec2f(23.2,-13.3));
  let q=p.x*.011+21.71+warp.x*.86;
  let qGrad=vec2f(.011,0.)+.86*vec2f(.006,.002)*warp.yz;
  const gains=array<f32,4>(${ii.join(",")});
  var field=vec3f(p.y-1.35,0.,1.);var scale=1.;
  for(var i=0u;i<4u;i++){
    let n=noiseField(vec2f(q*scale+f32(i)*9.3,17.21+f32(i)*7.7));
    field-=gains[i]*vec3f(n.x,scale*n.y*qGrad);
    scale*=2.;
  }
  return field;
}
`,So=`
struct ShoalPoint {
  position:vec2f,
  direction:vec2f,
  shiftGradient:vec2f,
  depth:f32,
  lift:f32,
}
fn shoalPoint(p:vec2f,bedSample:vec3f)->ShoalPoint {
  let h=f.misc.y-bedSample.x;
  let near=clamp(1.-h/5.,0.,1.);
  let g=bedSample.yz;
  let direction=g/max(.002,length(g));
  let coast=clamp(f.beds.y+f.misc.x,0.,1.);
  // Integrated, depth-limited Snell refraction across the local isobath.
  let shift=13.*near*near*coast;
  let grad=5.2*near*g*coast*select(0.,1.,h>0. && h<5.);
  let breaking=smoothstep(-.22,.82,h);
  let lift=mix(1.,breaking*(1.+.55*near),coast);
  return ShoalPoint(p+direction*shift,direction,grad,h,lift);
}
fn shoalSlope(point:ShoalPoint,slope:vec2f)->vec2f {
  return slope+point.shiftGradient*dot(point.direction,slope);
}
struct SwashPoint { shore:vec3f, warp:vec3f, gain:vec3f }
fn swashPoint(p:vec2f,bedSample:vec3f,point:ShoalPoint)->SwashPoint {
  let w=coastWeights();let h=point.depth;
  let gate=bedTimes(bedRamp(-.72,-.045,vec3f(h,-bedSample.yz)),
    vec3f(1.,0.,0.)-bedRamp(.65,4.7,vec3f(h,-bedSample.yz)));
  let amplitude=(w.x+.68*w.w)*(.33+.47*clamp(f.weather.w,0.,1.));
  if(gate.x*amplitude<.0004){return SwashPoint(vec3f(0.),vec3f(0.),vec3f(0.));}
  // The dry edge and near-shore band share these advected packets. Two warped
  // octaves vary the timing and energy along the front over several metres.
  let n=noiseField(p*vec2f(.059,.031)+vec2f(12.9,6.07));
  let bend=noiseField(p*vec2f(.16,.085)+vec2f(n.x*.59,-14.42));
  let bendGrad=vec2f(.16*bend.y,.085*bend.z)+.59*bend.y*n.yz*vec2f(.059,.031);
  let warp=vec3f(2.9*n.x+1.15*bend.x,2.9*n.yz*vec2f(.059,.031)+1.15*bendGrad);
  let axis=mix(vec3f(p.y,0.,1.),beachAxis(p),w.x);
  let shift=dot(point.position-p,vec2f(0.,1.));
  let phase=axis+vec3f(shift,point.direction.y*point.shiftGradient);
  let localGain=vec3f(.68+.52*bend.x,.52*bendGrad);
  return SwashPoint(phase,warp,amplitude*bedTimes(gate,localGain));
}
fn swashPacket(p:vec2f,local:SwashPoint,time:f32)->vec4f {
  const frequencies=array<f32,5>(.61,.89,1.34,1.97,2.66);
  const shares=array<f32,5>(.38,.258,.174,.112,.076);
  const offsets=array<f32,5>(.29,4.83,2.46,5.63,1.96);
  if(local.gain.x<.0002){return vec4f(0.);}
  var elevation=0.;var slope=vec2f(0.);var breaking=0.;
  for(var i=0u;i<5u;i++){
    let k=frequencies[i];let angle=(f32(i)-2.)*.094;
    let omega=sqrt(9.81*k*tanh(1.65*k));
    let modulation=.71+.31*f32(i);
    let phase=k*(local.shore+local.warp*modulation)+vec3f(angle*p.x,angle,0.);
    let carrier=phase.x-omega*time+offsets[i];
    let crest=cos(carrier);let orbital=sin(carrier);
    let profile=crest+.32*(crest*crest-.5);
    elevation+=shares[i]*profile;
    slope-=shares[i]*orbital*(1.+.64*crest)*phase.yz;
    breaking+=shares[i]*smoothstep(.24,.95,crest)*smoothstep(-.21,.48,orbital);
  }
  let height=local.gain.x*elevation;
  let normal=local.gain.x*slope+local.gain.yz*elevation;
  return vec4f(height,normal,clamp(local.gain.x*breaking*4.8,0.,1.));
}
fn shoreSwash(p:vec2f,bedSample:vec3f,time:f32)->vec4f {
  let local=swashPoint(p,bedSample,shoalPoint(p,bedSample));
  return swashPacket(p,local,time);
}
`;function _e(e,t,r){const a=Math.max(0,Math.min(1,(r-e)/(t-e)));return a*a*(3-2*a)}function xt(e,t,r){const a=Math.max(0,Math.min(1,(r[0]-e)/(t-e))),i=6*a*(1-a)/(t-e);return[a*a*(3-2*a),i*r[1],i*r[2]]}function ni(e,t){const r=oi(e,t),a=tt(e*.028+23.4,t*.012+11.7),i=tt(e*.024+61.5,t*.019-14.1),o=xt(-310,-23,r),n=xt(-34,20,r),c=xt(-12,31,r),s=xt(21,100,r),f=xt(-66,-32,r),l=xt(-27,-12,r),u=3.8+.86*a[0],d=.45+.68*i[0],p=f[0]*(1-l[0]),m=-25+23.45*o[0]+2.23*n[0]+.97*c[0]+u*s[0]+d*p,h=23.45*o[1]+2.23*n[1]+.97*c[1]+u*s[1]+.86*.028*a[1]*s[0]+d*(f[1]*(1-l[0])-f[0]*l[1])+.68*.024*i[1]*p,x=23.45*o[2]+2.23*n[2]+.97*c[2]+u*s[2]+.86*.012*a[2]*s[0]+d*(f[2]*(1-l[0])-f[0]*l[2])+.68*.019*i[2]*p;return[m,h,x]}function ko(e,t){const r=Math.sqrt(e*e+.08),a=(1-_e(16,21,r))*_e(-37,-30,t)*(1-_e(8,13,t)),i=(1-_e(29,47,r))*_e(-50,-37,t)*(1-_e(38,63,t)),o=-.83+.24*_e(-32,6,t),n=-14+11*_e(-220,-36,t);return(n+(1.55-n)*i)*(1-a)+o*a}function zo(e,t){const[r]=oi(e*.73,t*.48),a=t+.66*(r-t*.48),[i]=tt(e*.048+11.49,t*.046-16.2),[o]=tt(e*.147-42.47,t*.172+54.7);return-.022+.039*i+.018*o+.31*_e(-15,20,a)+.46*_e(28,110,a)}function Mo(e,t){const[r]=tt(e*.043+16.9,t*.031+23.4),[a]=tt(e*.14-20.4,t*.12+19.2),i=t+10.1*r;return-21+18.5*_e(-225,-28,t)+(4.5+.69*a)*_e(-16,14,i)}function bt(e,t,r){const a=Math.max(0,r[0]??0),i=Math.max(0,r[1]??0),o=Math.max(0,r[2]??0),n=Math.max(0,r[3]??0),c=Math.max(0,r[4]??0),s=a+i+o+n+c;return s===0?-72:(-72*a+(i>0?i*ni(e,t)[0]:0)+(o>0?o*ko(e,t):0)+(n>0?n*zo(e,t):0)+(c>0?c*Mo(e,t):0))/s}function Po(e,t,r){const a=Array.from({length:5},(f,l)=>Math.max(0,r[l]??0)),i=a.reduce((f,l)=>f+l,0);if(i<=0)return[0,0];const[,o,n]=a[1]>0?ni(e,t):[0,0,0];a[1]=0;const c=i-Math.max(0,r[1]??0),s=.01;return[(o*Math.max(0,r[1]??0)+c*(bt(e+s,t,a)-bt(e-s,t,a))/(2*s))/i,(n*Math.max(0,r[1]??0)+c*(bt(e,t+s,a)-bt(e,t-s,a))/(2*s))/i]}const rt=[[-15,-12,-1,0,1.3,6.6,43,0],[18,-12,-1,0,1.1,3.8,43,0],[-7.8,-31,-1,0,14,5.6,1.3,0],[14,-31,-1,0,9,5.6,1.3,0],[-11.4,-12,4.35,0,8.5,.52,35,0],[-7.5,-25,-.9,0,.8,5.3,.8,0],[-7.5,-12,-.9,0,.8,5.3,.8,0],[-7.5,2,-.9,0,.8,5.3,.8,0],[14,-21,3.65,0,9,.48,18,0],[10,-28,-.85,0,.7,4.5,.7,0],...Array.from({length:8},(e,t)=>[-10.8+t*1.05,-10,-1,1,1.05,1.82-t*.205,29,0])].map(([e,t,r,a,i,o,n,c])=>[-e,t,r,a,i,o,n,c]);function jr(e){const t=e.reduce((r,a)=>r+Math.max(0,a),0);return _e(.05,.9,Math.max(0,e[2]??0)/Math.max(1e-5,t))}function Lo(e,t,r,a,i){const o=jr(a);let n=i;if(o<=0)return n;for(const[c,s,f,,l,u,d]of rt){const p=(f+u)*o;p<=r+.265&&Math.abs(e-c)<l*o*.5&&Math.abs(t-s)<d*o*.5&&(n=Math.max(n,p))}return n}function kr(e,t,r,a){const i=jr(a);if(i<=0)return!1;for(const[o,n,c,,s,f,l]of rt)if(!((c+f)*i<=r-1.42||c*i>=r+.1)&&Math.abs(e-o)<s*i*.5+.19&&Math.abs(t-n)<l*i*.5+.19)return!0;return!1}function xa(e,t,r){let a=ci(e,t,r);const i=jr(r);if(i>0)for(const[o,n,c,,s,f,l]of rt)Math.abs(e-o)<s*i*.5&&Math.abs(t-n)<l*i*.5&&(a=Math.max(a,(c+f)*i));return a}const si=[[-24,-23,-1.04,2,10.2,5.9,7.2,.4],[-30.3,-26,-.3,2,6.5,5,5.3,-.8],[-34,-38,-1.7,2,7.5,5.6,9.2,.7],[-21,-32,-1.6,2,6.7,4.5,8.2,-.18],[24,-43,-1.6,2,11,6.5,10.5,-.4],[28.2,-49,-.32,2,9.1,3.85,7.2,.42],[36,-60,-.88,2,9.2,5.4,9.1,-.9],[39,-56.2,-1.1,2,5.6,5.1,7.7,.72],[-8.7,-5.8,-.75,2,5.7,2.9,4.7,-.49],[10,-13.6,-1.25,2,5.2,3.8,4.8,.2],[14.2,-17.5,-1.3,2,4.9,3.4,5,-.9],[-13,-19.9,-1.14,2,5.7,2.65,4.8,.7],[18,-34.5,-.45,2,5.7,3.8,4.9,.7],[9.5,-27.2,-1.05,2,3.4,2.8,4.45,.3],[-11.4,-1.3,-1.19,2,9.3,5.1,7.7,-.91],[4.1,-6.8,-.39,2,3.9,3.6,5.7,.52],[5.9,-9,-1.67,2,2.6,2.9,3.4,1.11],[13.7,-11.2,-.65,2,6.4,4.65,4.9,.88],[-7.2,-15.6,-1.2,2,4.3,3.9,6.5,-.27],[19.9,-18.1,-1.6,2,6.8,4.4,5.1,.1]],li=uo(si);function ci(e,t,r){const a=bt(e,t,r);if(!(r[4]>0))return a;const i=r.reduce((o,n)=>o+Math.max(0,n),0);return yo(e,t,a,r[4]/i,li,(o,n)=>bt(o,n,r))}const Xr=["ocean","beach","pool","salt","reef"],sr=96,wa=3600;function _o(e){let t=0;for(const r of e.strokes){const a=e.age-r.delay;a>=0&&(t+=r.strength*(.83*Math.exp(-a/.031)+.17*Math.exp(-a/.105)))}return Math.min(1,t*e.energy)}const Ae=Math.PI*2,oe=Math.PI/180,fi=Date.UTC(2e3,0,1,12),V=(e,t,r)=>Math.min(r,Math.max(t,e)),le=(e,t=Ae)=>(e%t+t)%t,be=(e,t,r)=>e+(t-e)*r;function ui(e,t,r){return[e,t,r]}function Pe(e){return[e[0],e[1],e[2]]}function ba(e){const t=e?Array.from(e,Number).slice(0,5):[0,1,0,0,0];for(;t.length<5;)t.push(0);const r=t.map(i=>Number.isFinite(i)&&i>0?i:0),a=r.reduce((i,o)=>i+o,0)||1;return r.map(i=>i/a)}function Sa(e){if(e instanceof Date)return new Date(e.getTime());if(typeof e=="number"||typeof e=="string"){const t=new Date(e);if(!Number.isNaN(t.getTime()))return t}return new Date}function Eo(e,t,r){const[a,i]=Po(e,t,r),o=Math.hypot(a,1,i)||1;return[-a/o,1/o,-i/o]}function Tr(e,t,r){const a=e instanceof Date?e.getTime():e,i=new Date(a),o=a/864e5+24405875e-1,n=o-2451545,c=le((280.46+.9856474*n)*oe,Ae),s=le((357.528+.9856003*n)*oe,Ae),f=c+(1.915*Math.sin(s)+.02*Math.sin(2*s))*oe,l=(23.439-4e-7*n)*oe,u=Math.asin(Math.sin(l)*Math.sin(f)),d=Math.atan2(Math.cos(l)*Math.sin(f),Math.cos(f)),p=le((280.46061837+360.98564736629*(o-2451545))*oe),m=le(p+r*oe-d+Math.PI,Ae)-Math.PI,h=V(t,-90,90)*oe,x=Math.asin(Math.sin(h)*Math.sin(u)+Math.cos(h)*Math.cos(u)*Math.cos(m)),w=le(Math.atan2(Math.sin(m),Math.cos(m)*Math.sin(h)-Math.tan(u)*Math.cos(h))+Math.PI),P=ui(Math.cos(x)*Math.sin(w),Math.sin(x),-Math.cos(x)*Math.cos(w)),g=229.18*(75e-6+.001868*Math.cos(s)-.032077*Math.sin(s)-.014615*Math.cos(2*s)-.040849*Math.sin(2*s)),k=720-4*r-g,z=i.getUTCHours()*60+i.getUTCMinutes()+i.getUTCSeconds()/60,L=V(Math.cos((z-k)/720*Math.PI),0,1);return{azimuth:w,altitude:x,distanceAu:1.00014-.01671*Math.cos(s),direction:P,intensity:L*Math.max(0,Math.sin(x))}}function Or(e,t,r){const a=e instanceof Date?e.getTime():e,i=(a-fi)/864e5,o=(125.1228-.0529538083*i)*oe,n=5.1454*oe,c=(318.0634+.1643573223*i)*oe,s=.0549,f=le((115.3654+13.0649929509*i)*oe),l=f+s*Math.sin(f)*(1+s*Math.cos(f)),u=Math.cos(l)-s,d=Math.sqrt(1-s*s)*Math.sin(l),p=Math.atan2(d,u),m=Math.hypot(u,d),h=p+c,x=m*(Math.cos(o)*Math.cos(h)-Math.sin(o)*Math.sin(h)*Math.cos(n)),w=m*(Math.sin(o)*Math.cos(h)+Math.cos(o)*Math.sin(h)*Math.cos(n)),P=m*Math.sin(h)*Math.sin(n),g=Math.atan2(w,x),k=Math.atan2(P,Math.hypot(x,w)),z=23.4393*oe,L=Math.atan2(Math.sin(g)*Math.cos(z)-Math.tan(k)*Math.sin(z),Math.cos(g)),_=Math.asin(Math.sin(k)*Math.cos(z)+Math.cos(k)*Math.sin(z)*Math.sin(g)),b=a/864e5+24405875e-1,T=le((280.46061837+360.98564736629*(b-2451545))*oe),S=le(T+r*oe-L+Math.PI,Ae)-Math.PI,E=V(t,-90,90)*oe,R=Math.asin(Math.sin(E)*Math.sin(_)+Math.cos(E)*Math.cos(_)*Math.cos(S)),G=le(Math.atan2(Math.sin(S),Math.cos(S)*Math.sin(E)-Math.tan(_)*Math.cos(E))+Math.PI),y=ui(Math.cos(R)*Math.sin(G),Math.sin(R),-Math.cos(R)*Math.cos(G)),M=b-2451545,B=le((280.46+.9856474*M)*oe),X=le((357.528+.9856003*M)*oe),Y=B+(1.915*Math.sin(X)+.02*Math.sin(2*X))*oe,re=le(g-Y),j=(1-Math.cos(re))*.5;return{azimuth:G,altitude:R,distanceAu:m*.00257,direction:y,intensity:j*Math.max(0,Math.sin(R)),phase:re,illumination:j}}class To{state;constructor(t){this.state=t>>>0||2654435769}next(){let t=this.state;return t^=t<<13,t^=t>>>17,t^=t<<5,this.state=t>>>0,(this.state>>>0)/4294967296}normal(){const t=Math.max(1e-9,this.next()),r=Math.max(1e-9,this.next());return Math.sqrt(-2*Math.log(t))*Math.cos(Ae*r)}}class ka{value;random;theta;sigma;constructor(t,r=0,a=.7,i=.3){this.random=t,this.theta=a,this.sigma=i,this.value=r}step(t,r=0){const a=V(t,0,.25);return this.value+=this.theta*(r-this.value)*a+this.sigma*Math.sqrt(a)*this.random.normal(),this.value}}class za{values;phases;random;constructor(t,r=5){this.random=t,this.values=new Array(r).fill(0),this.phases=this.values.map(()=>this.random.next()*Ae)}step(t){let r=0,a=1;for(let i=0;i<this.values.length;i+=1){const o=.035*2**i;this.phases[i]=le(this.phases[i]+Ae*o*t);const n=Math.sin(this.phases[i]),c=V(t*o*2,0,1);this.values[i]=be(this.values[i],n,c),r+=this.values[i]*a,a*=.5}return r/1.9375}}function Oo(e,t,r){const a=ci(e,t,r);return Number.isFinite(a)?a:0}class Ro{camera;audio={enabled:!0,spatial:!0,volume:.65};frame;terrain;quality;boltPoints=new Float32Array(sr*8);boltId=0;seaLevel=0;submergedDepth=0;boltSegmentCount=0;dive=!1;flying=!1;targetCameraSpeed;floating=!1;voluntarySubmersion=!1;lastProbe;lastProbeAt=-1/0;surfaceLevel=0;surfaceSpeed=0;probeInfluence=0;prevBasis;currentBasis;previousDt=1/60;frameIndex=0;windAdvectionX=0;windAdvectionZ=0;random;windNoise;rainNoise;cloudNoise;temperatureNoise;elapsed=0;simulationTime;timeMultiplier=1;get timeScale(){return this.timeMultiplier}set timeScale(t){this.timeMultiplier=V(Number(t)||0,0,wa)}autoDrift=!1;realTime=!1;baseline={cloud:.44,windSpeed:6.5,rain:0,storm:.03};weatherSeed;prevAspect=0;prevTan=0;lightningId=0;lightningTimer=2;lastLightningAt=-1/0;constructor(t={}){this.random=new To(t.seed??1262571085),this.weatherSeed=this.random.next(),this.quality=t.quality??"auto",this.windNoise=new za(this.random),this.temperatureNoise=new za(this.random),this.rainNoise=new ka(this.random,.12,.25,.16),this.cloudNoise=new ka(this.random,.5,.08,.1),this.simulationTime=Sa(t.time??"2026-06-29T09:10:00Z").getTime(),this.timeScale=Number.isFinite(t.timeScale)?Number(t.timeScale):1,this.terrain={weights:ba(t.terrainWeights)},this.camera={position:Pe(t.camera?.position??[0,2.5,-4]),yaw:t.camera?.yaw??-1.02,pitch:t.camera?.pitch??-.095,fov:t.camera?.fov??70*oe,velocity:[0,0,0],input:[0,0,0],cruise:!1,speed:t.camera?.speed??5},this.targetCameraSpeed=this.camera.speed,this.currentBasis=this.cameraBasis(),this.prevBasis=this.cloneBasis(this.currentBasis),this.frame={elapsed:0,time:this.simulationTime,latitude:V(t.latitude??31.23,-90,90),longitude:V(t.longitude??121.47,-180,180),sun:Tr(this.simulationTime,t.latitude??31.23,t.longitude??121.47),moon:Or(this.simulationTime,t.latitude??31.23,t.longitude??121.47),weather:this.makeWeather(),terrain:{weights:this.terrain.weights,height:0,normal:[0,1,0]},camera:this.cameraSnapshot()},this.frame.weather.cloud=this.baseline.cloud,this.frame.weather.rain=0,this.frame.weather.storm=this.baseline.storm,this.updateWeather(0),this.updateTide(),this.surfaceLevel=this.seaLevel,this.syncTerrain()}get time(){return new Date(this.simulationTime)}get latitude(){return this.frame.latitude}get longitude(){return this.frame.longitude}get audioFrame(){const t=this.cameraBasis();return{terrainWeights:this.terrain.weights,elapsed:this.elapsed,position:Pe(this.camera.position),forward:t.forward,up:t.up,rain:this.frame.weather.rain,wind:Pe(this.frame.weather.wind.vector),waveEnergy:this.frame.weather.waves.energy,temperature:this.frame.weather.temperature,humidity:this.frame.weather.humidity,pressure:this.frame.weather.pressure,lightning:this.frame.weather.lightning,submergedDepth:this.submergedDepth,seaLevel:this.seaLevel,groundHeight:(r,a)=>this.groundHeight(r,a),terrainHeight:(r,a)=>xa(r,a,this.terrain.weights)}}get weather(){return this.frame.weather}setAudioEnabled(t){this.audio.enabled=!!t}setSpatial(t){this.audio.spatial=!!t}onGesture(){}setTerrainPreset(t){const r={ocean:[1,0,0,0,0],beach:[0,1,0,0,0],pool:[0,0,1,0,0],salt:[0,0,0,1,0],reef:[0,0,0,0,1]};this.setTerrainWeights(r[t]);const a={ocean:[0,3.8,0,-1.62,-.09],beach:[0,2.5,-4,-1.02,-.095],pool:[-4.8,3.45,7,.7,-.27],salt:[0,1.8,-75,-1.5,.01],reef:[-3,4.6,-7,.42,-.1]},[i,o,n,c,s]=a[t];Object.assign(this.camera,{position:[i,o,n],yaw:c,pitch:s,velocity:[0,0,0]}),this.flying=!1,this.resetHistory()}setQuality(t){this.quality=t}setLocation(t,r){this.frame.latitude=V(Number(t)||0,-90,90),this.frame.longitude=V(Number(r)||0,-180,180),this.updateTide(),this.syncCelestial()}setTime(t){const r=Sa(t).getTime();Number.isFinite(r)&&(this.simulationTime=r,this.updateTide(),this.syncCelestial())}get solarHour(){return le(this.simulationTime/36e5+this.longitude/15,24)}setSolarHour(t){this.realTime=!1,this.setTime(this.simulationTime+(V(t,0,24)-this.solarHour)*36e5)}triggerLightning(){this.elapsed-this.lastLightningAt<1.08||(this.startLightning(!0),this.lightningTimer=4.5)}setTimeScale(t){this.realTime=t==="sync",t==="sync"?this.setTime(Date.now()):this.timeScale=t}setDive(t){this.dive=!!t}setTerrainWeights(t){this.terrain.weights=ba(t),this.frame.terrain.weights=this.terrain.weights,this.updateTide(),this.invalidateWaterProbe(),this.syncTerrain()}setAudio(t){typeof t.enabled=="boolean"&&(this.audio.enabled=t.enabled),typeof t.spatial=="boolean"&&(this.audio.spatial=t.spatial),Number.isFinite(t.volume)&&(this.audio.volume=V(Number(t.volume),0,1))}pack(t,r,a,i=1){if(t.length<64)throw new RangeError("World.pack requires a Float32Array with 64 values");const o=a>0?r/a:1,n=this.cameraBasis();this.copyBasis(this.prevBasis,this.currentBasis),this.currentBasis=n;const c=this.frame.weather,s=c.lightning.at(-1);this.updateLightningPoints(s);const f=s?_o(s):0;t.fill(0,0,64);const l=(d,p)=>p.forEach((m,h)=>{t[d*4+h]=Number.isFinite(m)?m:0});l(0,[...this.camera.position,this.frame.elapsed]),l(1,[...n.right,o]),l(2,[...n.up,Math.tan(this.camera.fov*.5)]),l(3,[...n.forward,this.previousDt]),l(4,[...this.prevBasis.position,this.submergedDepth]),l(5,[...this.prevBasis.right,this.prevAspect||o]),l(6,[...this.prevBasis.up,this.prevTan||Math.tan(this.camera.fov/2)]),l(7,[...this.prevBasis.forward,0]),l(8,[...this.frame.sun.direction,this.frame.moon.illumination]),l(9,[...this.frame.moon.direction,c.humidity]),l(10,[c.wind.vector[0],c.wind.vector[2],this.windAdvectionX,this.windAdvectionZ]),l(11,[c.cloud,c.storm,c.rain,c.waves.energy]),l(12,[this.terrain.weights[0],this.terrain.weights[1],this.terrain.weights[2],this.terrain.weights[3]]),l(13,[this.terrain.weights[4],this.seaLevel,f,this.boltSegmentCount]),l(14,[...s?.origin??[0,0,0],this.frameIndex%65536]),this.prevAspect=o,this.prevTan=Math.tan(this.camera.fov/2);const u=this.weatherSeed;l(15,[r,a,i,u]),this.frameIndex+=1}resetHistory(){this.currentBasis=this.cameraBasis(),this.prevAspect=0,this.prevTan=0,this.copyBasis(this.prevBasis,this.currentBasis)}cameraBasis(){const t=Math.cos(this.camera.pitch),r=Math.sin(this.camera.pitch),a=Math.sin(this.camera.yaw),i=Math.cos(this.camera.yaw),o=[a*t,r,-i*t],n=[i,0,a],c=[-a*r,t,i*r];return{right:n,up:c,forward:o,position:Pe(this.camera.position)}}cloneBasis(t){return{right:Pe(t.right),up:Pe(t.up),forward:Pe(t.forward),position:Pe(t.position)}}copyBasis(t,r){t.right=Pe(r.right),t.up=Pe(r.up),t.forward=Pe(r.forward),t.position=Pe(r.position)}updateLightningPoints(t){const r=t?.id??0;if(r===this.boltId||(this.boltId=r,this.boltSegmentCount=0,this.boltPoints.fill(0),!t))return;const a=(i,o,n)=>{for(let c=0;c+1<i.length&&this.boltSegmentCount<sr;c++){const s=this.boltSegmentCount++*8;this.boltPoints.set(i[c],s),this.boltPoints[s+3]=o,this.boltPoints.set(i[c+1],s+4),this.boltPoints[s+7]=n}};a(t.segments,1,.62);for(const i of t.branches)a(i.points,i.strength,i.width)}groundHeight(t=this.camera.position[0],r=this.camera.position[2]){return Oo(t,r,this.terrain.weights)}invalidateWaterProbe(){this.lastProbe=void 0,this.lastProbeAt=-1/0,this.surfaceLevel=this.seaLevel,this.surfaceSpeed=0,this.floating=!1,this.voluntarySubmersion=!1,this.submergedDepth=0}updateTide(){const[,,t,r]=this.terrain.weights,a=(this.simulationTime-fi)/36e5+this.longitude/15;this.seaLevel=(.32*Math.sin(Ae*a/12.4206)+.12*Math.sin(Ae*a/12+.8))*(1-.94*t-.988*r)}updateWater(t,r){r&&r!==this.lastProbe&&r.position.every(Number.isFinite)&&Number.isFinite(r.depth)&&(this.lastProbe=r,this.lastProbeAt=this.elapsed);const[a,,i]=this.camera.position,o=this.lastProbe,n=o?1-V((this.elapsed-this.lastProbeAt-.2)/.36,0,1):0,c=o?1-V((Math.hypot(a-o.position[0],i-o.position[2])-.4)/2.8,0,1):0,s=this.probeInfluence=n*c,f=o?be(this.seaLevel,o.position[1],s):this.seaLevel,l=this.surfaceLevel;return this.surfaceLevel=be(l,f,1-Math.exp(-t*10)),this.surfaceSpeed=be(this.surfaceSpeed,V((this.surfaceLevel-l)/t,-1.6,1.6),1-Math.exp(-t*6)),this.waterColumn(s)}waterColumn(t){const[r,,a]=this.camera.position,i=this.groundHeight(r,a),o=Lo(r,a,this.camera.position[1]-1.7,this.terrain.weights,i),n=this.lastProbe,c=n&&t!==void 0&&t>.65,s=c&&n.depth>.08?Math.max(o,be(i,n.position[1]-n.depth,t)):o,f=c?be(this.surfaceLevel,n.position[1],t):this.surfaceLevel,l=f-s>.3&&!(c&&n.depth<=.08);return{bed:s,wet:l,surface:f,trusted:!!c}}collideCamera(t=this.waterColumn()){(!t.wet||!this.dive&&this.camera.position[1]>=t.surface+.12)&&(this.voluntarySubmersion=!1);let r=t.bed+(t.wet?.28:1.7);t.wet&&t.trusted&&!this.dive&&!this.voluntarySubmersion&&(r=Math.max(r,t.surface+.12)),this.camera.position[1]<r&&(this.camera.position[1]=r,this.camera.velocity[1]<0&&(this.camera.velocity[1]=0)),this.submergedDepth=t.wet?Math.max(0,t.surface-this.camera.position[1]):0}setMovement(t,r,a,i=!1){this.camera.input=[V(Number(r)||0,-1,1),V(Number(a)||0,-1,1),V(Number(t)||0,-1,1)],this.targetCameraSpeed=i?10:5}integrateCamera(t,r){const[a,i,o]=this.camera.input,n=o||Number(this.camera.cruise),c=this.camera.position[1],s=c-r.surface,f=(this.dive||i<0)&&i<=0,l=r.bed+1.7,u=r.wet&&s<2.65&&f;i>0?this.flying=!0:(r.wet?s<.84:c<=l+.035)&&(this.flying=!1),this.floating=r.wet&&s<(this.floating?1.45:f?2.65:.84)&&i<=0;const d=r.wet&&s<0,p=this.flying||d?this.camera.pitch:0,m=Math.sin(this.camera.yaw),h=Math.cos(this.camera.yaw),x=Math.cos(p)*n,w=Math.sin(p)*n+(f&&!u?-1:Math.max(0,i)),P=h*a+m*x,g=m*a-h*x;this.camera.speed=be(this.camera.speed,this.targetCameraSpeed,1-Math.exp(-t*7));const k=this.camera.speed*(this.floating?.57:1)/Math.max(1,Math.hypot(P,w,g));let z=w*k;if(u)this.voluntarySubmersion=!0,z=-2.25+.8*Math.sin(p)*n;else if(!r.wet&&!this.flying&&!f&&i<=0&&this.terrain.weights[2]>.05&&c-l<.55)z=V((l-c)*7.5,-2.6,2);else if(this.floating&&(!d||!o)){const G=Math.max(r.bed+.4,this.surfaceLevel+.55);z=V((G-c)*2.15+this.surfaceSpeed*.7,-1.65,2.35)}const L=1-Math.exp(-t*(a||n?8:10)),_=1-Math.exp(-t*(this.floating?6:8)),b=this.camera.velocity,T=this.camera.position;b[0]=be(b[0],P*k,L),b[1]=be(b[1],z,_),b[2]=be(b[2],g*k,L);const S=T[0],E=T[2],R=this.terrain.weights;R[2]>.05&&!kr(S,E,c,R)&&(kr(S+b[0]*t,E,c,R)&&(b[0]=0),kr(S+b[0]*t,E+b[2]*t,c,R)&&(b[2]=0));for(let G=0;G<3;G++)T[G]+=b[G]*t}step(t,r){const a=V(Number(t)||0,0,.25);if(a<=0)return;this.elapsed+=a,this.previousDt=a,this.simulationTime=this.realTime?Date.now():this.simulationTime+a*1e3*this.timeScale,this.updateTide();const i=1+2.2*(Math.log1p(Math.max(0,this.timeScale-1))/Math.log(wa)),o=this.realTime?1:i;this.windAdvectionX+=this.frame.weather.wind.vector[0]*a*(1+.22*(o-1)),this.windAdvectionZ+=this.frame.weather.wind.vector[2]*a*(1+.22*(o-1)),this.updateWeather(a,o);const n=this.updateWater(a,r);this.integrateCamera(a,n),this.syncCelestial(),this.collideCamera(this.camera.velocity[0]||this.camera.velocity[2]?this.waterColumn(this.probeInfluence):n),this.syncTerrain(),this.frame.elapsed=this.elapsed,this.frame.camera=this.cameraSnapshot()}makeWeather(){const t=Array.from({length:6},(r,a)=>({amplitude:.12+a*.035,wavelength:4+a*7,direction:0,phase:this.random.next()*Ae}));return{cloud:.52,humidity:.67,pressure:1011,temperature:17,visibility:.86,storm:.2,rain:.12,wind:{azimuth:.8,speed:2.5,gust:.2,vector:[0,0,0]},waves:{energy:.2,direction:.8,groups:t},lightning:[]}}updateWeather(t,r=1){const a=this.frame.weather,i=this.windNoise.step(t),o=t*r,n=this.temperatureNoise.step(o*.12),c=this.autoDrift?this.cloudNoise.step(o,0)*.13:0,s=this.autoDrift?this.rainNoise.step(o,0)*.1:0;a.storm=V(this.baseline.storm+c*.4,0,1);const f=V((a.storm-.34)*2.1,0,1)*.84;a.cloud=V(Math.max(this.baseline.cloud+c,f),0,1),a.rain=V(this.baseline.rain+s,0,1),a.humidity=.4+a.cloud*.34+a.rain*.2,a.temperature=17+n*4,a.pressure=1011+i*6,a.visibility=V(1-a.cloud*.38-a.rain*.45,.1,1),a.wind.azimuth=le(.8+c*1.8),a.wind.speed=V(this.baseline.windSpeed*(1+c),0,30),a.wind.gust=V(Math.abs(this.rainNoise.value)*.4+a.storm*.5,0,1),a.wind.vector=[Math.sin(a.wind.azimuth)*a.wind.speed,0,-Math.cos(a.wind.azimuth)*a.wind.speed],a.waves.energy=V(a.wind.speed/15+a.rain*.12,0,1),a.waves.direction=le(a.wind.azimuth+Math.sin(i)*.2),a.waves.groups.forEach((u,d)=>{u.direction=le(a.waves.direction+(d-2.5)*.08),u.amplitude=(.12+d*.035)*(.7+a.waves.energy*1.4),u.phase=le(u.phase+t*(.2+d*.05)*a.waves.energy)}),this.lightningTimer-=t;for(const u of a.lightning)u.age+=t;for(;a.lightning.length&&a.lightning[0].age>=a.lightning[0].duration;)a.lightning.shift();const l=1-Math.exp(-t*Math.max(0,a.storm-.34)*1.1);this.lightningTimer<=0&&this.elapsed-this.lastLightningAt>=1.08&&l>0&&this.random.next()<l&&(this.startLightning(!1),this.lightningTimer=1.9+this.random.next()*5.2)}startLightning(t){this.lastLightningAt=this.elapsed,this.weather.lightning.push(this.createLightning(t))}createLightning(t){const r=()=>this.random.next()*2-1,a=this.camera.yaw+r()*(t?.18:.66),i=t?260+this.random.next()*355:710+this.random.next()*1550,[o,,n]=this.camera.position,c=o+i*Math.sin(a),s=n-i*Math.cos(a),f=[c,Math.max(this.seaLevel,xa(c,s,this.terrain.weights))+.12,s],l=this.seaLevel+be(1450,870,Math.max(this.weather.storm,this.weather.rain)),u=[c+r()*175,l+48+this.random.next()*115,s+r()*145],d=(P,g,k,z)=>{const L=[P],_=(b,T,S,E)=>{if(S===0){L.push(T);return}const R=.5+r()*.1,G=[be(b[0],T[0],R)+r()*E,be(b[1],T[1],R),be(b[2],T[2],R)+r()*E];_(b,G,S-1,E*.52),_(G,T,S-1,E*.52)};return _(P,g,k,z),L},p=d(u,f,5,96),m=[],h=4+Math.floor(this.random.next()*2),x=r()<0?-1:1;for(let P=0;P<h;P++){const g=p[3+P*5+Math.floor(this.random.next()*3)],k=P%2?x:-x,z=(69+this.random.next()*135)*(1-.082*P),L=r()*z*.52,_=[g[0]+k*z*Math.cos(a)+L*Math.sin(a),Math.max(f[1]+8,g[1]-z*(.9+this.random.next()*1.38)),g[2]+k*z*Math.sin(a)-L*Math.cos(a)],b=d(g,_,3,.26*z);if(m.push({points:b,strength:.48-.055*P,width:.37-.036*P}),P<3){const T=b[3+P],S=[T[0]+z*(.21*k+.12*r()),Math.max(f[1]+3,T[1]-z*.49),T[2]+r()*z*.45];m.push({points:d(T,S,2,.14*z),strength:.18,width:.17})}}const w=[{delay:0,strength:1},{delay:.13+this.random.next()*.075,strength:.52+this.random.next()*.12},{delay:.34+this.random.next()*.11,strength:.37+this.random.next()*.11}];return{id:++this.lightningId,origin:u,end:f,segments:p,branches:m,strokes:w,age:0,duration:w[2].delay+.46,energy:.84+this.random.next()*.16}}syncCelestial(){this.frame.time=this.simulationTime,this.frame.sun=Tr(this.simulationTime,this.frame.latitude,this.frame.longitude),this.frame.moon=Or(this.simulationTime,this.frame.latitude,this.frame.longitude)}syncTerrain(){const[t,,r]=this.camera.position;this.frame.terrain.height=this.groundHeight(t,r),this.frame.terrain.normal=Eo(t,r,this.terrain.weights)}cameraSnapshot(){return{position:Pe(this.camera.position),yaw:this.camera.yaw,pitch:this.camera.pitch,fov:this.camera.fov,speed:Math.hypot(...this.camera.velocity),cruise:this.camera.cruise}}}const Ao=[0,1,60,600,3600],Fo=["auto","low","medium","high"],Kt=["cloud","windSpeed","rain","storm"],Ma=[{cloud:.15,windSpeed:4,rain:0,storm:0},{cloud:.45,windSpeed:6.5,rain:0,storm:.04},{cloud:.86,windSpeed:10,rain:.58,storm:.18},{cloud:.94,windSpeed:16,rain:.82,storm:.9}],Do={en:{title:"World controls",close:"Close controls",landscape:"Landscape",time:"Time & Light",weather:"Weather",view:"Audio & View",terrains:["Deep ocean","Coast","White pool","Salt mirror","Rocky shore"],solar:"Solar time",flow:"Time speed",times:["Paused","Real speed","Slow drift","Time lapse","Fast forward"],live:"Sync real time",timeShort:["Pause","Real","Slow","Lapse","Fast"],weatherNames:["Clear","Breezy & partly cloudy","Overcast rain","Thunderstorm"],weatherShort:["Clear","Breezy","Rain","Storm"],cloud:"Cloud cover",windSpeed:"Wind",rain:"Rain",storm:"Storm",stormLabel:"Storm intensity",flash:"Trigger lightning",drift:"Natural drift",sound:"Sound",locked:"Allow sound with this button.",spatial:"Headphone space",volume:"Volume",quality:"Quality",qualities:["Auto","Low","Medium","High"],cruise:"Free cruise",more:"More",date:"Date and time (this device)",latitude:"Latitude",longitude:"Longitude",snapshot:"Snapshot link",copy:"Copy snapshot link",guide:"WASD moves. Space / E ascends; Q / C descends. Scroll to zoom. Click the scene to look freely, or hold and drag when the pointer is free. Esc frees the pointer; H opens or closes controls.",sensitivity:"Look sensitivity",invert:"Invert vertical look",touch:"Touch movement",touchMoves:["Move forward","Move left","Move back","Move right","Ascend","Descend"]},zh:{title:"世界控制",close:"关闭控制",landscape:"地貌",time:"天时",weather:"气象",view:"视听与视图",terrains:["深海","海岸","白模水池","天空之镜","礁石岸"],solar:"太阳时",flow:"时间流速",times:["暂停","实时","缓流","延时","疾驰"],live:"同步真实时间",timeShort:["暂停","实时","缓流","延时","疾驰"],weatherNames:["晴朗","微风薄云","阴雨","雷暴"],weatherShort:["晴朗","薄云","阴雨","雷暴"],cloud:"云量",windSpeed:"风力",rain:"降雨",storm:"雷暴",stormLabel:"雷暴强度",flash:"触发闪电",drift:"自然演变",sound:"声音",locked:"点击此按钮以启用声音。",spatial:"耳机空间感",volume:"音量",quality:"画质",qualities:["自动","低","中","高"],cruise:"自由巡航",more:"更多",date:"日期和时间（此设备）",latitude:"纬度",longitude:"经度",snapshot:"快照链接",copy:"复制快照链接",guide:"WASD 移动，空格或 E 上升，Q 或 C 下降，滚轮缩放。点击画面可自由环顾；鼠标未锁定时可按住拖动。Esc 释放鼠标，H 开关控制面板。",sensitivity:"视角灵敏度",invert:"反转垂直视角",touch:"触屏移动",touchMoves:["前进","左移","后退","右移","上升","下降"]}};function Pa(e){const t=Math.round(e*60)%1440;return`${String(Math.floor(t/60)).padStart(2,"0")}:${String(t%60).padStart(2,"0")}`}function Io(e){return new Date(e.getTime()-e.getTimezoneOffset()*6e4).toISOString().slice(0,16)}function Go(e,t,r){const a=r.root,i=a.ownerDocument,o=Do[r.lang],n=new AbortController,{signal:c}=n,s=i.createElement("aside");s.id="world-controls-panel",s.className="world-controls world-panel",s.hidden=!0,s.setAttribute("aria-labelledby","world-controls-title");const f=(v,O,$)=>`<section class="world-section" id="world-section-${v}"><h3>${O}</h3>${$}</section>`,l=(v,O,$,q,Ge=0)=>`
    <div class="world-range${v==="solar"?" world-solar":""}">
      <label for="world-${v}">${O}</label>
      <input id="world-${v}" type="range" min="${Ge}" max="${$}" step="${q}"${v==="storm"?` aria-label="${o.stormLabel}"`:""}>
      <span id="out-${v}" aria-hidden="true"></span>
    </div>`,u=(v,O,$="")=>`<button type="button" data-action="${v}" aria-pressed="false" ${$}>${O}</button>`;s.innerHTML=`
    <header class="world-controls-header">
      <h2 id="world-controls-title">${o.title}</h2>
      <button type="button" class="world-controls-close" aria-label="${o.close}"><span aria-hidden="true">×</span></button>
    </header>
    <div class="world-controls-scroll" role="region" aria-labelledby="world-controls-title" tabindex="0">
      ${f("landscape",o.landscape,`<div class="world-choice world-choice--terrain">${Xr.map((v,O)=>`<button type="button" data-terrain="${O}" data-preset="${v}" aria-pressed="false">${o.terrains[O]}</button>`).join("")}</div>`)}
      ${f("time",o.time,`
        ${l("solar",o.solar,24-1/60,"any")}
        <fieldset class="world-flow"><legend>${o.flow}</legend><div class="world-choice world-choice--time">
          ${Ao.map((v,O)=>{const $=`${o.times[O]} ${v}×`;return`<label title="${$}"><input type="radio" name="world-flow" value="${v}" aria-label="${$}"><span>${o.timeShort[O]}<small>${v}×</small></span></label>`}).join("")}
        </div><span class="world-flow-legacy" hidden></span></fieldset>
        ${u("sync",o.live)}`)}
      ${f("weather",o.weather,`
        <div class="world-choice world-weather-presets">${o.weatherNames.map((v,O)=>`<button type="button" data-weather="${O}" aria-pressed="false" aria-label="${v}" title="${v}">${o.weatherShort[O]}</button>`).join("")}</div>
        <div class="world-weather-ranges">${Kt.map(v=>l(v,o[v],v==="windSpeed"?30:1,v==="windSpeed"?.1:.01)).join("")}</div>
        <div class="world-choice">${u("drift",o.drift)}<button type="button" data-flash data-action="flash">${o.flash}</button></div>`)}
      ${f("view",o.view,`
        <div class="world-choice">${u("sound",o.sound,'aria-describedby="world-audio-note"')}${u("spatial",o.spatial)}</div>
        <p id="world-audio-note" class="world-audio-note" hidden>${o.locked}</p>
        ${l("volume",o.volume,1,.01)}
        <div class="world-choice world-view-actions">
          <div class="world-inline-field">
            <label for="world-quality">${o.quality}</label>
            <select id="world-quality">${Fo.map((v,O)=>`<option value="${v}">${o.qualities[O]}</option>`).join("")}</select>
          </div>
          ${u("cruise",o.cruise)}
        </div>
        <div class="world-look-settings">${l("sensitivity",o.sensitivity,Qa,.05,Ja)}</div>`)}
      <details class="world-more">
        <summary>${o.more}</summary>
        <div class="world-more-fields">
          <label class="world-check" for="world-invert-y"><input id="world-invert-y" type="checkbox">${o.invert}</label>
          <div class="world-choice">
            <div class="world-coordinate"><label for="world-latitude">${o.latitude}</label><input id="world-latitude" type="number" inputmode="decimal" min="-90" max="90" step=".0001"></div>
            <div class="world-coordinate"><label for="world-longitude">${o.longitude}</label><input id="world-longitude" type="number" inputmode="decimal" min="-180" max="180" step=".0001"></div>
          </div>
          <label for="world-time">${o.date}</label><input id="world-time" type="datetime-local">
          <button type="button" data-action="copy" command="--copy-snapshot" commandfor="world-share">${o.copy}</button>
          <div class="world-manual-copy" hidden><label for="world-share">${o.snapshot}</label><input id="world-share" readonly type="text"></div>
          <div class="world-copy-status" role="status"></div>
          <p class="world-controls-guide">${o.guide}</p>
        </div>
      </details>
    </div>`,a.after(s);const d=i.createElement("div");d.className="world-touch-controls",d.setAttribute("role","group"),d.setAttribute("aria-label",o.touch);const p=["w","a","s","d","e","q"].map((v,O)=>`<button type="button" data-world-move="${v}" aria-label="${o.touchMoves[O]}">${["↑","←","↓","→","+","−"][O]}</button>`);d.innerHTML=`<div class="world-touch-direction">${p.slice(0,4).join("")}</div><div class="world-touch-height">${p.slice(4).join("")}</div>`,a.before(d),a.setAttribute("aria-controls",s.id),a.setAttribute("aria-expanded","false");const m=v=>s.querySelector(v),h=v=>m(`#world-${v}`),x=v=>m(`[data-action="${v}"]`),w=(v,O)=>v.setAttribute("aria-pressed",String(O)),P=m(".world-controls-close"),g=h("solar"),k=h("time"),z=h("sensitivity"),L=h("invert-y");z.value=String(r.look.sensitivity),L.checked=r.look.invertY;const _=m("#world-quality"),b=[...s.querySelectorAll("[data-terrain]")],T=[...s.querySelectorAll("[data-weather]")],S=[...s.querySelectorAll('[name="world-flow"]')],E=new Intl.NumberFormat(r.lang,{maximumFractionDigits:1}),R=new Intl.NumberFormat(r.lang,{minimumFractionDigits:2,maximumFractionDigits:2}),G=h("share"),y=Bi({field:G,reveal:m(".world-manual-copy"),status:m(".world-copy-status"),clearAfter:2400}),M=r.onChange;let B,X=!1;function Y(v,O){m(`#out-${v}`).textContent=O,h(v).setAttribute("aria-valuetext",O)}function re(){Y("sensitivity",`${R.format(r.look.sensitivity)}×`)}function j(v=!1){(v||i.activeElement!==g)&&(g.value=String(e.solarHour),Y("solar",Pa(e.solarHour))),X&&(v||i.activeElement!==k)&&(k.value=Io(e.time))}function Q(){const v=String(e.timeScale);S.forEach($=>{$.checked=!e.realTime&&$.value===v});const O=m(".world-flow-legacy");O.hidden=e.realTime||S.some($=>$.checked),O.textContent=`${E.format(e.timeScale)}×`,w(x("sync"),e.realTime)}function ge(){for(const v of Kt){const O=e.baseline[v];h(v).value=String(O),Y(v,v==="windSpeed"?`${E.format(O)} m/s`:`${Math.round(O*100)}%`)}T.forEach((v,O)=>w(v,Kt.every($=>Math.abs(e.baseline[$]-Ma[O][$])<.001))),w(x("drift"),e.autoDrift)}function ie(){const v=r.audioReady();w(x("sound"),v&&e.audio.enabled),w(x("spatial"),e.audio.spatial),m("#world-audio-note").hidden=v,h("volume").value=String(e.audio.volume),Y("volume",`${Math.round(e.audio.volume*100)}%`)}function K(){const v=e.terrain.weights,O=v.indexOf(Math.max(...v));b.forEach(($,q)=>w($,O===q))}function ke(){j(!0),Q(),ge(),ie(),K(),h("latitude").value=e.latitude.toFixed(4),h("longitude").value=e.longitude.toFixed(4),_.value=e.quality,w(x("cruise"),e.camera.cruise)}function ve(){s.hidden&&(ce.release(),ke(),s.hidden=!1,a.setAttribute("aria-expanded","true"),P.focus({preventScroll:!0}),B=setInterval(j,250))}function A(v=!1){return s.hidden?!1:(s.hidden=!0,v?t.focus({preventScroll:!0}):(s.contains(i.activeElement)||i.activeElement===i.body)&&a.focus({preventScroll:!0}),a.setAttribute("aria-expanded","false"),clearInterval(B),y.reset(),!0)}const I=()=>s.hidden?ve():A(),D=(v,O,$)=>v.addEventListener(O,$,{signal:c});D(a,"click",I),D(P,"click",()=>A()),re(),D(z,"input",()=>{r.look.sensitivity=z.valueAsNumber,re(),r.saveLook()}),D(L,"change",()=>{r.look.invertY=L.checked,r.saveLook()}),D(m(".world-controls-scroll"),"focusin",v=>{const O=v.target;!(O instanceof HTMLElement)||O===v.currentTarget||(O.closest("label")??O).scrollIntoView({block:"nearest",inline:"nearest"})}),D(g,"input",()=>{e.setSolarHour(g.valueAsNumber),Y("solar",Pa(g.valueAsNumber)),Q(),M()}),D(g,"keydown",v=>{const $={ArrowRight:1,ArrowUp:1,ArrowDown:-1,ArrowLeft:-1,PageUp:60,PageDown:-60}[v.key];if($===void 0||v.altKey||v.ctrlKey||v.metaKey)return;v.preventDefault();const q=Math.min(1439,Math.max(0,Math.round(g.valueAsNumber*60)+$));g.value=String(q/60),g.dispatchEvent(new Event("input"))}),S.forEach(v=>D(v,"change",()=>{e.setTimeScale(+v.value),Q(),j(!0),M()})),D(x("sync"),"click",()=>{e.setTimeScale(e.realTime?e.timeScale:"sync"),Q(),j(!0),M()}),b.forEach(v=>D(v,"click",()=>{v.getAttribute("aria-pressed")!=="true"&&(b.forEach(O=>w(O,O===v)),r.changeTerrain(v.dataset.preset))})),T.forEach((v,O)=>D(v,"click",()=>{Object.assign(e.baseline,Ma[O]),ge(),M()}));for(const v of Kt)D(h(v),"input",()=>{e.baseline[v]=h(v).valueAsNumber,ge(),M()});D(x("drift"),"click",()=>{e.autoDrift=!e.autoDrift,ge(),M()}),D(x("flash"),"click",()=>e.triggerLightning()),D(x("sound"),"click",r.onAudioToggle),D(x("spatial"),"click",()=>{e.setSpatial(!e.audio.spatial),r.setSpatial(e.audio.spatial),ie()}),D(h("volume"),"input",()=>{e.audio.volume=h("volume").valueAsNumber,r.setVolume(e.audio.volume),ie()}),D(_,"change",()=>{e.setQuality(_.value),r.setQuality(e.quality),M()}),D(x("cruise"),"click",()=>{r.takeOver(),e.camera.cruise=!e.camera.cruise,w(x("cruise"),e.camera.cruise),M()});for(const v of["latitude","longitude"])D(h(v),"change",()=>{const O=h(v).valueAsNumber;Number.isFinite(O)&&e.setLocation(v==="latitude"?O:e.latitude,v==="longitude"?O:e.longitude),h(v).value=e[v].toFixed(4),j(!0),M()});D(k,"change",()=>{k.value&&(e.realTime&&e.setTimeScale(e.timeScale),e.setTime(k.value)),j(!0),Q(),M()}),D(m(".world-more"),"toggle",v=>{X=v.currentTarget.open,X&&j(!0)});const ee=()=>{y.copy(r.shareURL())};"commandForElement"in HTMLButtonElement.prototype&&"CommandEvent"in window?G.addEventListener("command",v=>{v.command==="--copy-snapshot"&&ee()},{signal:c}):D(x("copy"),"click",ee);const ce=lo(e,t,s,{openControls:ve,closeControls:A,takeOver:r.takeOver,onChange:M,onLockChange:r.onLockChange,createLock:r.createLock,preferences:r.look,pad:d,signal:c});return{enter:ce.enter,updateAudio:ie,updateTerrain:K,destroy(){A(),n.abort(),s.remove(),d.remove()}}}function No(e,t,r){const a={finish(){},dispose(){}};if(!navigator.gpu||!e.parentElement||typeof Worker!="function"||typeof OffscreenCanvas!="function"||typeof e.transferControlToOffscreen!="function")return a;const i=document.createElement("canvas");i.setAttribute("aria-hidden","true"),i.className="world-first-light",Object.assign(i.style,{position:"absolute",inset:"0",width:"100%",height:"100%",pointerEvents:"none",opacity:"0"});let o,n=0,c=0,s=!1,f=!1,l=!1,u=!1,d;const p=performance.now();let m=-1/0;const h=()=>{s||(s=!0,cancelAnimationFrame(n),cancelAnimationFrame(c),d!==void 0&&clearTimeout(d),o?.terminate(),o=void 0,i.remove())},x=g=>{if(l||!o||document.hidden)return;const k=e.clientWidth,z=e.clientHeight;if(k<1||z<1)return;const L=k/z,_=u?15e3:9e3,b=Math.min(196,Math.max(1,Math.round(Math.sqrt(_*L)))),T=Math.min(196,Math.max(1,Math.round(Math.sqrt(_/L)))),S=t.cameraBasis(),{sun:E,moon:R,weather:G}=t.frame,y={width:b,height:T,aspect:L,tanFov:Math.tan(t.camera.fov/2),eye:S.position,forward:S.forward,right:S.right,up:S.up,sun:E.direction,moon:R.direction,moonLight:R.illumination,cloud:G.cloud,humidity:G.humidity,sea:t.seaLevel,weights:t.terrain.weights,waves:G.waves.groups,elapsed:Math.max(0,(g-p)/1e3)};l=!0,m=g;const M={kind:"frame",frame:y};o.postMessage(M)},w=g=>{s||f||(g-m>=85&&x(g),n=requestAnimationFrame(w))};try{const g=i.transferControlToOffscreen();o=new Worker(new URL(""+new URL("first-light-worker-C3ZSok5z.js",import.meta.url).href,import.meta.url),{type:"module",name:"kannmu-first-light"}),o.onerror=z=>{z.preventDefault(),h()},o.onmessageerror=h,o.onmessage=({data:z})=>{if(!(s||f)){if(z!=="rendered"){h();return}l=!1,!u&&(u=!0,i.style.opacity="1",c=requestAnimationFrame(()=>{c=requestAnimationFrame(()=>{!s&&!f&&r()})}))}},e.after(i);const k={kind:"init",target:g};o.postMessage(k,[g]),x(p),n=requestAnimationFrame(w)}catch{h()}return{finish:()=>{if(!(s||f)){if(!u||matchMedia("(prefers-reduced-motion: reduce)").matches){h();return}f=!0,cancelAnimationFrame(n),cancelAnimationFrame(c),i.style.transition="opacity 150ms ease-out",i.style.opacity="0",i.addEventListener("transitionend",h,{once:!0}),d=window.setTimeout(h,175)}},dispose:h}}const me=`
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
`,at=256,dr=`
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
`;function Co(e=2){return dr+`
@group(${e}) @binding(0) var skyLookupSampler:sampler;
@group(${e}) @binding(1) var skyTransTexture:texture_2d<f32>;
@group(${e}) @binding(2) var skyViewTexture:texture_2d<f32>;
@group(${e}) @binding(3) var skyShadowTexture:texture_2d<f32>;
@group(${e}) @binding(4) var skyDiffuseTexture:texture_2d<f32>;
@group(${e}) @binding(5) var skySpecularTexture:texture_2d<f32>;
@group(${e}) @binding(6) var skyShadowSampler:sampler;
@group(${e}) @binding(7) var skyCloudView:texture_2d<f32>;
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
`}const Rr=Co(),Bo=dr+`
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
`,_t=96,zr=8,qo=600,Uo=`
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
`,di=`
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
`,Wo=dr+di+`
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
`,$o=`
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
`,Ho=dr+`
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
`,Vo=Rr+di+`
@group(1) @binding(0) var drawWeather:texture_2d<f32>;
@group(1) @binding(1) var drawDepth:texture_2d<f32>;
@group(1) @binding(2) var<storage,read> skyBolts:array<vec4f,${sr*2}>;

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
  let count=u32(clamp(f.misc.w,0.,f32(${sr})));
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
`,jo="rgba16float",La=[192,64],_a=[48,32],Ea=[240,120],Ta=[160,160],Et=[128,64],Oa=[32,16],Jt=6,Ra=new WeakMap;function pi(e){let t=Ra.get(e);if(!t){const r=GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT|GPUShaderStage.COMPUTE;t=e.createBindGroupLayout({label:"Surface atmosphere and environment",entries:[{binding:0,visibility:r,sampler:{type:"filtering"}},{binding:6,visibility:r,sampler:{type:"filtering"}},...[1,2,3,4,5,7].map(a=>({binding:a,visibility:r,texture:{sampleType:"float"}}))]}),Ra.set(e,t)}return t}async function Xo(e,t,r,a){const i=(A,I)=>e.createShaderModule({label:A,code:I}),o=i("Atmospheric scattering LUTs",me+Bo),n=i("Weather: volumetric noise generators",Uo),c=i("Weather: cloud and rain integration",me+Wo),s=i("Weather: camera reprojection",me+$o),f=i("Weather: IBL convolutions",me+Ho),l=i("Weather: sky compositing",me+Vo),u=pi(e),d=e.createBindGroupLayout({label:"Sky background frame",entries:[{binding:0,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,buffer:{type:"uniform"}}]}),p=e.createBindGroupLayout({label:"Sky background resolved weather",entries:[{binding:0,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:"float"}},{binding:1,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:"float"}},{binding:2,visibility:GPUShaderStage.FRAGMENT,buffer:{type:"read-only-storage",minBindingSize:3072}}]}),m=(A,I)=>e.createComputePipelineAsync({label:I,layout:"auto",compute:{module:A,entryPoint:I}}),h=[[o,"bakeTrans"],[o,"bakeMultiple"],[o,"bakeSky"],[n,"bakeBase"],[n,"bakeDetail"],[n,"bakeCurl"],[c,"marchWeather"],[c,"bakeShadow"],[c,"bakeEnvironment"],[s,"reprojectWeather"],[f,"bakeDiffuse"],[f,"bakeSpecular"]],[x,w]=await Promise.all([Promise.all(h.map(([A,I])=>m(A,I))),e.createRenderPipelineAsync({label:"Atmospheric fullscreen background",layout:e.createPipelineLayout({bindGroupLayouts:[d,p,u]}),vertex:{module:l,entryPoint:"skyVertex"},fragment:{module:l,entryPoint:"skyFragment",targets:[{format:a}]},primitive:{topology:"triangle-list"}})]),[P,g,k,z,L,_,b,T,S,E,R,G]=x,y=e.createSampler({label:"Atmosphere lookup: wrapped longitude",addressModeU:"repeat",minFilter:"linear",magFilter:"linear",mipmapFilter:"linear"}),M=e.createSampler({label:"Atmosphere lookup: clamped edges",minFilter:"linear",magFilter:"linear"}),B=e.createSampler({label:"Atmosphere noise: periodic volume",addressModeU:"repeat",addressModeV:"repeat",addressModeW:"repeat",minFilter:"linear",magFilter:"linear"}),X=[],Y=[],re=(A,I,D=1)=>e.createTexture({label:A,size:I,mipLevelCount:D,format:jo,usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING}),j=(A,I,D=1)=>{const ee=re(A,I,D);return X.push(ee),ee},Q=(A,I)=>{const D=e.createTexture({label:A,size:[I,I,I],dimension:"3d",format:"rgba8unorm",usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING});return X.push(D),D},ge=(A,I=!1,D=0)=>{const ee=e.createBuffer({label:"Atmosphere immutable parameters",size:16,usage:GPUBufferUsage.UNIFORM,mappedAtCreation:!0}),ce=ee.getMappedRange();return I?new Uint32Array(ce).set([A,D]):new Float32Array(ce)[0]=A,ee.unmap(),Y.push(ee),ee},ie=(A,I,D)=>e.createBindGroup({label:D,layout:A,entries:I.map(([ee,ce])=>({binding:ee,resource:ce}))}),K=(A,I,D)=>ie(A.getBindGroupLayout(I),D),ke=A=>K(A,0,[[0,{buffer:t}]]),ve=[];try{const A={transmittance:j("Atmospheric transmittance",La),multipleScattering:j("Atmospheric multiple scattering",_a),skyView:j("Directional atmospheric radiance",Ea),cloudShadow:j("Periodic cloud shadow",Ta),environment:j("Weather-inclusive lighting environment",Et),diffuse:j("Diffuse irradiance over pi",Oa),specular:j("GGX prefiltered radiance",Et,Jt)},I=A.transmittance.createView(),D=A.multipleScattering.createView(),ee=A.skyView.createView(),ce=A.cloudShadow.createView(),v=A.environment.createView(),O=A.diffuse.createView(),$=A.specular.createView(),q=Q("Base Worley–Perlin noise",_t).createView(),Ge=Q("Detail Worley noise",32).createView(),F=Q("Divergence-free curl noise",32).createView(),U=W=>ie(u,[[0,y],[1,I],[2,ee],[3,ce],[4,O],[5,$],[6,B],[7,W]],"Surface atmospheric inputs"),ue=ie(d,[[0,{buffer:t}]]),xe=e.createBuffer({label:"Atmosphere cloud bake fade",size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});Y.push(xe);const ne=new Float32Array(4),ze=[[0,q],[1,Ge],[2,F],[3,B],[11,{buffer:xe}]],fe=[...ze,[4,ee],[5,I],[6,y]],ye=K(P,1,[[0,I]]),je=K(g,1,[[0,D],[1,M],[2,I]]),Me=ke(k),it=K(k,1,[[0,ee],[1,M],[2,I],[3,D]]),Xe=Array.from({length:Math.ceil(_t/zr)},(W,de)=>{const Z=de*zr,pe=Math.min(zr,_t-Z);return{slices:pe,group:K(z,0,[[0,q],[1,{buffer:ge(Z,!0,pe)}]])}}),ot=K(L,0,[[0,Ge]]),dt=K(_,0,[[0,F]]),C=ke(b),N=ke(E),se=ke(T),te=K(T,1,[...ze,[9,ce]]),we=ke(S),Ye=K(S,1,[...fe,[10,v]]),vr=K(R,1,[[0,v],[1,y],[2,O]]),pt=Array.from({length:Jt},(W,de)=>K(G,1,[[0,v],[1,y],[2,A.specular.createView({baseMipLevel:de,mipLevelCount:1})],[3,{buffer:ge(de/(Jt-1))}]])),$t=ge(1,!0),Ht=ge(0,!0);let Re,yr=[],ht=0,mt=!1,vt=!1,Mt=0,sa=0,la=0,yt=0,ca=!1,gr;const Ai=(W,de,Z=2)=>{if(vt)return;const pe=e.limits.maxTextureDimension2D,Te=Math.min(pe,Math.max(1,Math.ceil(W/Z)||1)),gt=Math.min(pe,Math.max(1,Math.ceil(de/Z)||1));if(Re?.width===Te&&Re.height===gt)return;const Ce=[],Ze=Ke=>{const nt=re(Ke,[Te,gt]);return Ce.push(nt),nt.createView()};try{const Ke=Ze("Weather current radiance"),nt=Ze("Weather current distance"),jt=[Ze("Weather radiance A"),Ze("Weather radiance B")],xr=[Ze("Weather distance A"),Ze("Weather distance B")],Fi=K(b,1,[...fe,[7,Ke],[8,nt]]),Xt=(Be,Ii)=>K(E,1,[[0,Ke],[1,nt],[2,jt[1-Be]],[3,xr[1-Be]],[4,M],[5,jt[Be]],[6,xr[Be]],[7,{buffer:Ii}]]),fa=Be=>ie(p,[[0,jt[Be]],[1,xr[Be]],[2,{buffer:r}]]),Di={width:Te,height:gt,owned:Ce,march:Fi,history:[Xt(0,$t),Xt(1,$t)],emptyHistory:[Xt(0,Ht),Xt(1,Ht)],draw:[fa(0),fa(1)]};for(const Be of ve)Be.destroy();ve.splice(0,ve.length,...Ce),yr=jt.map(U),Re=Di,ht=0,mt=!1}catch(Ke){for(const nt of Ce)nt.destroy();throw Ke}},Vt=(W,de,Z,pe,Te,gt=1)=>{const Ce=W.beginComputePass({label:de.label});Ce.setPipeline(de);for(const[Ze,Ke]of Z)Ce.setBindGroup(Ze,Ke);Ce.dispatchWorkgroups(pe,Te,gt),Ce.end()},Ne=(W,de,Z,pe)=>Vt(W,de,Z,Math.ceil(pe[0]/8),Math.ceil(pe[1]/8));return{resize:Ai,encode:W=>{if(vt)return;if(sa<Xe.length){const{group:Z,slices:pe}=Xe[sa++],Te=Math.ceil(_t/4);Vt(W,z,[[0,Z]],Te,Te,Math.ceil(pe/4)),la+=pe}else ca||(ca=!0,e.queue.onSubmittedWorkDone().then(()=>{vt||(gr=performance.now())},()=>{}));Mt===0&&(Vt(W,L,[[0,ot]],8,8,8),Vt(W,_,[[0,dt]],8,8,8),Ne(W,P,[[1,ye]],La),Ne(W,g,[[1,je]],_a));let de=!1;if(gr!==void 0&&yt<1){const Z=Math.min(1,(performance.now()-gr)/qo);yt=Z*Z*(3-2*Z),de=yt===1,ne[0]=yt,e.queue.writeBuffer(xe,0,ne)}if(Mt%3===0&&Ne(W,k,[[0,Me],[1,it]],Ea),(Mt%3===0||de)&&Ne(W,T,[[0,se],[1,te]],Ta),Mt%6===0||de){Ne(W,S,[[0,we],[1,Ye]],Et),Ne(W,R,[[1,vr]],Oa);for(let Z=0;Z<Jt;Z++)Ne(W,G,[[1,pt[Z]]],[Et[0]>>Z,Et[1]>>Z])}if(Re){const{width:Z,height:pe}=Re;Ne(W,b,[[0,C],[1,Re.march]],[Z,pe]);const Te=mt&&ht===0?1:0;Ne(W,E,[[0,N],[1,mt&&yt===1&&!de?Re.history[Te]:Re.emptyHistory[Te]]],[Z,pe]),ht=Te,mt=!0}Mt++},draw:W=>{vt||!Re||!mt||(W.setPipeline(w),W.setBindGroup(0,ue),W.setBindGroup(1,Re.draw[ht]),W.setBindGroup(2,yr[ht]),W.draw(3))},destroy:()=>{if(!vt){vt=!0;for(const W of[...ve,...X])W.destroy();for(const W of Y)W.destroy();ve.length=0,X.length=0,Y.length=0,Re=void 0}},invalidateHistory:()=>{mt=!1},sampleLayout:u,get sampleGroup(){return yr[ht]},sampler:y,textures:A,get cloudReadyProgress(){return la/_t},get cloudFade(){return yt}}}catch(A){for(const I of[...ve,...X])I.destroy();for(const I of Y)I.destroy();throw A}}const Je=`
fn bedRamp(a:f32,b:f32,x:vec3f)->vec3f {
  let t=clamp((x.x-a)/(b-a),0.,1.);
  return vec3f(t*t*(3.-2.*t), x.yz*(6.*t*(1.-t)/(b-a)));
}
fn bedTimes(a:vec3f,b:vec3f)->vec3f { return vec3f(a.x*b.x,a.yz*b.x+b.yz*a.x); }
${bo}
fn bedBeachField(p:vec2f)->vec3f {
  let q=beachAxis(p);
  let n=noiseField(p*vec2f(.028,.012)+vec2f(23.4,11.7));
  let b=noiseField(p*vec2f(.024,.019)+vec2f(61.5,-14.1));
  let dune=vec3f(3.8,0.,0.)+.86*vec3f(n.x,n.yz*vec2f(.028,.012));
  let sediment=vec3f(.45,0.,0.)+.68*vec3f(b.x,b.yz*vec2f(.024,.019));
  let bar=bedTimes(bedRamp(-66.,-32.,q),vec3f(1.,0.,0.)-bedRamp(-27.,-12.,q));
  return vec3f(-25.,0.,0.)+23.45*bedRamp(-310.,-23.,q)+2.23*bedRamp(-34.,20.,q)
    +.97*bedRamp(-12.,31.,q)+bedTimes(dune,bedRamp(21.,100.,q))+bedTimes(sediment,bar);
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
  let coast=beachAxis(p*vec2f(.73,.48));
  let axis=vec3f(p.y+.66*(coast.x-.48*p.y),.66*.73*coast.y,1.+.66*.48*(coast.z-1.));
  let b=noiseField(p*vec2f(.048,.046)+vec2f(11.49,-16.2));
  let c=noiseField(p*vec2f(.147,.172)+vec2f(-42.47,54.7));
  return vec3f(-.022,0.,0.)+.039*vec3f(b.x,b.yz*vec2f(.048,.046))
    +.018*vec3f(c.x,c.yz*vec2f(.147,.172))+.31*bedRamp(-15.,20.,axis)+.46*bedRamp(28.,110.,axis);
}
fn bedReefField(p:vec2f)->vec3f {
  let n=noiseField(p*vec2f(.043,.031)+vec2f(16.9,23.4));
  let joint=noiseField(p*vec2f(.14,.12)+vec2f(-20.4,19.2));
  let z=vec3f(p.y,0.,1.);
  let cliff=z+10.1*vec3f(n.x,n.yz*vec2f(.043,.031));
  let shelf=vec3f(4.5,0.,0.)+.69*vec3f(joint.x,joint.yz*vec2f(.14,.12));
  return vec3f(-21.,0.,0.)+18.5*bedRamp(-225.,-28.,z)+bedTimes(shelf,bedRamp(-16.,14.,cliff));
}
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
`,Aa=e=>e.map(t=>t.toFixed(5)).join(","),hi=`
fn coastModelScale(weight:f32)->f32 {return smoothstep(.05,.9,weight);}
fn coastWeights()->vec4f {
  let w=max(vec4f(f.beds.yzw,f.misc.x),vec4f(0.));
  return w/max(.00001,dot(w,vec4f(1.))+max(f.beds.x,0.));
}
${So}
`,Yo=xo(li),At=hi+Yo+`
fn rockWash(p:vec3f,crest:f32)->f32 {
  if(f.misc.x<.05 || any(abs(p.xz)>vec2f(90.))){return 0.;}
  return f.misc.x*(1.-smoothstep(.025,.56,abs(reefRockDistance(p))))*(.4+.6*smoothstep(-.15,.22,crest));
}
fn poolProbeFloor(p:vec2f,sea:f32,h:f32)->f32 {
  let s=coastModelScale(coastWeights().y);var y=h;
  ${rt.map(([e,t,r,,a,i,o])=>`if(all(abs(p-vec2f(${Aa([e,t])}))<s*vec2f(${Aa([a/2,o/2])})) && s*${r.toFixed(5)}<sea){y=max(y,s*${(r+i).toFixed(5)});}`).join("")}
  return y;
}

`,We=256,It=.05,Gt=[-20,-38],Ar=[22,14],Yr=[42,52],Zo=[42/We,52/We],Ko=2.8,Jo=.9,mi=1/45,lr=3,Qo=.006,Nt=4,Ie=Math.ceil(Yr[0]/Nt),Zr=Math.ceil(Yr[1]/Nt),ft=8,Se=rt.map(([e,t,r,a,i,o,n,c])=>{if(c!==0)throw new Error("Pool wave and optical geometry require axis-aligned WHITE_MODELS");return{x:e,z:t,bottom:r,top:r+o,hx:i/2,hz:n/2,kind:a}});if(Se.length>32)throw new Error("Pool wave tile geometry supports up to 32 boxes");const en=e=>Math.min(1,Math.max(0,e)),J=Math.fround;function tn(e){const t=J(en(J(J(e-J(It))/J(J(.9)-J(It)))));return J(J(t*t)*J(3-J(2*t)))}function rn(e){const t=a=>J(Math.max(0,e[a]??0)),r=J(J(J(J(t(0)+t(1))+t(2))+t(3))+t(4));return J(t(2)/Math.max(J(1e-5),r))}function an(e){if(!(e>0)||!Number.isFinite(e))return{count:0,dt:0};const t=Math.min(e,mi*lr),r=Math.min(lr,Math.max(1,Math.ceil(J(J(t)*45)-1e-6)));return{count:r,dt:t/r}}function Fa(e,t){const r=Math.max(0,Math.min(Ie-1,Math.floor((e-Gt[0])/Nt)));return Math.max(0,Math.min(Zr-1,Math.floor((t-Gt[1])/Nt)))*Ie+r}const Fr=new Uint32Array(Ie*Zr);for(const[e,{x:t,z:r,hx:a,hz:i}]of Se.entries()){const o=Fa(t-a-1e-4,r-i-1e-4),n=Fa(t+a+1e-4,r+i+1e-4);for(let c=Math.floor(o/Ie);c<=Math.floor(n/Ie);c++)for(let s=o%Ie;s<=n%Ie;s++)Fr[c*Ie+s]|=1<<e}const Qt=e=>`vec2f(${e.map(t=>t.toFixed(8)).join(",")})`,Da=e=>Se.map(t=>`vec4f(${e(t).map(r=>r.toFixed(8)).join(",")})`).join(","),vi=`
const POOL_BASE_BOXES = array<vec4f,${Se.length}>(${Da(e=>[e.x,e.z,e.hx,e.hz])});
const POOL_BOX_HEIGHTS = array<vec4f,${Se.length}>(${Da(e=>[e.bottom,e.top,e.kind,0])});
fn poolFrameWeight() -> f32 {
  let positive = max(f.beds, vec4f(0.));
  let total = (((positive.x + positive.y) + positive.z) + positive.w) + max(f.misc.x, 0.);
  return positive.z / max(.00001, total);
}
fn poolBoxScale(weight: f32) -> f32 { return smoothstep(${It}, .9, weight); }
struct PoolBox { lo: vec3f, hi: vec3f, kind: f32 }
fn poolBoxAt(index: u32, scale: f32) -> PoolBox {
  let base = POOL_BASE_BOXES[index];
  let heights = POOL_BOX_HEIGHTS[index];
  let lo = base.xy - base.zw * scale;
  let hi = base.xy + base.zw * scale;
  return PoolBox(vec3f(lo.x, heights.x * scale, lo.y), vec3f(hi.x, heights.y * scale, hi.y), heights.z);
}
`,Kr=`
const POOL_ORIGIN = ${Qt(Gt)};
const POOL_LIMIT = ${Qt(Ar)};
const POOL_EXTENT = ${Qt(Yr)};
const POOL_SPACING = ${Qt(Zo)};
const POOL_EDGE_WIDTH = ${Ko};
fn poolInsideDomain(p: vec2f) -> bool {
  return all(p >= POOL_ORIGIN) && all(p <= POOL_LIMIT);
}
fn poolPerimeterField(p: vec2f) -> vec3f {
  let fromMin = p - POOL_ORIGIN;
  let fromMax = POOL_LIMIT - p;
  let t = clamp(min(fromMin, fromMax) / POOL_EDGE_WIDTH, vec2f(0.), vec2f(1.));
  let fade = t * t * (3. - 2. * t);
  let gradient = 6. / POOL_EDGE_WIDTH * t * (1. - t) * select(vec2f(-1.), vec2f(1.), fromMin < fromMax);
  return vec3f(fade.x * fade.y, gradient * fade.yx);
}
fn poolPerimeterWeight(p: vec2f) -> f32 { return poolPerimeterField(p).x; }
`,Dr=Kr+`
// Output = surface height in metres and the X/Z slopes, with the C1 seam taper.
fn poolWaveSample(state: texture_2d<f32>, stateSampler: sampler, p: vec2f) -> vec3f {
  if (!poolInsideDomain(p)) { return vec3f(0.); }
  let edge = poolPerimeterField(p);
  let wave = textureSampleLevel(state, stateSampler, (p - POOL_ORIGIN) / POOL_EXTENT, 0.);
  return vec3f(wave.x * edge.x, wave.zw * edge.x + wave.x * edge.yz);
}
fn poolWaveHeight(state: texture_2d<f32>, stateSampler: sampler, p: vec2f) -> f32 {
  return poolWaveSample(state, stateSampler, p).x;
}
// Both arguments use (height, slope X, slope Z). Pool already includes the taper.
// Pass normalized pool terrain weight. Derivative of coast replacement is included.
fn poolBlendWave(p: vec2f, coast: vec3f, pool: vec3f, weight: f32) -> vec3f {
  let morph = smoothstep(${It}, .8, weight);
  let edge = poolPerimeterField(p) * morph;
  return coast * (1. - edge.x) + pool * morph - vec3f(0., coast.x * edge.yz);
}
`,on=`
@group(0) @binding(1) var maskOut: texture_storage_2d<rgba32float, write>;
const POOL_BOX_TILE_BITS = array<u32,${Fr.length}>(${Array.from(Fr,e=>`${e}u`).join(",")});
fn poolBoxTile(p: vec2f) -> u32 {
  let cell = clamp(vec2i(floor((p - POOL_ORIGIN) / ${Nt}.)), vec2i(0), vec2i(${Ie-1}, ${Zr-1}));
  return POOL_BOX_TILE_BITS[u32(cell.y * ${Ie} + cell.x)];
}
fn poolMaskBoxFloor(a: vec2f, b: vec2f, sea: f32, scale: f32, candidates: u32) -> f32 {
  let lo = min(a, b);
  let hi = max(a, b);
  var floor = -1000.;
  var bits = candidates;
  while (bits != 0u) {
    let index = firstTrailingBit(bits);
    bits &= bits - 1u;
    let box = poolBoxAt(index, scale);
    if (box.lo.y < sea && all(box.hi.xz >= lo) && all(box.lo.xz <= hi)) { floor = max(floor, box.hi.y); }
  }
  return floor;
}
fn poolMaskFace(a: vec2f, b: vec2f, floorA: f32, sea: f32, scale: f32, bitsA: u32) -> f32 {
  return max(max(floorA, bed(b)), poolMaskBoxFloor(a, b, sea, scale, bitsA | poolBoxTile(b)));
}
@compute @workgroup_size(${ft}, ${ft}) fn poolBakeMask(@builtin(global_invocation_id) id: vec3u) {
  let scale = poolBoxScale(poolFrameWeight());
  let p = POOL_ORIGIN + (vec2f(id.xy) + .5) * POOL_SPACING;
  let sea = f.misc.y;
  let bits = poolBoxTile(p);
  let floor = bed(p);
  let center = max(floor, poolMaskBoxFloor(p, p, sea, scale, bits));
  var right = 1000.;
  var down = 1000.;
  if (id.x + 1u < ${We}u) { right = poolMaskFace(p, p + vec2f(POOL_SPACING.x, 0.), floor, sea, scale, bits); }
  if (id.y + 1u < ${We}u) { down = poolMaskFace(p, p + vec2f(0., POOL_SPACING.y), floor, sea, scale, bits); }
  // Store the actual elevations, letting the solver apply current tide at each
  // step. A tide change only needs a bake if it submerges/exposes a box bottom.
  textureStore(maskOut, id.xy, select(vec4f(1000.), vec4f(center, right, down, 0.), scale > 0.));
}
`,nn=`
@group(0) @binding(1) var stateIn: texture_2d<f32>;
@group(0) @binding(2) var poolMask: texture_2d<f32>;
@group(0) @binding(3) var stateOut: texture_storage_2d<rgba16float, write>;
// Workgroup halo 2 supplies old values for the halo-1 update. The saved slopes
// use the newly integrated height on both sides, even at workgroup boundaries.
var<workgroup> previous: array<vec4f, 144>;
var<workgroup> next: array<vec2f, 100>;
var<workgroup> depthCache: array<f32, 144>;
var<workgroup> sources: array<vec4f, 3>;
var<workgroup> rainFrameSeed: u32;
fn poolHash(seed: u32) -> u32 {
  let word = ((seed >> ((seed >> 28u) + 4u)) ^ seed) * 277803737u;
  return (word >> 22u) ^ word;
}
fn poolRandom(seed: u32) -> f32 { return f32(poolHash(seed) & 0x00ffffffu) / 16777216.; }
fn poolLattice(p: vec2i) -> u32 { return (bitcast<u32>(p.x) * 2246822519u) ^ (bitcast<u32>(p.y) * 3266489917u); }
fn poolWindNoise(p: vec2f) -> f32 {
  let cell = vec2i(floor(p));
  let fraction = fract(p);
  let t = fraction * fraction * (3. - 2. * fraction);
  return mix(
    mix(poolRandom(poolLattice(cell)), poolRandom(poolLattice(cell + vec2i(1, 0))), t.x),
    mix(poolRandom(poolLattice(cell + vec2i(0, 1))), poolRandom(poolLattice(cell + vec2i(1, 1))), t.x), t.y);
}
fn poolPlayerImpulse(frameDt: f32) -> vec4f {
  let minus = f.prevEye.xz;
  let delta = f.eye.xz - minus;
  let distance = length(delta);
  let speed = distance / max(.001, f.forward.w);
  let middleY = .5 * (f.eye.y + f.prevEye.y) - f.misc.y;
  let nearSurface = smoothstep(-1.05, -.35, middleY) * (1. - smoothstep(1.1, 1.68, middleY));
  // Smooth wake while wading/swimming, plus a burst when moving down through
  // the wading band. Camera cuts do not inject energy into the domain.
  if (distance > 1.35 || abs(f.eye.y - f.prevEye.y) > .85 || !poolInsideDomain(f.eye.xz)) { return vec4f(0.); }
  let cadence = floor(f.eye.w * 2.1) != floor((f.eye.w - frameDt) * 2.1);
  let stride = nearSurface * smoothstep(.22, .85, speed) * select(.80 * frameDt, .22 + .8 * frameDt, cadence);
  let landing = nearSurface * clamp((f.prevEye.y - f.eye.y - 1.15 * frameDt) * 2.2, 0., .32);
  let axis = delta / max(.01, distance);
  let position = minus + .55 * delta + .14 * axis;
  return vec4f(position, min(.45, stride + landing), .75 + .20 * smoothstep(.7, 4., speed));
}
fn poolForcing(cell: vec2i, p: vec2f, dt: f32) -> f32 {
  let frameDt = sources[0].x;
  let wind = sources[1];
  var dv = 0.;
  if (wind.w > .001) {
    let q = p - f.wind.zw * .105;
    let across = vec2f(-wind.y, wind.x);
    let phase = vec2f(dot(q, wind.xy) * 2.55, dot(q, across) * 1.63 + f.eye.w * .079);
    let pressure = poolWindNoise(phase) - poolWindNoise(phase + vec2f(.61, .47));
    dv += dt * wind.w * pressure;
  }
  if (sources[0].y > 0.) {
    let rainSeed = poolLattice(cell >> vec2u(1u)) ^ rainFrameSeed;
    let choice = poolHash(rainSeed ^ 0xca941e23u);
    if (poolRandom(rainSeed) < sources[0].y) {
      let slot = u32(cell.x & 1) | (u32(cell.y & 1) << 1u);
      let impulse = select(.33333333, -1., (choice & 3u) == slot);
      dv += impulse * (.09 + .17 * f32((choice >> 3u) & 255u) / 255.) * dt / frameDt;
    }
  }
  let player = sources[2];
  if (player.z > 0.) {
    let offset = (p - player.xy) / player.w;
    let r2 = dot(offset, offset);
    if (r2 < 1.) {
      let rim = 1. - r2;
      // Integral is zero on a continuous wet plane, avoiding a permanent DC rise.
      dv += player.z * rim * rim * (4. * r2 - 1.) * dt / frameDt;
    }
  }
  return dv;
}
fn poolInGrid(p: vec2i) -> bool { return all(p >= vec2i(0)) && all(p < vec2i(${We})); }
@compute @workgroup_size(${ft}, ${ft}) fn poolAdvance(
  @builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) lane: u32,
  @builtin(local_invocation_id) local: vec3u, @builtin(global_invocation_id) id: vec3u,
) {
  let base = vec2i(group.xy * ${ft}u);
  if (lane == 0u) {
    let frameDt = min(f.forward.w, ${mi*lr});
    let count = clamp(ceil(frameDt * 45. - .000001), 1., ${lr}.);
    let rainChance = clamp(f.weather.z, 0., 1.) * frameDt * 1.12;
    rainFrameSeed = u32(f.light.w) ^ (u32(f.view.w * 16777216.) * 1664525u);
    sources[0] = vec4f(frameDt, rainChance, 0., frameDt / count);
    let speed = length(f.wind.xy);
    sources[1] = vec4f(f.wind.xy / max(.01, speed), 0., (.22 + .62 * clamp(f.weather.w, 0., 1.)) * smoothstep(.3, 12., speed));
    sources[2] = poolPlayerImpulse(frameDt);
  }
  for (var index = lane; index < 144u; index += 64u) {
    let p = base + vec2i(i32(index % 12u), i32(index / 12u)) - 2;
    var wave = vec2f(0.);
    var mask = vec3f(0.);
    if (poolInGrid(p)) {
      wave = textureLoad(stateIn, p, 0).xy;
      let depth = min(vec3f(${Jo}), f.misc.y - textureLoad(poolMask, p, 0).xyz);
      mask = select(vec3f(0.), depth, depth > vec3f(${Qo}));
    }
    previous[index] = vec4f(wave, mask.yz);
    depthCache[index] = mask.x;
  }
  workgroupBarrier();
  for (var index = lane; index < 100u; index += 64u) {
    let tile = vec2u(index % 10u, index / 10u);
    let i = (tile.y + 1u) * 12u + tile.x + 1u;
    let center = previous[i];
    if (depthCache[i] <= 0.) { next[index] = vec2f(0.); continue; }
    let left = previous[i - 1u];
    let right = previous[i + 1u];
    let up = previous[i - 12u];
    let down = previous[i + 12u];
    let flow = vec2f(left.z * (left.x - center.x) + center.z * (right.x - center.x),
      up.w * (up.x - center.x) + center.w * (down.x - center.x));
    let acceleration = 9.81 * dot(flow, 1. / (POOL_SPACING * POOL_SPACING));
    let dt = sources[0].w;
    let cell = base + vec2i(tile) - 1;
    let p = POOL_ORIGIN + (vec2f(cell) + .5) * POOL_SPACING;
    let sponge = 1. - poolPerimeterWeight(p);
    // Central conservative div(depth * grad h) and symplectic Euler with damping.
    // With depth <= .9 m the 2D Courant number is < .518 at the maximum step.
    let damping = .48 + 1.05 * (1. - smoothstep(.025, .22, depthCache[i])) + 5.4 * sponge * sponge;
    let velocity = (center.y + dt * acceleration + poolForcing(cell, p, dt)) / (1. + dt * damping);
    let height = center.x + dt * velocity;
    // Damp the unphysical DC mode from impulses partially clipped by walls.
    next[index] = vec2f(height / (1. + dt * (.075 + 3.7 * sponge * sponge)), velocity);
  }
  workgroupBarrier();
  let n = (local.y + 1u) * 10u + local.x + 1u;
  let i = (local.y + 2u) * 12u + local.x + 2u;
  if (depthCache[i] <= 0.) { textureStore(stateOut, id.xy, vec4f(0.)); return; }
  let center = next[n];
  // At closed faces use a reflected Neumann ghost equal to the center height.
  let left = select(center.x, next[n - 1u].x, previous[i - 1u].z > 0.);
  let right = select(center.x, next[n + 1u].x, previous[i].z > 0.);
  let up = select(center.x, next[n - 10u].x, previous[i - 12u].w > 0.);
  let down = select(center.x, next[n + 10u].x, previous[i].w > 0.);
  textureStore(stateOut, id.xy, vec4f(center, vec2f(right - left, down - up) / (2. * POOL_SPACING)));
}
`,sn=me+Je+vi+Kr+on,ln=me+Kr+nn,Ia=new WeakMap;function yi(e){let t=Ia.get(e);if(!t){const r=GPUShaderStage.COMPUTE;t=e.createBindGroupLayout({label:"Pool wave probes",entries:[{binding:0,visibility:r,texture:{sampleType:"float"}},{binding:1,visibility:r,sampler:{type:"filtering"}}]}),Ia.set(e,t)}return t}function cn(e,t){const r=[We,We],a="rgba16float",i=g=>e.createTexture({label:`Pool wave state ${g}`,size:r,format:a,usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT}),o=[i(0),i(1)],n=[o[0].createView(),o[1].createView()];let c=0,s,f,l=!1,u=!1,d=-1/0;const p=[48,49,50,51,52],m=new Float32Array(p.length).fill(NaN);let h=-1;const x={binding:0,resource:{buffer:t,size:at}};async function w(){if(l)return;const g=e.createBindGroupLayout({label:"Pool wave inputs",entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:at}},{binding:1,visibility:GPUShaderStage.COMPUTE,texture:{sampleType:"float"}},{binding:2,visibility:GPUShaderStage.COMPUTE,texture:{sampleType:"unfilterable-float"}},{binding:3,visibility:GPUShaderStage.COMPUTE,storageTexture:{access:"write-only",format:a}}]}),[k,z]=await Promise.all([e.createComputePipelineAsync({label:"Pool bathymetry and box mask",layout:"auto",compute:{module:e.createShaderModule({label:"Pool bathymetry and box mask",code:sn}),entryPoint:"poolBakeMask"}}),e.createComputePipelineAsync({label:"Pool damped waves",layout:e.createPipelineLayout({bindGroupLayouts:[g]}),compute:{module:e.createShaderModule({label:"Pool damped waves",code:ln}),entryPoint:"poolAdvance"}})]);if(l)return;const L=e.createTexture({label:"Pool cell and face elevations",size:r,format:"rgba32float",usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING});try{const _=L.createView(),b=e.createBindGroup({layout:k.getBindGroupLayout(0),entries:[x,{binding:1,resource:_}]}),T=S=>e.createBindGroup({layout:z.getBindGroupLayout(0),entries:[x,{binding:1,resource:n[S]},{binding:2,resource:_},{binding:3,resource:n[S===0?1:0]}]});s={mask:L,bake:k,bakeGroup:b,step:z,stepGroups:[T(0),T(1)]}}catch(_){throw L.destroy(),_}}function P(g,k,z){const L=g.beginComputePass({label:k.label});L.setPipeline(k),L.setBindGroup(0,z),L.dispatchWorkgroups(We/ft,We/ft),L.end()}return{get view(){return n[c]},views:n,get viewIndex(){return c},get ready(){return s!==void 0&&!l},prepare(){return f??=w()},encode(g,k){if(!s||l)return;const z=k.subarray(48,53),L=rn(z);if(L<=J(It)){u=!1;return}const{count:_}=an(k[15]);if(_===0)return;const b=k[3];(!u||b<d||b-d>.45)&&g.beginRenderPass({label:"Reset pool wave history",colorAttachments:[{view:n[c],loadOp:"clear",clearValue:[0,0,0,0],storeOp:"store"}]}).end(),u=!0,d=b;const T=tn(L);let S=0;Se.forEach((E,R)=>{J(J(E.bottom)*T)<k[53]&&(S|=1<<R)}),(S!==h||p.some((E,R)=>m[R]!==k[E]))&&(P(g,s.bake,s.bakeGroup),p.forEach((E,R)=>{m[R]=k[E]}),h=S);for(let E=0;E<_;E++)P(g,s.step,s.stepGroups[c]),c=c===0?1:0},destroy(){l||(l=!0,s?.mask.destroy(),s=void 0,o[0].destroy(),o[1].destroy())}}}const Le=512,Jr=.625,Ot=Le*Jr,gi=`
const foamSpan:f32=${Ot}.;
const foamSpacing:f32=${Jr};
struct FoamInfo { origins:vec4f, flags:vec4f }
`;function xi(e){return`${gi}
@group(${e}) @binding(0) var foamMap:texture_2d<f32>;
@group(${e}) @binding(1) var<uniform> foamInfo:FoamInfo;
@group(${e}) @binding(2) var foamSampler:sampler;
fn foamAt(p:vec2f)->vec2f {
  let uv=(p-foamInfo.origins.xy)/foamSpan;
  let edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
  let weight=smoothstep(.012,.12,edge)*foamInfo.flags.x;
  return vec2f(textureSampleLevel(foamMap,foamSampler,uv,0.).x,weight);
}
`}const Ga=new WeakMap;function Qr(e){let t=Ga.get(e);if(!t){const r=GPUShaderStage.FRAGMENT|GPUShaderStage.COMPUTE;t=e.createBindGroupLayout({label:"Water foam sampling",entries:[{binding:0,visibility:r,texture:{sampleType:"float"}},{binding:1,visibility:r,buffer:{type:"uniform",minBindingSize:32}},{binding:2,visibility:r|GPUShaderStage.VERTEX,sampler:{type:"filtering"}}]}),Ga.set(e,t)}return t}const fn=`
fn saltCellRidge(p:vec2f,width:f32)->vec3f {
  let cell=floor(p);let local=fract(p);
  var a=vec3f(10.,0.,0.);var b=a;
  for(var z=-1;z<=1;z++){
    for(var x=-1;x<=1;x++){
      let offset=vec2f(f32(x),f32(z));let seed=cell+offset;
      let jitter=.08+.84*vec2f(surfHash(seed+27.3),surfHash(seed-19.7));
      let delta=local-(offset+jitter);
      let candidate=vec3f(dot(delta,delta),delta);
      if(candidate.x<a.x){b=a;a=candidate;}
      else if(candidate.x<b.x){b=candidate;}
    }
  }
  let distance=(b.x-a.x)*.5/max(.06,length(b.yz-a.yz));
  let t=clamp(1.-distance/width,0.,1.);
  return vec3f(t*t*(3.-2.*t),-6.*t*(1.-t)*(b.yz-a.yz)/(width*max(.06,length(b.yz-a.yz))));
}
fn saltRidge(p:vec2f,scale:f32,seed:vec2f,footprint:f32)->vec3f {
  let detail=1.-smoothstep(.08,.39,footprint*scale);
  if(detail<.002){return vec3f(0.);}
  let q=p*scale+seed;
  let warp=noiseField(p*scale*.51+seed*.63);
  let twist=noiseField(p*scale*.66-seed*.41);
  let cell=saltCellRidge(q+vec2f(warp.x,twist.x)*.82,.056+min(footprint*scale*.45,.12));
  let derivative=scale*(cell.yz+.82*(.51*cell.y*warp.yz+.66*cell.z*twist.yz));
  return detail*vec3f(cell.x,derivative);
}
fn saltCrust(p:vec2f,footprint:f32)->vec4f {
  let substrate=noiseField(p*.21+vec2f(13.19,18.81));
  let clay=surfNoise(p*.47-14.7);
  let a=saltRidge(p,.235,vec2f(14.3,-25.6),footprint);
  let b=saltRidge(p,.83,vec2f(-17.7,4.61),footprint);
  let grains=saltRidge(p,78.,vec2f(16.31,63.9),footprint);
  // Crystals only bridge adjacent patches as the surface dries. Quiet brine
  // interrupts whole runs of the main ridge rather than outlining every cell.
  let crustMask=.20+.80*smoothstep(.37,.69,clay+.57*substrate.x);
  let middle=smoothstep(.28,.73,surfNoise(p*.41+42.1)-.37*substrate.x);
  let mainHeight=(.011+.014*clay)*crustMask*a;
  let secondary=.015*middle*b*(1.-.44*a.x);
  let relief=mainHeight+secondary+.0008*grains;
  let minerals=clamp(.52+.54*substrate.x+.28*clay+.36*crustMask*a.x+.27*middle*b.x,0.,1.);
  return vec4f(relief,minerals);
}
fn saltGlint(p:vec3f,n:vec3f,v:vec3f,footprint:f32,distance:f32,depth:f32,weight:f32,lamp:SurfLight)->vec3f {
  if(weight<.01 || distance>16. || footprint>.061 || depth>.017 || f.sun.y<.025){return vec3f(0.);}
  let q=p.xz*101.;let seed=surfHash(floor(q)+9.1);
  let spark=smoothstep(.965,.995,seed)*(1.-smoothstep(.010,.061,footprint));
  let axis=vec2f(seed,surfHash(floor(q)-13.7))-.45;
  let crystal=normalize(n+vec3f(axis.x,.02,axis.y)*.31);
  let brdf=surfGGX(crystal,v,f.sun.xyz,mix(.09,.19,smoothstep(.006,.052,footprint)),.034);
  return lamp.sun*vec3f(.99,.95,.86)*spark*brdf*weight*.19;
}
`,ea=`
struct SurfaceSea { slope:vec2f, foam:f32, variance:f32 }
fn shortShelter(depth:f32)->f32{return smoothstep(-.10,.47,depth)*(1.-.52*f.beds.z-.999*f.beds.w);}
fn seaShelter(depth:f32)->f32{return smoothstep(-0.29,0.82,depth)*(1.-0.89*f.beds.z-0.999*f.beds.w);}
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
fn surfaceWaveDisplacement(p:vec2f,terrain:vec3f,footprint:f32)->vec3f {
  let point=shoalPoint(p,terrain);let depth=point.depth;
  let longWeight=seaShelter(depth)*point.lift;let shortWeight=shortShelter(depth)*point.lift;
  var result=vec3f(0.);
  if(max(longWeight,shortWeight)>.0005){for(var layer=0;layer<4;layer++){
    let stretch=1.+length(point.shiftGradient);
    result+=oceanSampleDisplacement(point.position,layer,footprint*stretch).xyz*select(longWeight,shortWeight,layer==0);
  }}
  let swash=swashPacket(p,swashPoint(p,terrain,point),f.eye.w).x*(1.-smoothstep(.68,2.75,footprint));
  let horizontal=smoothstep(.04,1.25,depth);
  return result*vec3f(horizontal,1.,horizontal)+vec3f(0.,swash,0.);
}
fn spectralFold(point:ShoalPoint)->f32 {
  let depth=point.depth;
  var fold=0.;
  for(var layer=0;layer<4;layer++){
    let m=oceanSampleNormalFoam(point.position,layer);
    fold=max(fold,m.w*select(seaShelter(depth),shortShelter(depth),layer==0));
  }
  return fold;
}
fn surfaceWaveNormals(p:vec2f,terrain:vec3f,dx:vec2f,dy:vec2f,footprint:f32)->SurfaceSea {
  let point=shoalPoint(p,terrain);let depth=point.depth;
  let longWeight=seaShelter(depth)*point.lift;let shortWeight=shortShelter(depth)*point.lift;
  var result=SurfaceSea(vec2f(0.),0.,0.);
  if(depth<4.8 && depth > -.75){
    let swash=swashPacket(p,swashPoint(p,terrain,point),f.eye.w)*(1.-smoothstep(.37,2.35,footprint));
    result.slope=swash.yz;result.foam=swash.w;
  }
  let gx=dx+point.direction*dot(point.shiftGradient,dx);
  let gy=dy+point.direction*dot(point.shiftGradient,dy);
  for(var layer=0;layer<4;layer++){
    let m=oceanNormalGrad(point.position,layer,gx,gy);
    let shelter=select(longWeight,shortWeight,layer==0);
    result.slope+=shoalSlope(point,m.xy)*shelter;
    result.variance+=max(0.,m.z-dot(m.xy,m.xy))*shelter*shelter;
    result.foam=max(result.foam,m.w*select(longWeight,shortWeight,layer==0));
  }
  return result;
}
`,wi=`
const SURF_PI=3.14159265359;
@group(0) @binding(1) var reefGroundLight:texture_2d<f32>;
fn surfGroundVisibility(p:vec3f,w:vec4f)->vec2f {
  let far=max(abs(p.x),abs(p.z));let reef=smoothstep(.25,.91,w.w)*(1.-smoothstep(80.,89.,far));
  if(reef<.001){return vec2f(1.);}
  let visibility=textureSampleLevel(reefGroundLight,seaSampler,p.xz/180.+.5,0.);
  return mix(vec2f(1.),visibility.xy,reef*visibility.a);
}

struct SurfacePoint {
  @builtin(position) clip:vec4f,
  @location(0) world:vec3f,
  @location(1) base:vec2f,
  @location(2) displacement:f32,
  @location(3) @interpolate(flat) poolGrid:u32,
}
struct ModelPoint {
  @builtin(position) clip:vec4f,
  @location(0) world:vec3f,
  @location(1) normal:vec3f,
  @location(2) @interpolate(flat) kind:f32,
  @location(3) @interpolate(flat) instance:u32,
}
fn surfUnit(x:f32)->f32 {return clamp(x,0.,1.);}
fn surfGrid(cell:vec2f)->vec2f {
  let step=oceanGridStep();
  return (floor(f.eye.xz/step)+cell)*step;
}
@vertex fn bedVertex(@location(0) cell:vec2f)->SurfacePoint {
  let xz=surfGrid(cell);let p=vec3f(xz.x,bed(xz),xz.y);
  return SurfacePoint(worldClip(p),p,xz,0.,0u);
}
@vertex fn waterVertex(@location(0) cell:vec2f)->SurfacePoint {return openWaterVertex(cell);}
fn openWaterVertex(cell:vec2f)->SurfacePoint {
  let xz=surfGrid(cell);let terrain=bedField(xz);
  let footprint=oceanGridStep()*max(1.,max(abs(cell.x),abs(cell.y))/19.);
  let outer=1.-smoothstep(7800.,12000.,length(xz-f.eye.xz));
  var d=vec3f(0.);
  if(outer>0.){d=surfaceWaveDisplacement(xz,terrain,footprint)*outer;}
  let p=vec3f(xz.x+d.x,f.misc.y+d.y,xz.y+d.z);
  return SurfacePoint(worldClip(p),p,xz,d.y,0u);
}
@vertex fn modelVertex(@location(0) p:vec3f,@location(1) n:vec3f,
    @location(2) origin:vec4f,@location(3) shape:vec4f,@builtin(instance_index) index:u32)->ModelPoint {
  let s=coastModelScale(coastWeights().y);
  let xz=origin.xy+p.xz*shape.xz*s;
  let pos=vec3f(xz.x,(p.y*shape.y+origin.z)*s,xz.y);
  return ModelPoint(worldClip(pos),pos,normalize(n),origin.w,index);
}
${fn}
// Stretch the dunes across the wind and bend both axes with smooth noise.
fn sandField(p:vec2f,footprint:f32)->vec3f {
  if(footprint>.19){return vec3f(0.);}
  let wind=normalize(f.wind.xy+vec2f(.31,.61));let tangent=vec2f(-wind.y,wind.x);
  let basis=vec2f(dot(p,wind),dot(p,tangent));
  let eddy=noiseField(basis*vec2f(.49,.25)+vec2f(14.1,3.8));
  let q=basis*vec2f(5.8,1.6)+vec2f(eddy.x*1.91,eddy.x*.71);
  var profile=vec3f(0.);var a=.58;var freq=1.;
  for(var i=0u;i<4u;i++){
    let resolved=1.-smoothstep(.21,.61,footprint*5.8*freq);
    if(resolved<.001){break;}
    let n=noiseField(q*freq+vec2f(13.52,6.19)*f32(i));
    profile+=a*vec3f(n.x,freq*n.yz)*resolved;
    freq*=2.13;a*=.43;
  }
  let g=profile.yz*vec2f(5.8,1.6)+dot(profile.yz,vec2f(1.91,.71))*eddy.yz*vec2f(.49,.25);
  return vec3f(profile.x,wind*g.x+tangent*g.y);
}
fn whiteAlbedo(kind:f32)->vec3f {return mix(vec3f(.64,.68,.73),vec3f(.86,.87,.84),1.-kind);}
fn surfaceAlbedo(p:vec3f,footprint:f32,w:vec4f)->vec3f {
  var rgb=vec3f(.12,.15,.155)*max(0.,1.-dot(w,vec4f(1.)))+vec3f(.71,.74,.77)*w.y;
  if(w.x>.001){
    let fp=1.-smoothstep(.024,.092,footprint);
    let g=mix(.5,surfNoise(p.xz*13.8),fp);
    let crest=sandField(p.xz,footprint).x;
    let tint=.56*surfNoise(p.xz*.38)+.20*surfNoise(p.xz*1.75)+.14*g+.10*(.5+crest);
    rgb+=mix(vec3f(.33,.216,.125),vec3f(.65,.48,.29),tint)*w.x;
  }
  if(w.z>.001){
    let crust=saltCrust(p.xz,footprint);let rise=crust.x;
    let brine=smoothstep(.001,.024,f.misc.y-p.y-rise);
    let albedo=mix(vec3f(.57,.60,.615),vec3f(.94,.895,.80),crust.w);
    rgb+=albedo*mix(1.,.75,brine)*w.z;
  }
  if(w.w>.001){rgb+=reefBasaltTint(p,vec3f(0.,1.,0.),footprint)*w.w;}
  return rgb;
}
fn surfaceMaterialNormal(p:vec3f,n:vec3f,footprint:f32,w:vec4f)->vec3f {
  var normal=n;
  if(w.x>.006 && footprint<.18){
    let g=sandField(p.xz,footprint).yz;
    let strength=(.61+.39*surfNoise(p.xz*1.24))*smoothstep(-.20,.08,p.y-f.misc.y);
    normal-=vec3f(g.x,0.,g.y)*.019*w.x*strength;
  }
  if(w.z>.006){
    let crust=saltCrust(p.xz,footprint);
    normal-=vec3f(crust.y,0.,crust.z)*w.z*.92;
  }
  return normalize(normal);
}
fn concreteNormal(p:vec3f,n:vec3f,foot:f32)->vec3f {
  let filterFade=1.-smoothstep(.007,.044,foot);
  if(filterFade<.002){return n;}
  let q=vec2f(p.x+.59*p.y,p.z+.73*p.y)*31.;
  let grain=noiseField(q).yz;
  let g=vec3f(grain.x,dot(grain,vec2f(.59,.73)),grain.y);
  return normalize(n+(g-dot(g,n)*n)*(.036*filterFade));
}
// Replay the same shoaling wave that drives the visible water and buoyancy.
// A wetting event leaves a short-lived high film plus a slower draining stain;
// it is world-space and independent of camera movement and frame rate.
fn swashWetness(p:vec2f,terrain:vec3f,sand:f32,footprint:f32)->f32 {
  let point=shoalPoint(p,terrain);let depth=point.depth;
  if(sand<.002 || depth<-.68 || depth>.55){return 0.;}
  let local=swashPoint(p,terrain,point);
  var envelope=0.;
  // Replay past maxima of the same advected wave groups that drive the mesh.
  for(var i=0;i<7;i++){
    let age=f32(i)*.39;
    let height=swashPacket(p,local,f.eye.w-age).x;
    let hit=smoothstep(-.045,.076,depth+height);
    let retained=.64*exp(-age*.33)+.36*exp(-age*1.95);
    envelope=max(envelope,hit*retained);
  }
  let grain=sandField(p,footprint).x;
  return clamp(envelope*(1.+.13*grain),0.,1.);
}
fn surfaceWetness(p:vec3f,terrain:vec3f,w:vec4f,footprint:f32)->f32 {
  let depth=f.misc.y-p.y;
  let stain=.70*(1.-smoothstep(.04,.77,p.y-f.misc.y))*(w.w+.33*w.y);
  var saltRise=0.;
  if(w.z>.01){saltRise=saltCrust(p.xz,footprint).x;}
  let damp=mix(smoothstep(-.068,.16,depth),smoothstep(.0008,.029,depth-saltRise),w.z);
  let history=swashWetness(p.xz,terrain,w.x,footprint);
  return max(max(damp,mix(stain,history,w.x)),f.weather.z*(.33+.36*w.w));
}
fn wetRoughness(w:vec4f,wet:f32)->f32 {
  let film=mix(.14,.062,smoothstep(.31,.99,wet));
  let base=mix(.24+.19*w.w-.195*w.z,film,w.x);
  return mix(.74,base,smoothstep(0.,.82,wet));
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
// Stable world-space quartz grains. Integrate a broader, dimmer lobe as the
// pixel footprint exceeds the grain instead of strobing between hash cells.
fn sandGlints(p:vec3f,n:vec3f,v:vec3f,footprint:f32,distance:f32,wet:f32,sand:f32,lamp:SurfLight)->vec3f {
  if(sand<.04 || distance>=12. || wet>.54 || footprint>.055 || dot(n,f.sun.xyz)<.05){return vec3f(0.);}
  let q=p.xz*44.;let cell=floor(q);let seed=surfHash(cell+74.);
  if(seed<.937){return vec3f(0.);}
  let grain=vec2f(surfHash(cell+89.3),surfHash(cell-14.1))*.47+.265;
  let sigma=.078+footprint*28.;
  let rel=(fract(q)-grain)/sigma;
  let coverage=exp(-dot(rel,rel)*1.8)*(.0061/(sigma*sigma));
  let tilt=(vec2f(surfHash(cell+73.9),surfHash(cell+31.2))-.5)*.37;
  let crystal=normalize(n+vec3f(tilt.x,0.,tilt.y));
  let peak=pow(max(0.,dot(crystal,normalize(v+f.sun.xyz))),118.);
  let gate=(1.-smoothstep(7.,12.,distance))*(1.-smoothstep(.16,.54,wet));
  return lamp.sun*(gate*peak*coverage*sand*.46);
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
      let u=ring*.75;
      let pulse=u*exp(-u*u)*(.62-.32*u*u);
      slope+=delta/max(.02,r)*pulse*(1.-phase)*smoothstep(0.,.12,phase);
    }
  }
  return slope*.20*rain;
}
struct FoamOptics { scatter:f32, cover:f32, shade:f32 }
fn foamedWater(p:vec2f,footprint:f32,density:f32)->FoamOptics {
  if(density<.018){return FoamOptics(0.,0.,1.);}
  let wind=normalize(f.wind.xy+vec2f(.34,.55));let crosswind=vec2f(-wind.y,wind.x);
  let q0=p-f.wind.zw*.028;
  let q=vec2f(dot(q0,wind),dot(q0,crosswind));
  let vort=noiseField(q*.57+vec2f(14.82,-71.9)).yz;
  let domain=q+vec2f(-vort.y,vort.x)*.73;
  let fp=footprint;
  let first=surfNoise(domain*vec2f(.85,1.6));
  let second=surfNoise(domain*vec2f(2.3,4.6)+vec2f(first*1.4,23.2));
  let third=surfNoise(domain*vec2f(6.8,14.2)+vec2f(second*1.32,first*.82));
  let cotton=.48*first+.33*mix(second,.5,smoothstep(.095,.43,fp))+.19*mix(third,.5,smoothstep(.035,.19,fp));
  let porosity=mix(.55,surfNoise(domain*vec2f(30.,50.)+13.1),1.-smoothstep(.012,.057,fp));
  let mist=smoothstep(.038,.31,density)*(.22+.39*cotton)*(1.-.55*smoothstep(.52,.83,density));
  let filaments=smoothstep(.31,.66,density)*smoothstep(.36,.73,cotton+.32*density);
  let foam=smoothstep(.58,.91,density)*mix(.67,.99,smoothstep(.21,.73,porosity));
  return FoamOptics(mist,clamp(max(foam,filaments*.67),0.,.96),mix(.66,1.06,porosity));
}
fn waterFoamField(p:vec2f,fft:f32,depth:f32,stir:f32)->f32 {
  let advected=foamAt(p);
  let local=fft*(.40+.36*stir)*smoothstep(-.046,.14,depth);
  return max(local*(1.-.67*advected.y),advected.x*advected.y);
}
`,un=wi+`
@group(0) @binding(2) var poolWaveMap:texture_2d<f32>;
@group(0) @binding(3) var poolGroundLight:texture_2d<f32>;
@group(0) @binding(4) var poolCausticMap:texture_2d<f32>;
@vertex fn detailedWaterVertex(@location(0) xz:vec2f,@builtin(instance_index) index:u32)->SurfacePoint {
  if(index==0u){return openWaterVertex(xz);}
  let pool=coastWeights().y;
  let edge=poolPerimeterWeight(xz)*smoothstep(.05,.80,pool);
  var open=vec3f(0.);
  if(edge<.999){
    let cell=xz/oceanGridStep()-floor(f.eye.xz/oceanGridStep());
    let footprint=oceanGridStep()*max(1.,max(abs(cell.x),abs(cell.y))/19.);
    open=surfaceWaveDisplacement(xz,bedField(xz),footprint);
  }
  let wave=poolWaveHeight(poolWaveMap,foamSampler,xz)*smoothstep(.05,.80,pool);
  let d=open*(1.-edge)+vec3f(0.,wave,0.);
  let p=vec3f(xz.x+d.x,f.misc.y+d.y,xz.y+d.z);
  return SurfacePoint(worldClip(p),p,xz,d.y,1u);
}
fn poolBakedVisibility(p:vec3f,n:vec3f,instance:u32)->vec2f {
  if(instance==POOL_GROUND && !poolInsideDomain(p.xz)){return vec2f(1.);}
  return textureSampleLevel(poolGroundLight,foamSampler,poolLightUv(p,n,instance),0.).xy;
}
fn builtLambert(p:vec3f,n:vec3f,lamp:SurfLight,visibility:vec2f,withPool:bool)->vec3f {
  let diffuse=skyDiffuse(n);
  var lighting=diffuse*visibility.y+(surfLambert(n,lamp)-diffuse)*visibility.x;
  if(withPool){lighting+=poolBounce(p,n,surfKey())*(diffuse+lamp.sun*.33+lamp.moon*.24);}
  return lighting;
}
fn surfCaustic(p:vec3f,n:vec3f,footprint:f32,lamp:SurfLight,instance:u32)->vec3f {
  let depth=f.misc.y-p.y;
  if(f.sun.y<.024 || depth<.015 || (instance==POOL_GROUND && !poolInsideDomain(p.xz))){return vec3f(0.);}
  let q=poolLightUv(p,n,instance);
  let focus=textureSampleLevel(poolCausticMap,foamSampler,q,0.).rgb;
  return lamp.sun*max(f.sun.y,0.)*(1.-smoothstep(.26,.82,footprint))*focus;
}
fn groundReceiver(p:vec3f,n:vec3f,lamp:SurfLight,w:vec4f,footprint:f32)->vec3f {
  let withPool=w.y>.026;
  let depth=f.misc.y-p.y;
  var visibility=surfGroundVisibility(p,w);
  if(withPool){visibility*=poolBakedVisibility(p,n,POOL_GROUND);}
  var light=builtLambert(p,n,lamp,visibility,withPool);
  if(withPool && depth>.014){light+=surfCaustic(p,n,footprint,lamp,POOL_GROUND);}
  return light;
}
fn submergedReceiver(p:vec3f,n:vec3f,lamp:SurfLight,w:vec4f,footprint:f32,kind:f32,instance:u32)->vec3f {
  let d=max(0.,f.misc.y-p.y);
  let beam=waterBeer(surfExtinction(w),d/max(.27,sqrt(.56+.44*f.sun.y*f.sun.y)));
  if(kind>=0.){
    let received=builtLambert(p,n,lamp,poolBakedVisibility(p,n,instance),true)+surfCaustic(p,n,footprint,lamp,instance);
    return whiteAlbedo(kind)*received*beam;
  }
  return surfaceAlbedo(p,footprint,w)*groundReceiver(p,n,lamp,w,footprint)*beam;
}

@fragment fn bedFragment(input:SurfacePoint)->@location(0) vec4f {
  let p=input.world;let footprint=max(length(dpdx(p.xz)),length(dpdy(p.xz)));
  let terrain=bedField(p.xz);let weights=coastWeights();
  let n=surfaceMaterialNormal(p,bedNormal(terrain),footprint,weights);
  let delta=f.eye.xyz-p;let distance=length(delta);let v=delta/max(.001,distance);
  let lamp=surfLight(p);let color=surfaceAlbedo(p,footprint,weights);
  let wet=surfaceWetness(p,terrain,weights,footprint);
  let roughness=wetRoughness(weights,wet);
  let fresnel=wet*surfFresnel(dot(n,v),.028);
  let reflection=skySpecular(reflect(-v,n),roughness);
  let receiver=groundReceiver(p,n,lamp,weights,footprint);
  let darker=mix(1.,.52,wet*(.75+.25*weights.x+.25*weights.w));
  var rad=color*receiver*darker*(1.-fresnel)+reflection*fresnel
    +surfGloss(n,v,lamp,roughness,.026)*(.11+.42*wet)
    +sandGlints(p,n,v,footprint,distance,wet,weights.x,lamp);
  if(waterEyeDepth()>0.){
    let depth=max(0.,f.misc.y-p.y);
    rad=surfUnderwater(rad*waterBeer(surfExtinction(weights),depth/.76),distance,p.y,weights,lamp);
  }else{rad=surfFar(rad,-v,distance);}
  return vec4f(displayRGB(rad),1.);
}
@fragment fn modelFragment(input:ModelPoint)->@location(0) vec4f {
  let p=input.world;let footprint=max(length(dpdx(p)),length(dpdy(p)));
  let delta=f.eye.xyz-p;let distance=length(delta);let v=delta/max(.001,distance);
  let n=concreteNormal(p,input.normal,footprint);let lamp=surfLight(p);let weights=coastWeights();
  let depth=f.misc.y-p.y;
  let wet=max(f.weather.z*.31,smoothstep(-.46,.01,depth));
  let contact=.76+.24*smoothstep(.02,1.56,p.y-bed(p.xz));
  var irradiance=builtLambert(p,n,lamp,poolBakedVisibility(p,input.normal,input.instance),true);
  if(depth>0.){irradiance+=surfCaustic(p,input.normal,footprint,lamp,input.instance);}
  let r=mix(.71,.275,wet);
  let glossy=surfGloss(n,v,lamp,r,.031);
  let env=skySpecular(reflect(-v,n),r);
  let f0=wet*surfFresnel(dot(n,v),.037);
  var rad=whiteAlbedo(input.kind)*irradiance*contact*mix(1.,.78,wet)*(1.-f0)+glossy+env*f0;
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
  let poolGrid=input.poolGrid!=0u;
  let p=input.world;let dx=dpdx(input.base);let dy=dpdy(input.base);
  let footprint=max(length(dx),length(dy));let w=coastWeights();
  let approximateFloor=-.83+.24*smoothstep(-32.,6.,p.z);
  let localPool=(input.poolGrid!=0u && w.y>.993 && abs(p.x)<15.8 && p.z> -29.8 && p.z<7.8);
  var ground=vec3f(approximateFloor,0.,0.);
  if(!localPool){ground=bedField(p.xz);}
  let aa=clamp(fwidth(p.y-ground.x)*.68,.004,.135);
  if(!poolGrid && w.y>.05 && poolInsideDomain(input.base)){discard;}
  var depth=p.y-ground.x;
  if(w.z>.001){depth-=w.z*saltCrust(p.xz,footprint).x;}
  let cover=smoothstep(-aa,mix(.12,.008,w.z)+aa*.30,depth);
  if(cover<=0.){discard;}
  let delta=f.eye.xyz-p;let distance=length(delta);let v=delta/max(.001,distance);
  let above=waterEyeDepth()<=0.;
  if(above && distance>32000.){
    return vec4f(displayRGB(surfFar(vec3f(0.),-v,distance)),1.);
  }
  let lamp=surfLight(p);let scatter=surfScatter(lamp,w);let extinction=surfExtinction(w);
  var waves=SurfaceSea(vec2f(0.),0.,0.);
  var slope=vec2f(0.);
  let poolMorph=smoothstep(.05,.8,w.y)*f32(poolGrid);let edge=poolPerimeterWeight(input.base)*poolMorph;
  if(edge<.999){
    let terrain=bedField(input.base);
    waves=surfaceWaveNormals(input.base,terrain,dx,dy,footprint);
    slope=(waves.slope+surfRain(p.xz,footprint,depth))*(1.-edge);
  }
  if(poolGrid){slope+=poolWaveSample(poolWaveMap,foamSampler,input.base).yz*poolMorph;}
  waves.variance*=(1.-edge)*(1.-edge);waves.foam*=1.-edge;
  let upNormal=normalize(vec3f(-slope.x,1.,-slope.y));
  let face=select(-upNormal,upNormal,above);
  let bias=smoothstep(.005,.12,abs(v.y))*(1.-smoothstep(-.30,.025,dot(face,v)));
  let n=normalize(mix(face,vec3f(0.,select(-1.,1.,above),0.),bias*.85));
  let r=clamp(pow(mix(.000023,.0000012,w.z)+.38*waves.variance+.007*f.weather.z,.25),mix(.061,.032,w.z),.48);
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
      reflectedWater=submergedReceiver(q,bedNormal(local.xyz),lamp,w,max(.20,footprint),-1.,POOL_GROUND)*tr+scatter*(1.-tr);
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
      let wallLight=builtLambert(wall,hit.normal,surfLight(wall),poolBakedVisibility(wall,hit.normal,hit.instance),true);
      env=mix(whiteAlbedo(hit.kind)*wallLight,env,smoothstep(.14,.43,r));
    }
  }
  var transmission=scatter;
  if(depth<28. && distance<620. && ray.y<-.055){
    let floor=surfTraceBed(p,ray,depth);var t=floor.w;var normal=bedNormal(floor.xyz);var kind=-1.;var instance=POOL_GROUND;
    if(w.y>.025){
      let hit=poolRefract(p,ray,t);
      if(hit.kind>=0.){normal=hit.normal;t=hit.travel;kind=hit.kind;instance=hit.instance;}
    }
    let q=p+ray*t;let beer=waterBeer(extinction,t);
    let lit=submergedReceiver(q,normal,lamp,w,footprint*(1.+.084*t),kind,instance);
    let through=lit*beer*(1.-.53*w.z*smoothstep(.014,.20,depth))+scatter*(1.-beer);
    transmission=mix(through,scatter,max(smoothstep(14.,28.,depth),smoothstep(290.,620.,distance)));
  }
  let crest=smoothstep(.07,.96,input.displacement)*smoothstep(.11,.67,length(slope));
  let forward=pow(surfUnit(dot(-v,f.sun.xyz)),4.);
  transmission+=crest*forward*lamp.sun*waterBeer(extinction,.8+1.6*(1.-crest))*vec3f(.017,.068,.084);
  let direct=surfGloss(n,v,lamp,r,.02037)*(1.-.54*w.z);

  let shear=smoothstep(.12,.59,length(slope));
  let density=waterFoamField(p.xz,waves.foam,depth,shear);
  let foam=foamedWater(p.xz,footprint,density);
  let foamLight=surfLambert(upNormal,lamp)*vec3f(.83,.87,.88);
  transmission=mix(transmission,transmission*.55+foamLight*.45,foam.scatter);
  let lit=mix(transmission*(1.-fresnel)+env*fresnel+direct,foamLight*foam.shade,foam.cover);
  let sheet=mix(.32+.68*fresnel,1.,smoothstep(0.,.12,depth));
  let opacity=cover*max(sheet,foam.cover);
  return vec4f(displayRGB(surfFar(lit,-v,distance)),opacity);
}
`,dn=wi+`
fn coastKey(p:vec3f,n:vec3f,lamp:SurfLight,footprint:f32)->vec3f {
  let visibility=surfGroundVisibility(p,coastWeights());
  let ambient=skyDiffuse(n);
  var radiance=ambient*visibility.y+(surfLambert(n,lamp)-ambient)*visibility.x;
  let depth=f.misc.y-p.y;
  let fade=(1.-coastWeights().z)*smoothstep(.02,.23,depth)*(1.-smoothstep(.085,.44,footprint))*exp(-depth*.71);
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
  let terrain=bedField(p.xz);let w=coastWeights();let n=surfaceMaterialNormal(p,bedNormal(terrain),footprint,w);
  let delta=f.eye.xyz-p;let distance=length(delta);let v=delta/max(.001,distance);
  let lamp=surfLight(p);let wet=surfaceWetness(p,terrain,w,footprint);
  let roughness=wetRoughness(w,wet);
  let f0=wet*surfFresnel(dot(n,v),.028);
  let receiver=coastKey(p,n,lamp,footprint);
  let reflectance=skySpecular(reflect(-v,n),roughness)*f0;
  var lit=surfaceAlbedo(p,footprint,w)*receiver*mix(1.,.52,wet*(.75+.25*w.x+.25*w.w))*(1.-f0)
    +reflectance+surfGloss(n,v,lamp,roughness,.026)*(.11+.42*wet)
    +sandGlints(p,n,v,footprint,distance,wet,w.x,lamp)
    +saltGlint(p,n,v,footprint,distance,f.misc.y-p.y,w.z,lamp);
  if(waterEyeDepth()>0.){
    lit=surfUnderwater(lit*waterBeer(surfExtinction(w),max(0.,f.misc.y-p.y)/.76),distance,p.y,w,lamp);
  }else{lit=surfFar(lit,-v,distance);}
  return vec4f(displayRGB(lit),1.);
}
@fragment fn coastModelFragment(input:ModelPoint)->@location(0) vec4f {
  let p=input.world;let n=input.normal;let w=coastWeights();let lamp=surfLight(p);
  let delta=f.eye.xyz-p;let distance=length(delta);let v=delta/max(.001,distance);
  let wet=max(f.weather.z*.49,smoothstep(-.46,.01,f.misc.y-p.y));
  let r=mix(.67,.27,wet);
  let gloss=surfGloss(n,v,lamp,r,.031);
  var lit=whiteAlbedo(input.kind)*surfLambert(n,lamp)*mix(1.,.78,wet)+gloss;
  if(waterEyeDepth()>0.){lit=surfUnderwater(lit,distance,p.y,w,lamp);}
  else{lit=surfFar(lit,-v,distance);}
  return vec4f(displayRGB(lit),1.);
}
@fragment fn coastWaterFragment(input:SurfacePoint)->@location(0) vec4f {
  let p=input.world;let dx=dpdx(input.base);let dy=dpdy(input.base);
  let fp=max(length(dx),length(dy));
  let w=coastWeights();let ground=bedField(p.xz);
  let aa=clamp(fwidth(p.y-ground.x)*.68,mix(.008,.0028,w.z),.135);
  var depth=p.y-ground.x;
  if(w.z>.001){depth-=w.z*saltCrust(p.xz,fp).x;}
  let cover=smoothstep(-aa,mix(.12,.008,w.z)+aa*.30,depth);
  if(cover<=0.){discard;}
  let delta=f.eye.xyz-p;let distance=length(delta);let v=delta/max(.001,distance);
  let above=waterEyeDepth()<=0.;
  if(above && distance>32000.){return vec4f(displayRGB(surfFar(vec3f(0.),-v,distance)),1.);}
  let waves=surfaceWaveNormals(input.base,bedField(input.base),dx,dy,fp);
  let slope=waves.slope+surfRain(p.xz,fp,depth);
  let up=normalize(vec3f(-slope.x,1.,-slope.y));
  let face=select(-up,up,above);
  let bias=smoothstep(.005,.12,abs(v.y))*(1.-smoothstep(-.30,.025,dot(face,v)));
  let n=normalize(mix(face,vec3f(0.,select(-1.,1.,above),0.),bias*.85));
  let r=clamp(pow(mix(.000023,.0000012,w.z)+.38*waves.variance+.007*f.weather.z,.25),mix(.061,.032,w.z),.48);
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
  let density=waterFoamField(p.xz,waves.foam,depth,smoothstep(.12,.59,length(slope)));
  let foam=foamedWater(p.xz,fp,density);
  let foamLight=surfLambert(up,lamp)*vec3f(.83,.87,.88);
  through=mix(through,through*.55+foamLight*.45,foam.scatter);
  let lit=mix(through*(1.-fresnel)+env*fresnel+direct,foamLight*foam.shade,foam.cover);
  let opacity=cover*max(foam.cover,mix(.32+.68*fresnel,1.,smoothstep(0.,mix(.12,.018,w.z),depth)));
  return vec4f(displayRGB(surfFar(lit,-v,distance)),opacity);
}
`,cr=[{length:3.7,rotation:0},{length:19.3,rotation:.37},{length:89,rotation:-.61},{length:397,rotation:.89}],De=cr.length,pn=3.3,hn=33*Math.PI/180,mn=[5.5,1.28,.275],zt=`const seaPatch=array<f32,4>(${cr.map(e=>e.length.toFixed(1))});
const seaRotation=array<f32,4>(${cr.map(e=>e.rotation.toFixed(2))});
fn seaRotate(p:vec2f,a:f32)->vec2f{return vec2f(cos(a)*p.x-sin(a)*p.y,sin(a)*p.x+cos(a)*p.y);}`,ta=`
fn oceanUv(p:vec2f,cascade:i32)->vec2f {
  return seaRotate(p,seaRotation[cascade])/seaPatch[cascade]+.5;
}
fn oceanSampleDisplacement(p:vec2f,cascade:i32,footprint:f32)->vec4f {
  let cells=footprint*f32(textureDimensions(dispMap).x)/seaPatch[cascade];
  let lod=log2(max(1.,cells));
  return textureSampleLevel(dispMap,seaSampler,oceanUv(p,cascade),cascade,lod);
}
fn oceanSampleNormalFoam(p:vec2f,cascade:i32)->vec4f {
  return textureSampleLevel(normMap,seaSampler,oceanUv(p,cascade),cascade,0.);
}
fn oceanNormalGrad(p:vec2f,cascade:i32,dx:vec2f,dz:vec2f)->vec4f {
  let a=seaRotation[cascade];let size=seaPatch[cascade];
  return textureSampleGrad(normMap,seaSampler,oceanUv(p,cascade),cascade,seaRotate(dx,a)/size,seaRotate(dz,a)/size);
}
fn oceanGridStep()->f32 {return select(select(.85,.60,f.view.z>=1.5),1.20,f.view.z<.5);}
`,bi=`
const G:f32=9.81;
const CAPILLARY:f32=.000074;
const SPECTRUM_DEPTH:f32=72.;
fn omegaAt(k:f32)->f32 {return sqrt((G+CAPILLARY*k*k)*k*tanh(k*SPECTRUM_DEPTH));}
`,vn=`${me}${zt}${bi}
struct H0 { v: array<vec2f>, };
@group(1) @binding(0) var<storage, read_write> h0: H0;
const N: u32 = __N__;
const PI: f32 = 3.14159265359;

fn hash(v:u32)->u32 {var x=(v^(v>>16u))*0x7feb352du;x=(x^(x>>15u))*0x846ca68bu;return x^(x>>16u);}
fn gaussian(seed:u32)->vec2f {
  let r=sqrt(-2.*log((f32(hash(seed+839u)>>8u)+0.5)/16777216.));
  let phi=2.*PI*f32(hash(seed+59843u)>>8u)/16777216.;
  return r*vec2f(cos(phi),sin(phi));
}
fn band(k:f32,c:u32)->f32 {
  let cuts=array<f32,3>(${mn.map(e=>e.toFixed(3))});var w=1.;
  if(c<3u){w*=smoothstep(cuts[c]*0.75,cuts[c]*1.25,k);}
  if(c>0u){w*=1.-smoothstep(cuts[c-1u]*0.75,cuts[c-1u]*1.25,k);}return w;
}
// S(omega) normalized to the requested variance Hs^2/16. The integral of the
// dimensionless JONSWAP shape at gamma=3.3 is 0.3049896.
fn jonswap(omega:f32,peak:f32,hs:f32)->f32 {
  let x=omega/peak; let inverse=1./x; let inverse2=inverse*inverse;
  let sigma=select(.09,.07,x<1.); let offset=(x-1.)/sigma;
  let peakEnhancement=pow(${pn},exp(-.5*offset*offset));
  return hs*hs*inverse2*inverse2*inverse*exp(-1.25*inverse2*inverse2)*peakEnhancement/(16.*.3049896*peak);
}
// Normalized cosine-power lobes approximate Mitsuyasu spreading with a
// speed-dependent long-wave concentration and a broad equilibrium tail.
fn spread(cosine:f32,relative:f32,speed:f32)->f32 {
  let c2=cosine*cosine;let c4=c2*c2;let c8=c4*c4;
  let narrow=mix(c8*128./(35.*PI),c8*c8*32768./(6435.*PI),smoothstep(5.,21.,speed));
  let broad=mix(1./(2.*PI),c2*2./PI,.48);
  return mix(broad,narrow,.94*(1.-smoothstep(1.,3.7,relative)));
}
// Elfouhaily high-wave-number saturation B_h/k^3. The weak floor keeps
// gravity-capillary texture after the wind drops. Polar conversion adds 1/k.
fn capillaryTail(k:f32,omega:f32,speed:f32)->f32 {
  let drag=.001*(.75+.067*speed);
  let friction=speed*sqrt(drag);
  let logRatio=log(max(.01,friction/.23));
  let alpha=clamp(.01*(1.+select(logRatio,3.*logRatio,logRatio>0.)),.00065,.032);
  let shape=k/370.-1.;
  return smoothstep(12.,55.,k)*.5*alpha*(.23*k/omega)*exp(-.25*shape*shape)/(k*k*k);
}
@compute @workgroup_size(8,8,1) fn main(@builtin(global_invocation_id) id:vec3u){
  let c=id.z;let index=(c*N+id.y)*N+id.x;let dk=2.*PI/seaPatch[c];
  let q=select(vec2f(id.xy),vec2f(id.xy)-f32(N),id.xy>vec2u(N/2u));let k=seaRotate(q*dk,-seaRotation[c]);let m=length(k);
  if(m==0.||any(id.xy==vec2u(N/2u))){h0.v[index]=vec2f(0.);return;}
  let speed=length(f.wind.xy);
  let windDirection=select(vec2f(1.,0.),f.wind.xy/max(speed,0.001),speed>0.001);
  let swellDirection=seaRotate(windDirection,${hn.toFixed(8)});
  let kh=m*SPECTRUM_DEPTH;let th=tanh(kh);let omega=omegaAt(m);
  let surface=CAPILLARY*m*m;
  let groupSpeed=.5*((G+3.*surface)*th+(G+surface)*kh*(1.-th*th))/omega;
  let depthFrequency=omega*sqrt(SPECTRUM_DEPTH/G);
  let tma=select(1.-.5*pow(max(2.-depthFrequency,0.),2.),.5*depthFrequency*depthFrequency,depthFrequency<1.);
  let nyquist=2.*max(abs(q.x),abs(q.y))/f32(N);
  let cellArea=band(m,c)*(1.-smoothstep(.79,1.,nyquist))*tma*dk*dk/m;
  // With positive time in exp(i*(k*x + omega*t)), propagation is toward -k.
  let aw=max(0.,dot(-k/m,windDirection));let asw=max(0.,dot(-k/m,swellDirection));
  let windPeak=.855*G/clamp(speed,.5,18.);
  // Keep the discrete storm sea energetic as the peak approaches the longest tile modes.
  let windHeight=.46*pow(speed/5.,1.53)*(1.+.13*smoothstep(12.,25.,speed));
  let swellHeight=mix(.26,.64,smoothstep(0.,17.,speed));
  let windSpread=spread(aw,omega/windPeak,speed);
  let swellSpread=pow(asw,8.)*128./(35.*PI);
  let windVariance=cellArea*windSpread*(groupSpeed*jonswap(omega,windPeak,windHeight)+capillaryTail(m,omega,speed));
  let swellVariance=cellArea*swellSpread*groupSpeed*jonswap(omega,2.*PI/10.5,swellHeight);
  // The same signed mode keeps its phase when the quality setting changes.
  let seed=(c*512u+u32(i32(q.y)+256))*512u+u32(i32(q.x)+256);
  h0.v[index]=.5*(gaussian(seed)*sqrt(windVariance)+gaussian(seed^0x9e3779b9u)*sqrt(swellVariance));
}
`,yn=`${me}${zt}${bi}
struct H0 { v: array<vec2f>, };
struct Spectrum { v: array<vec4f>, };
@group(1) @binding(0) var<storage, read> h0: H0;
@group(1) @binding(1) var<storage, read_write> spectrum: Spectrum;
const N: u32 = __N__;
const PI2: f32 = 6.28318530718;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  if (gid.x >= N || gid.y >= N || gid.z >= 4u) { return; }
  let c = gid.z;
  let index = c * N * N + gid.y * N + gid.x;
  let sx = select(f32(gid.x), f32(gid.x) - f32(N), gid.x > N / 2u);
  let sy = select(f32(gid.y), f32(gid.y) - f32(N), gid.y > N / 2u);
  let kk=PI2*vec2f(sx,sy)/seaPatch[c];
  let kmag=max(length(kk),1e-8);let omega=omegaAt(kmag);
  let h=h0.v[index];let neg=h0.v[c*N*N+((N-gid.y)%N)*N+((N-gid.x)%N)];
  let t=omega*f.eye.w;let co=cos(t);let si=sin(t);
  let ht=vec2f((h.x+neg.x)*co-(h.y+neg.y)*si,(h.x-neg.x)*si+(h.y-neg.y)*co);
  let unit=kk/kmag;
  spectrum.v[index]=vec4f(ht,unit.y*ht.x+unit.x*ht.y,unit.y*ht.y-unit.x*ht.x);
}
`;function gn(e){if(e!==128&&e!==256)throw new RangeError("Ocean FFT resolution must be 128 or 256");return`
const N: u32 = ${e}u;
const LOG_N: u32 = ${Math.log2(e)}u;
const PI2: f32 = 6.28318530718;
@group(0) @binding(0) var<storage, read> source: array<vec4f>;
@group(0) @binding(1) var<storage, read_write> destination: array<vec4f>;
var<workgroup> samples: array<vec4f, ${e}>;
var<workgroup> twiddles: array<vec2f, ${e/2}>;

fn cmul(a:vec2f,b:vec2f)->vec2f {return vec2f(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}

@compute @workgroup_size(${e/2})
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
`}const xn=`${zt}
@group(0) @binding(0) var<storage,read> spatial:array<vec4f>;
@group(0) @binding(1) var displacementOut:texture_storage_2d_array<rgba16float,write>;
@group(0) @binding(2) var momentsOut:texture_storage_2d_array<rgba16float,write>;
const N:u32=__N__;
fn cell(c:u32,x:u32,y:u32)->vec4f {return spatial[(c*N+y%N)*N+x%N];}
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) id:vec3u){
  let c=id.z;let x=id.x;let y=id.y;
  let h=cell(c,x,y);let scale=f32(N)/(12.*seaPatch[c]);
  // Fourth-order periodic derivatives retain the short gravity-capillary band.
  let dx=(8.*(cell(c,x+1u,y)-cell(c,x+N-1u,y))-cell(c,x+2u,y)+cell(c,x+N-2u,y))*scale;
  let dz=(8.*(cell(c,x,y+1u)-cell(c,x,y+N-1u))-cell(c,x,y+2u)+cell(c,x,y+N-2u))*scale;
  let chop=-1.52;
  let jac=(1.+chop*dx.z)*(1.+chop*dz.w)-chop*chop*dz.z*dx.w;
  let fold=1.-smoothstep(.42,.55,jac);
  let push=seaRotate(h.zw*chop,-seaRotation[c]);
  let slope=seaRotate(vec2f(dx.x,dz.x),-seaRotation[c])/max(.52,jac);
  textureStore(displacementOut,id.xy,c,vec4f(push.x,h.x,push.y,1.));
  textureStore(momentsOut,id.xy,c,vec4f(slope,dot(slope,slope),fold));
}
`,wn=`
@group(0) @binding(0) var displacementIn:texture_2d_array<f32>;
@group(0) @binding(1) var momentsIn:texture_2d_array<f32>;
@group(0) @binding(2) var displacementOut:texture_storage_2d_array<rgba16float,write>;
@group(0) @binding(3) var momentsOut:texture_storage_2d_array<rgba16float,write>;
fn boxAverage(input:texture_2d_array<f32>,p:vec2u,c:u32)->vec4f {
  return .25*(textureLoad(input,p,c,0)+textureLoad(input,p+vec2u(1,0),c,0)
    +textureLoad(input,p+vec2u(0,1),c,0)+textureLoad(input,p+vec2u(1,1),c,0));
}
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=textureDimensions(displacementOut))){return;}
  let p=2u*id.xy;let c=id.z;
  textureStore(displacementOut,id.xy,c,boxAverage(displacementIn,p,c));
  // Accumulate raw moments. Derive variance only after anisotropic sampling,
  // including between-texel variance and trilinear interpolation.
  textureStore(momentsOut,id.xy,c,boxAverage(momentsIn,p,c));
}
`,bn=`${me}${Je}${At}${zt}
@group(1) @binding(0) var dispMap: texture_2d_array<f32>;
@group(1) @binding(1) var normMap: texture_2d_array<f32>;
@group(1) @binding(2) var<storage, read_write> probes: array<vec4f>;
@group(1) @binding(3) var seaSampler:sampler;
${ta}${ea}${xi(2)}${Dr}
@group(3) @binding(0) var poolWaveMap:texture_2d<f32>;
@group(3) @binding(1) var poolWaveSampler:sampler;
fn writeProbe(index:u32,worldXZ:vec2f){
  // Invert the small choppy horizontal shift so the probe stays at the
  // requested Eulerian XZ, instead of riding the displaced mesh vertex.
  var p=worldXZ;let footprint=oceanGridStep();
  for(var i=0u;i<3u;i++) {
    let keep=1.-poolPerimeterWeight(p)*smoothstep(.05,.8,coastWeights().y);
    let d=surfaceWaveDisplacement(p,bedField(p),footprint);
    p=worldXZ-keep*d.xz;
  }
  let terrain=bedField(p);let point=shoalPoint(p,terrain);
  let open=surfaceWaveDisplacement(p,terrain,footprint).y;
  let waveHeight=poolBlendWave(p,vec3f(open,0.,0.),poolWaveSample(poolWaveMap,poolWaveSampler,p),coastWeights().y).x;
  let advected=foamAt(worldXZ);
  var foam=max(advected.x*advected.y,.45*spectralFold(point));
  let sea=f.misc.y+waveHeight;
  var floorHeight=bed(worldXZ);
  if(f.beds.z>.05){floorHeight=poolProbeFloor(worldXZ,sea,floorHeight);}
  if(f.misc.x>.05){floorHeight=reefGroundHeight(worldXZ,floorHeight);}
  let depthBelowSea=max(0.,sea-floorHeight);
  let wet=vec3f(worldXZ.x,sea,worldXZ.y);
  foam=max(foam,rockWash(wet,waveHeight));
  foam=max(foam,(f.beds.y+f.misc.x)*(1.-smoothstep(.02,.46,abs(depthBelowSea-.07)))*smoothstep(-.03,.12,waveHeight)*select(0.,1.,depthBelowSea>0.));
  probes[index*2u]=vec4f(worldXZ.x,sea,worldXZ.y,waveHeight);
  probes[index*2u+1u]=vec4f(depthBelowSea,foam,f.eye.w,0.);
}
@compute @workgroup_size(1)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  // Dispatch independent records so backends compile only one positional probe.
  if(gid.x<5u){
    const offsets=array<vec2f,5>(vec2f(0.,6.),vec2f(0.,-6.),vec2f(6.,0.),vec2f(-6.,0.),vec2f(0.));
    writeProbe(gid.x,f.eye.xz+offsets[gid.x]);return;
  }
  let c=i32(gid.x)-5;
  // Displacement alpha distinguishes computed field texels from an untouched texture.
  var energy=vec2f(0.);var valid=0.;
  for(var i=0u;i<32u;i++){
    let q=(vec2f(vec2u((i*13u)%37u,(i*17u)%41u))+vec2f(0.39,0.61))/vec2f(37.,41.)-0.5;
    let p=seaRotate(q*seaPatch[c],-seaRotation[c]);
    let d=oceanSampleDisplacement(p,c,0.);let n=oceanSampleNormalFoam(p,c);
    if(d.w==1. && n.z>=0. && abs(d.y)<=32. && all(abs(n.xy)<=vec2f(32.))){
      energy+=vec2f(d.y*d.y,dot(n.xy,n.xy));valid+=1.;
    }
  }
  probes[10+c]=vec4f(sqrt(energy/max(1.,valid)),valid,0.);
}
`,Mr=(e,t)=>e.replaceAll("__N__",String(t)),Na=(e,t)=>Math.ceil(e/t),Ca=new WeakMap;function ra(e){let t=Ca.get(e);if(!t){const r=GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT|GPUShaderStage.COMPUTE;t=e.createBindGroupLayout({label:"Ocean surface sampling",entries:[{binding:0,visibility:r,texture:{sampleType:"float",viewDimension:"2d-array"}},{binding:1,visibility:r,texture:{sampleType:"float",viewDimension:"2d-array"}},{binding:2,visibility:r,sampler:{type:"filtering"}}]}),Ca.set(e,t)}return t}function Ba(e,t){const r=t*8;return{position:[e[r],e[r+1],e[r+2]],height:e[r+3],depth:e[r+4],foam:e[r+5]}}async function qa(e,t,r){const a=gn(r),i=r*r*De,o=ra(e),n=GPUShaderStage.COMPUTE,c=(S,E,R)=>({binding:S,visibility:n,buffer:{type:E,minBindingSize:R}}),s=S=>({binding:S,visibility:n,texture:{sampleType:"float",viewDimension:"2d-array"}}),f=S=>({binding:S,visibility:n,storageTexture:{format:"rgba16float",viewDimension:"2d-array"}}),l=S=>e.createBindGroupLayout({entries:S}),u=l([c(0,"uniform",at)]),d=l([c(0,"storage")]),p=l([c(0,"read-only-storage"),c(1,"storage")]),m=l([c(0,"read-only-storage"),c(1,"storage")]),h=l([c(0,"read-only-storage"),f(1),f(2)]),x=l([s(0),s(1),f(2),f(3)]),w=(S,E,R)=>e.createComputePipelineAsync({label:S,layout:e.createPipelineLayout({bindGroupLayouts:R}),compute:{module:e.createShaderModule({code:E,label:S}),entryPoint:"main"}}),[P,g,k,z,L]=await Promise.all([w("ocean-init",Mr(vn,r),[u,d]),w("ocean-evolve",Mr(yn,r),[u,p]),w("ocean-fft",a,[m]),w("ocean-post",Mr(xn,r),[h]),w("ocean-mip-moments",wn,[x])]),_=[],b=(S,E,R)=>{const G=e.createBuffer({label:S,size:E,usage:R});return _.push(G),G},T=()=>{for(const S of _)S.destroy();_.length=0};try{const S=GPUBufferUsage.STORAGE,E=b("ocean-h0",i*8,S),R=b("ocean-spectrum-a",i*16,S),G=b("ocean-transposed-spectrum-b",i*16,S),y=Math.log2(r)+1,M=C=>{const N=e.createTexture({label:C,size:[r,r,De],mipLevelCount:y,format:"rgba16float",usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING});return _.push(N),N},B=M("ocean-displacement"),X=M("ocean-normal-foam"),Y=B.createView({dimension:"2d-array"}),re=X.createView({dimension:"2d-array"}),j=e.createSampler({addressModeU:"repeat",addressModeV:"repeat",magFilter:"linear",minFilter:"linear",mipmapFilter:"linear",maxAnisotropy:8}),Q=(C,N)=>e.createBindGroup({layout:C,entries:N.map((se,te)=>({binding:te,resource:se}))}),ge=Q(o,[Y,re,j]),ie=Q(u,[{buffer:t,size:at}]),K=Q(d,[{buffer:E}]),ke=Q(p,[{buffer:E},{buffer:R}]),ve=[Q(m,[{buffer:R},{buffer:G}]),Q(m,[{buffer:G},{buffer:R}])],A=(C,N)=>C.createView({dimension:"2d-array",baseMipLevel:N,mipLevelCount:1}),I=Array.from({length:y},(C,N)=>[A(B,N),A(X,N)]),D=Q(h,[{buffer:R},...I[0]]),ee=I.slice(1).map((C,N)=>Q(x,[...I[N],...C])),ce=(10+De)*16,v=Na(r,8);let O=1/0,$=1/0,q=!1,Ge=!1,F=!1,U=!1,ue=null,xe=null,ne=null,ze=0,fe=null,ye;const je=async()=>{const C=l([s(0),s(1),c(2,"storage"),{binding:3,visibility:n,sampler:{type:"filtering"}}]),N=await w("ocean-probe",bn,[u,C,Qr(e),yi(e)]);if(q)return;const se=b("ocean-probe-out",ce,S|GPUBufferUsage.COPY_SRC),te=b("ocean-probe-readback",ce,GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST),we=Q(C,[Y,re,{buffer:se},j]);ye={pipeline:N,group:we,output:se,readback:te}},Me=(C,N,se,te,we,Ye=1,vr=N.label)=>{const pt=C.beginComputePass({label:vr});pt.setPipeline(N),se.forEach(($t,Ht)=>pt.setBindGroup(Ht,$t)),pt.dispatchWorkgroups(te,we,Ye),pt.end()};return{encode:(C,N,se)=>{if(q)return;Math.hypot(N-O,se-$)>.09&&(Me(C,P,[ie,K],v,v,De),O=N,$=se),Me(C,g,[ie,ke],v,v,De),Me(C,k,[ve[0]],r,De,1,"ocean-fft-rows"),Me(C,k,[ve[1]],r,De,1,"ocean-fft-columns"),Me(C,z,[D],v,v,De);const te=C.beginComputePass({label:"ocean-mip-moments"});te.setPipeline(L);for(let we=0;we<ee.length;we++){const Ye=Na(r>>we+1,8);te.setBindGroup(0,ee[we]),te.dispatchWorkgroups(Ye,Ye,De)}te.end(),Ge=!0},encodeProbes:(C,N,se)=>{const te=performance.now();F=!1,ye&&!fe&&te>=ze&&(F=!0,ze=te+46,Me(C,ye.pipeline,[ie,ye.group,N,se],5+De,1),C.copyBufferToBuffer(ye.output,0,ye.readback,0,ce))},afterSubmit:async()=>{if(q||!Ge)return ue;if(!U){U=!0;try{await je()}catch(N){if(!q)throw N}return ue}if(fe)return fe;if(!F||!ye)return ue;const C=ye.readback;return F=!1,fe=C.mapAsync(GPUMapMode.READ).then(()=>{if(q)return null;const N=new Float32Array(C.getMappedRange());try{return ue=[0,1,2,3].map(se=>Ba(N,se)),xe={...Ba(N,4),time:N[38]},ne=cr.map((se,te)=>({heightRms:N[40+4*te],slopeRms:N[41+4*te],validSamples:N[42+4*te]})),ue}finally{C.unmap()}}).catch(N=>{if(!q)throw N;return null}).finally(()=>{fe=null}),fe},getProbes:()=>ue,getCameraWaterLevel:()=>xe,getField:()=>ne,sampleLayout:o,sampleGroup:ge,displacement:Y,normalFoam:re,destroy:()=>{q||(q=!0,T())}}}catch(S){throw T(),S}}const Ir=24,Gr=12,Si=192,ar=[Ir*Gr,Si+Math.ceil(Se.length*6/Gr)*Ir],Ua=`
const POOL_TILE=f32(${Ir});
const POOL_COLUMNS=${Gr}u;
const POOL_FLOOR=f32(${Si});
const POOL_LIGHT_SIZE=vec2f(${ar.join(",")});
const POOL_GROUND=0xffffffffu;
const POOL_FACE_COUNT=${Se.length*6}u;
fn poolFaceNormal(face:u32)->vec3f {
  let side=select(-1.,1.,(face&1u)!=0u);
  return select(vec3f(0.,0.,side),select(vec3f(0.,side,0.),vec3f(side,0.,0.),face<2u),face<4u);
}
fn poolFaceIndex(normal:vec3f)->u32 {
  if(abs(normal.x)>.5){return u32(normal.x>0.);}
  if(abs(normal.y)>.5){return 2u+u32(normal.y>0.);}
  return 4u+u32(normal.z>0.);
}
fn poolFaceTile(face:u32)->vec2f {return vec2f(f32(face%POOL_COLUMNS)*POOL_TILE,POOL_FLOOR+f32(face/POOL_COLUMNS)*POOL_TILE);}
fn poolLightUv(p:vec3f,n:vec3f,instance:u32)->vec2f {
  if(instance==POOL_GROUND){
    let cell=clamp((p.xz-POOL_ORIGIN)/POOL_EXTENT*POOL_FLOOR,vec2f(.5),vec2f(POOL_FLOOR-.5));
    return cell/POOL_LIGHT_SIZE;
  }
  let box=poolBoxAt(instance,poolBoxScale(poolFrameWeight()));
  let pos=(p-box.lo)/max(vec3f(.000001),box.hi-box.lo);
  let face=poolFaceIndex(n);
  var uv=pos.xy;
  if(face<2u){uv=pos.zy;}else if(face<4u){uv=pos.xz;}
  return (poolFaceTile(instance*6u+face)+clamp(uv*POOL_TILE,vec2f(.5),vec2f(POOL_TILE-.5)))/POOL_LIGHT_SIZE;
}
`,Sn=`
@group(0) @binding(1) var poolVisibilityOut:texture_storage_2d<rgba8unorm,write>;
@group(0) @binding(2) var poolCausticsOut:texture_storage_2d<rgba16float,write>;
@group(0) @binding(3) var poolWaveIn:texture_2d<f32>;
@group(0) @binding(4) var poolLinear:sampler;
struct PoolLightReceiver { p:vec3f, n:vec3f, valid:bool }
fn poolLightReceiver(id:vec2u)->PoolLightReceiver {
  if(id.y<u32(POOL_FLOOR)){
    if(id.x>=u32(POOL_FLOOR)){return PoolLightReceiver(vec3f(0.),vec3f(0.),false);}
    let p=POOL_ORIGIN+(vec2f(id)+.5)/POOL_FLOOR*POOL_EXTENT;
    let h=bedField(p);
    return PoolLightReceiver(vec3f(p.x,h.x,p.y),bedNormal(h),true);
  }
  let row=u32(f32(id.y-u32(POOL_FLOOR))/POOL_TILE);
  let col=u32(f32(id.x)/POOL_TILE);
  let index=row*POOL_COLUMNS+col;
  if(index>=POOL_FACE_COUNT){return PoolLightReceiver(vec3f(0.),vec3f(0.),false);}
  let frac=(vec2f(id)+.5-poolFaceTile(index))/POOL_TILE;
  let face=index%6u;let high=f32((face&1u)!=0u);
  var uv=vec3f(frac,high);
  if(face<2u){uv=vec3f(high,frac.y,frac.x);}else if(face<4u){uv=vec3f(frac.x,high,frac.y);}
  let box=poolBoxAt(index/6u,poolBoxScale(poolFrameWeight()));
  return PoolLightReceiver(mix(box.lo,box.hi,uv),poolFaceNormal(face),true);
}
@compute @workgroup_size(8,8) fn bakePoolLight(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=vec2u(POOL_LIGHT_SIZE))){return;}
  let receiver=poolLightReceiver(id.xy);
  if(!receiver.valid){return;}
  let key=select(f.moon.xyz,f.sun.xyz,f.sun.y>0.);
  let vis=poolVisibilityAO(receiver.p,receiver.n,key);
  textureStore(poolVisibilityOut,id.xy,vec4f(vis,0.,1.));
}
@compute @workgroup_size(8,8) fn bakePoolCaustics(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=vec2u(POOL_LIGHT_SIZE))){return;}
  let receiver=poolLightReceiver(id.xy);let depth=f.misc.y-receiver.p.y;
  if(!receiver.valid || depth<=.015 || depth>8.){textureStore(poolCausticsOut,id.xy,vec4f(0.));return;}
  let ray=refract(-f.sun.xyz,vec3f(0.,1.,0.),1./POOL_WATER_IOR.g);
  let received=max(0.,-dot(ray,receiver.n));
  if(received<.032){textureStore(poolCausticsOut,id.xy,vec4f(0.));return;}
  let t=depth/max(.19,-ray.y);let q=receiver.p.xz-ray.xz*t;
  if(!poolInsideDomain(q)){textureStore(poolCausticsOut,id.xy,vec4f(0.));return;}
  let entry=vec3f(q.x,f.misc.y+.026,q.y);
  if(poolRefract(entry,f.sun.xyz,44.).kind>=0. || poolRefract(receiver.p+receiver.n*.025,-ray,t).kind>=0.){
    textureStore(poolCausticsOut,id.xy,vec4f(0.));return;
  }
  let rgb=poolCausticFocus(poolWaveIn,poolLinear,receiver.p,receiver.n,f.sun.xyz,.18);
  let light=clamp(rgb-.94,vec3f(0.),vec3f(4.))*received*smoothstep(.016,.14,depth)*exp(-depth*.57)*.63;
  textureStore(poolCausticsOut,id.xy,vec4f(light,1.));
}
`,et=[],Wa=(e,t)=>{const r=Se[e];return t===0?r.x:r.z};function Nr(e){const t={lo:[1/0,1/0,1/0],hi:[-1/0,-1/0,-1/0],escape:0,mask:0},r=et.length;et.push(t);for(const a of e){const{x:i,z:o,hx:n,hz:c,bottom:s,top:f}=Se[a],l=[i-n,Math.min(0,s),o-c],u=[i+n,Math.max(0,f),o+c];for(let d=0;d<3;d++)t.lo[d]=Math.min(t.lo[d],l[d]-1e-4),t.hi[d]=Math.max(t.hi[d],u[d]+1e-4)}if(e.length<=2)for(const a of e)t.mask|=1<<a;else{const a=t.hi[0]-t.lo[0]>t.hi[2]-t.lo[2]?0:2;e.sort((o,n)=>Wa(o,a)-Wa(n,a));const i=e.length>>>1;Nr(e.slice(0,i)),Nr(e.slice(i))}return t.escape=et.length,r}Nr(Se.map((e,t)=>t));const ki=2.4,Cr=[-24,-42],ut=13,aa=15,Rt=4,Ct=new Uint32Array(ut*aa);for(let e=0;e<aa;e++)for(let t=0;t<ut;t++){const r=Cr[0]+Rt*t,a=Cr[1]+Rt*e;for(const[i,o]of Se.entries()){const n=ki+1e-4;o.x+o.hx+n>=r&&o.x-o.hx-n<=r+Rt&&o.z+o.hz+n>=a&&o.z-o.hz-n<=a+Rt&&(Ct[e*ut+t]|=1<<i)}}const $a=e=>`vec3f(${e.map(t=>t.toFixed(8)).join(",")})`,kn=e=>`PoolBVHNode(${$a(e.lo)}, ${e.escape}u, ${$a(e.hi)}, ${e.mask>>>0}u)`,Bt=Se.length*8,ia=et.length*8,kt=new Uint32Array(Bt+ia+Ct.length+3&-4),Br=new Float32Array(kt.buffer);for(const[e,t]of Se.entries())Br.set([t.x,t.z,t.hx,t.hz,t.bottom,t.top,t.kind,0],e*8);for(const[e,t]of et.entries()){const r=Bt+e*8;Br.set(t.lo,r),kt[r+3]=t.escape,Br.set(t.hi,r+4),kt[r+7]=t.mask}kt.set(Ct,Bt+ia);const zn=`
const POOL_SDF_CAP = ${ki};
const POOL_SDF_TILES = array<u32,${Ct.length}>(${Array.from(Ct,e=>`${e}u`).join(",")});
struct PoolBVHNode { lo: vec3f, escape: u32, hi: vec3f, mask: u32 }
const POOL_BVH = array<PoolBVHNode,${et.length}>(${et.map(kn).join(",")});
struct PoolHit { normal: vec3f, travel: f32, kind: f32, instance:u32 }

fn poolSlab(p: vec3f, inv: vec3f, parallel: vec3<bool>, lo: vec3f, hi: vec3f) -> vec4f {
  let a = (lo - p) * inv;
  let b = (hi - p) * inv;
  if (any(parallel & ((p < lo) | (p > hi)))) { return vec4f(0., 0., 0., -1.); }
  let near = select(min(a, b), vec3f(-1e9), parallel);
  let far = select(max(a, b), vec3f(1e9), parallel);
  return vec4f(near, min(far.x, min(far.y, far.z)));
}
fn poolRefractScaled(p: vec3f, ray: vec3f, maxT: f32, scale: f32) -> PoolHit {
  var hit = PoolHit(vec3f(0., 1., 0.), maxT, -1., 0xffffffffu);
  if (scale <= 0. || maxT < .001) { return hit; }
  let parallel = abs(ray) < vec3f(1e-8);
  let inv = 1. / select(ray, vec3f(1.), parallel);
  var index = 0u;
  while (index < ${et.length}u) {
    let node = POOL_BVH[index];
    let slab = poolSlab(p, inv, parallel, node.lo, node.hi);
    let t0 = max(slab.x, max(slab.y, slab.z));
    if (slab.w < max(.001, t0) || t0 >= hit.travel) { index = node.escape; continue; }
    var bits = node.mask;
    while (bits != 0u) {
      let i = firstTrailingBit(bits);
      bits &= bits - 1u;
      let box = poolBoxAt(i, scale);
      let face = poolSlab(p, inv, parallel, box.lo, box.hi);
      let t = max(face.x, max(face.y, face.z));
      if (t > .001 && t < hit.travel && t <= face.w) {
        var normal = vec3f(0., 0., -sign(ray.z));
        if (face.y == t) { normal = vec3f(0., -sign(ray.y), 0.); }
        if (face.x == t) { normal = vec3f(-sign(ray.x), 0., 0.); }
        hit = PoolHit(normal, t, box.kind, i);
      }
    }
    index += 1u;
  }
  return hit;
}
fn poolRefract(p: vec3f, ray: vec3f, maxT: f32) -> PoolHit {
  return poolRefractScaled(p, ray, maxT, poolBoxScale(poolFrameWeight()));
}
fn poolSceneDistanceScaled(p: vec3f, scale: f32) -> f32 {
  let tile = vec2i(floor((p.xz - vec2f(${Cr})) / ${Rt}.));
  var distance = POOL_SDF_CAP;
  if (scale <= 0. || any(tile < vec2i(0)) || any(tile >= vec2i(${ut}, ${aa}))) { return distance; }
  var bits = POOL_SDF_TILES[u32(tile.y * ${ut} + tile.x)];
  while (bits != 0u) {
    let i = firstTrailingBit(bits);
    bits &= bits - 1u;
    let box = poolBoxAt(i, scale);
    let q = max(box.lo - p, p - box.hi);
    let bound = max(q.x, max(q.y, q.z));
    if (bound < distance) { distance = min(distance, length(max(q, vec3f(0.))) + min(0., bound)); }
  }
  return distance;
}
fn poolSceneDistance(p: vec3f) -> f32 { return poolSceneDistanceScaled(p, poolBoxScale(poolFrameWeight())); }
fn poolShadowScaled(p: vec3f, n: vec3f, l: vec3f, scale: f32) -> f32 {
  let origin = p + n * .026;
  let root = POOL_BVH[0];
  let parallel = abs(l) < vec3f(1e-8);
  let inv = 1. / select(l, vec3f(1.), parallel);
  let slab = poolSlab(origin, inv, parallel, root.lo - POOL_SDF_CAP, root.hi + POOL_SDF_CAP);
  var t = max(.07, max(slab.x, max(slab.y, slab.z)));
  let stop = min(55., slab.w);
  if (t >= stop) { return 1.; }
  // The exact BVH hit keeps thin silhouettes when the bounded soft march runs
  // out of steps. Tile culling caps the work per SDF query.
  if (poolRefractScaled(origin, l, stop, scale).kind >= 0.) { return 0.; }
  var visibility = 1.;
  for (var i = 0u; i < 7u; i++) {
    if (t >= stop) { break; }
    let d = poolSceneDistanceScaled(origin + l * t, scale);
    visibility = min(visibility, max(0., d) * 12. / t);
    t += clamp(d, .18, POOL_SDF_CAP);
  }
  return clamp(visibility, 0., 1.);
}
fn poolLightVisibility(p: vec3f, n: vec3f, l: vec3f) -> f32 {
  let scale = poolBoxScale(poolFrameWeight());
  if (scale <= 0.) { return 1.; }
  return mix(1., poolShadowScaled(p, n, l, scale), scale);
}
fn poolVisibilityAO(p: vec3f, n: vec3f, l: vec3f) -> vec2f {
  let scale = poolBoxScale(poolFrameWeight());
  if (scale <= 0.) { return vec2f(1.); }
  // Eight cosine-weighted directions, staggered across two hemisphere rings.
  // Roughly half-metre to metre reach. Box SDF is tile culled at each endpoint.
  let directions = array<vec3f, 8>(
    vec3f(.506,0.,.8625), vec3f(0.,.506,.8625), vec3f(-.506,0.,.8625), vec3f(0.,-.506,.8625),
    vec3f(.578,.578,.575), vec3f(-.578,.578,.575), vec3f(-.578,-.578,.575), vec3f(.578,-.578,.575));
  let axis = select(vec3f(0.,1.,0.), vec3f(1.,0.,0.), abs(n.y) > .85);
  let tangent = normalize(cross(axis, n));
  let bitangent = cross(n, tangent);
  let origin = p + n * .07;
  var occlusion = 0.;
  for (var i = 0u; i < 8u; i++) {
    let d = directions[i];
    let distance = select(.52, 1.08, i >= 4u);
    let omega = tangent * d.x + bitangent * d.y + n * d.z;
    let horizon = poolSceneDistanceScaled(origin + omega * distance, scale);
    occlusion += clamp(1. - horizon / (distance * d.z), 0., 1.) * d.z;
  }
  return vec2f(mix(1., poolShadowScaled(p, n, l, scale), scale), 1. - occlusion * (.68 / 5.75) * scale);
}
`,zi=`
@group(0) @binding(5) var<storage,read> poolTraceData:array<vec4u>;
fn poolPackedTile(i:u32)->u32 {return poolTraceData[${(Bt+ia)/4}u+i/4u][i%4u];}
fn poolPackedNode(i:u32)->PoolBVHNode {
  let offset=${Bt/4}u+2u*i;
  let low=poolTraceData[offset];let high=poolTraceData[offset+1u];
  return PoolBVHNode(bitcast<vec3f>(low.xyz),low.w,bitcast<vec3f>(high.xyz),high.w);
}
`+vi.replace(/^const POOL_(BASE_BOXES|BOX_HEIGHTS) = .*$/gm,"").replace("POOL_BASE_BOXES[index]","bitcast<vec4f>(poolTraceData[2u*index])").replace("POOL_BOX_HEIGHTS[index]","bitcast<vec4f>(poolTraceData[2u*index+1u])")+zn.replace(/^const POOL_(BVH|SDF_TILES) = .*$/gm,"").replace("POOL_BVH[index]","poolPackedNode(index)").replace("POOL_BVH[0]","poolPackedNode(0u)").replace("POOL_SDF_TILES[u32(tile.y * ${TILE_COLS} + tile.x)]".replace("${TILE_COLS}",String(ut)),`poolPackedTile(u32(tile.y * ${ut} + tile.x))`),Mn=`
const POOL_WATER_IOR = vec3f(1.331, 1.334, 1.338);
struct PoolEntry { origin: vec3f, normal: vec3f }
fn poolCausticEntry(state: texture_2d<f32>, stateSampler: sampler, xz: vec2f) -> PoolEntry {
  let wave = poolWaveSample(state, stateSampler, xz);
  return PoolEntry(vec3f(xz.x, f.misc.y + wave.x, xz.y), normalize(vec3f(-wave.y, 1., -wave.z)));
}
fn poolProjectEntry(entry: PoolEntry, receiver: vec3f, normal: vec3f, incident: vec3f, eta: f32) -> vec4f {
  let ray = refract(incident, entry.normal, eta);
  let facing = -dot(ray, normal);
  let travel = dot(entry.origin - receiver, normal) / max(.001, facing);
  return vec4f(entry.origin + ray * clamp(travel, 0., 24.), f32(facing > .025 && travel > 0. && travel < 24.));
}
fn poolCausticFocus(state: texture_2d<f32>, stateSampler: sampler, receiver: vec3f, normal: vec3f, toLight: vec3f, footprint: f32) -> vec3f {
  let depth = f.misc.y - receiver.y;
  let detail = (1. - smoothstep(.32, 1.05, footprint)) * smoothstep(.025, .17, depth);
  if (toLight.y <= .025 || detail < .005 || depth > 8.) { return vec3f(1.); }
  let flatNormal = vec3f(0., 1., 0.);
  let flat = refract(-toLight, flatNormal, 1. / POOL_WATER_IOR.g);
  if (-dot(flat, normal) < .034) { return vec3f(1.); }
  let center = receiver.xz - flat.xz * depth / max(.001, -flat.y);
  if (!poolInsideDomain(center)) { return vec3f(1.); }
  let dx = max(POOL_SPACING.x, footprint * .6);
  let dz = max(POOL_SPACING.y, footprint * .6);
  let left = poolCausticEntry(state, stateSampler, center - vec2f(dx, 0.));
  let right = poolCausticEntry(state, stateSampler, center + vec2f(dx, 0.));
  let up = poolCausticEntry(state, stateSampler, center - vec2f(0., dz));
  let down = poolCausticEntry(state, stateSampler, center + vec2f(0., dz));
  var rgb = vec3f(1.);
  for (var c = 0u; c < 3u; c++) {
    let eta = 1. / POOL_WATER_IOR[c];
    let reference = refract(-toLight, flatNormal, eta);
    let incidence = -dot(reference, normal);
    if (incidence < .028) { continue; }
    let a = poolProjectEntry(left, receiver, normal, -toLight, eta);
    let b = poolProjectEntry(right, receiver, normal, -toLight, eta);
    let u = poolProjectEntry(up, receiver, normal, -toLight, eta);
    let d = poolProjectEntry(down, receiver, normal, -toLight, eta);
    if (min(min(a.w, b.w), min(u.w, d.w)) == 0.) { continue; }
    let area = length(cross((b.xyz - a.xyz) / (2. * dx), (d.xyz - u.xyz) / (2. * dz)));
    let jacobian = area * incidence / -reference.y;
    rgb[c] = mix(1., 1. / clamp(jacobian, .20, 4.), detail);
  }
  return rgb;
}
`,Pn=`
const reefBoxTri=array<u32,36>(
  0u,4u,5u,0u,5u,1u, 1u,5u,6u,1u,6u,2u,
  2u,6u,7u,2u,7u,3u, 3u,7u,4u,3u,4u,0u,
  4u,7u,6u,4u,6u,5u, 0u,1u,2u,0u,2u,3u);
const reefBoxCorners=array<vec3f,8>(
  vec3f(0.,0.,0.),vec3f(1.,0.,0.),vec3f(1.,0.,1.),vec3f(0.,0.,1.),
  vec3f(0.,1.,0.),vec3f(1.,1.,0.),vec3f(1.,1.,1.),vec3f(0.,1.,1.));
struct ReefBoxOut {
  @builtin(position) clip:vec4f,
  @location(0) @interpolate(flat) center:vec3f,
  @location(1) @interpolate(flat) size:vec3f,
  @location(2) @interpolate(flat) yawSeed:vec4f,
  @location(3) @interpolate(flat) instance:u32,
}
struct ReefPixel { @location(0) color:vec4f, @builtin(frag_depth) depth:f32 }
@vertex fn reefVertex(@builtin(vertex_index) v:u32,@builtin(instance_index) i:u32)->ReefBoxOut {
  let s=reefMorph(reefWeight());
  if(s<REEF_ACTIVE){return ReefBoxOut(vec4f(2.,2.,2.,1.),vec3f(0.),vec3f(1.),vec4f(0.),i);}
  let r=reefPose(i,s);
  let corner=mix(REEF_LOCAL_MIN,REEF_LOCAL_MAX,reefBoxCorners[reefBoxTri[v]]);
  return ReefBoxOut(worldClip(reefToWorld(corner,r)),r.center,r.size,vec4f(r.yaw,r.seed,r.minSize),i);
}
@fragment fn reefFragment(input:ReefBoxOut)->ReefPixel {
  // Rasterize exit faces only. An exit beyond the near plane still covers an
  // inside-proxy / near-plane-clipped ray; the slab test supplies its true entry.
  let uv=input.clip.xy/f.view.xy;let ray=worldRay(uv);
  let forward=dot(ray,f.forward.xyz);
  if(forward<=0.){discard;}
  let near=.08/forward;
  let r=ReefPose(input.center,input.size,input.yawSeed.xy,input.yawSeed.z,input.yawSeed.w);
  // Ray cone footprint from exit-face depth (conservative for coarse detail).
  let pixel=2.*f.up.w*.08/(max(1e-8,input.clip.z)*max(1.,f.view.y));
  let hit=reefMarch(f.eye.xyz,ray,r,input.instance,near,1e5,clamp(pixel*.12,.002,.013),REEF_STEPS);
  if(hit.t<0.){discard;}
  let p=f.eye.xyz+ray*hit.t;
  let clip=worldClip(p);
  let depth=clip.z/clip.w; // infinite reversed-Z; world-FORWARD depth (not |p-eye|)
  if(depth<=0. || depth>1.00001){discard;}
  let fp=2.*f.up.w*clip.w/max(1.,f.view.y);
  let n=reefNormal(p,r,clamp(fp*.2,.0035,.021));
  let shadingFootprint=fp/max(.23,abs(dot(n,ray)));
  let rad=reefShade(p,n,-ray,hit.t,shadingFootprint,hit.ground);
  return ReefPixel(vec4f(displayRGB(rad),1.),clamp(depth,0.,1.));
}
`,Ha=`
fn reefBasaltFracture(p:vec3f,foot:f32)->vec3f {
  let warp=noiseField(p.xz*.87+vec2f(.28,-.43)*p.y).x;
  let tilt=dot(p,vec3f(.45,4.7,-.31))+2.7*warp;
  let a=noiseField(vec2f(tilt,dot(p.xz,vec2f(.93,-.21)))).x;
  let b=noiseField(vec2f(2.17*tilt+p.z*.6,p.x*.9+13.6)).x;
  let c=noiseField(vec2f(4.4*tilt-p.x*.9,p.z*4.4-9.44)).x;
  let low=1.-smoothstep(.085,.35,foot);let fine=1.-smoothstep(.017,.091,foot);
  let coarse=.5+.61*noiseField(p.xz*.69+vec2f(.49,-.57)*p.y).x+.25*a;
  let joints=low*(1.-smoothstep(.026,.22,abs(a)))*(.40+.42*b);
  let fineStain=fine*.5*(1.-smoothstep(.047,.3,abs(c)));
  return vec3f(clamp(coarse+.14*low*b,0.,1.),joints+fineStain*.34,fine*.061*c);
}
fn reefBasaltTint(p:vec3f,n:vec3f,foot:f32)->vec3f {
  let f0=reefBasaltFracture(p,foot);
  let weathered=clamp(.19+.62*f0.x+.17*max(0.,n.y)-.35*f0.y,0.,1.);
  // Linear sRGB: muted charcoal, subdued warm oxidation on the upland crowns.
  return mix(vec3f(.074,.080,.086),vec3f(.224,.194,.154),weathered)*(1.-.24*f0.y);
}
`,Ln=`
fn reefFresnel(c:f32,f0:f32)->f32 {
  let k=1.-clamp(c,0.,1.);let k2=k*k;return f0+(1.-f0)*k2*k2*k;
}
fn reefGlint(n:vec3f,v:vec3f,l:vec3f,r:f32)->f32 {
  let h0=v+l;let h=h0*inverseSqrt(max(1e-8,dot(h0,h0)));
  let nv=max(.0004,dot(n,v));let nl=max(0.,dot(n,l));let nh=max(0.,dot(n,h));
  let a=r*r;let a2=a*a;let d=nh*nh*(a2-1.)+1.;
  let visibility=.5/max(.00017,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
  return min(12.,(a2/max(1e-8,3.14159265*d*d))*visibility*nl*reefFresnel(dot(h,v),.032));
}
fn reefShade(p:vec3f,geometryNormal:vec3f,v:vec3f,distance:f32,foot:f32,fromShelf:f32)->vec3f {
  let fractures=reefBasaltFracture(p,foot);
  let layer=vec3f(.094,.993,-.067);
  let tangent=layer-geometryNormal*dot(geometryNormal,layer);
  let detail=1.-smoothstep(.028,.12,foot);
  var cracks=vec3f(0.);
  if(detail>.002){
    let q=p*vec3f(13.7,21.1,13.7)+vec3f(p.y*1.8,p.x*.46-p.z*.31,-p.y*2.7);
    let a=vec3f(1.,-1.,-1.);let b=vec3f(-1.,-1.,1.);let c=vec3f(-1.,1.,-1.);let d=vec3f(1.,1.,1.);
    cracks=a*reefValue3(q+a*.24)+b*reefValue3(q+b*.24)+c*reefValue3(q+c*.24)+d*reefValue3(q+d*.24);
  }
  let bump=tangent*fractures.z+detail*.101*(cracks-geometryNormal*dot(cracks,geometryNormal));
  let n=normalize(geometryNormal+bump);
  let d=f.misc.y-p.y;
  var wash=.80*smoothstep(-.73,-.08,d+.11*(fractures.x-.5));
  if(d>-.89&&d<.26){
    let crest=shoreSwash(p.xz,bedField(p.xz),f.eye.w).x;
    wash=max(wash,.88*smoothstep(-.31,.11,d+crest));
  }
  let wet=max(max(f.weather.z*.74,smoothstep(-.30,.075,d)),wash);
  let rough=mix(.76+.10*fractures.y,.205+.055*fractures.y,wet);
  let sun=skySunIrradiance(p)*skyCloudShadow(p);let moon=skyMoonIrradiance(p);
  let flash=skyLightningIrradiance(p);
  let flashD=f.light.xyz-p;
  let flashRay=flashD*inverseSqrt(max(.001,dot(flashD,flashD)));
  let diffus=skyDiffuse(n)+(sun*max(0.,dot(n,f.sun.xyz))+moon*max(0.,dot(n,f.moon.xyz))
    +flash*max(0.,dot(n,flashRay)))*.31830989;
  let fs=wet*reefFresnel(dot(n,v),.033);
  let spec=skySpecular(reflect(-v,n),rough)*fs+(.28+.56*wet)*(
    sun*reefGlint(n,v,f.sun.xyz,rough)+moon*reefGlint(n,v,f.moon.xyz,rough)+flash*reefGlint(n,v,flashRay,rough));
  // Avoid a visibly dark contact stripe where the bed and rock surfaces join.
  let grounding=mix(.98,.89,smoothstep(.03,.23,fromShelf)*(1.-smoothstep(.23,1.10,fromShelf)));
  var result=reefBasaltTint(p,n,foot)*diffus*mix(1.,.51,wet)*(1.-fs)*grounding+spec;
  if(waterEyeDepth()>0.){
    let eyeDepth=waterEyeDepth();let lengthInWater=distance*eyeDepth/max(.0001,eyeDepth+max(0.,-d));
    let beam=waterBeer(waterExtinction,max(0.,d)/.76);
    let tr=waterBeer(waterExtinction,lengthInWater);
    let ambient=skyRadiance(vec3f(0.,1.,0.))+vec3f(.00012,.00032,.00075);
    let scatter=(waterScattering/waterExtinction)*ambient*exp(-eyeDepth*.045)*.55
      +waterScattering*(sun*.075+flash*.14)*exp(-eyeDepth*.22);
    result=result*beam*tr+scatter*(1.-tr);
  }else if(distance>82.){
    let air=normalize(vec3f(-v.x,max(-v.y,.0007),-v.z));
    let haze=1.-exp(-distance*mix(.000072,.00029,f.moon.w*f.weather.x));
    result=mix(result,skySpecular(air,.24),haze);
  }
  return result;
}
`,_n=`${gi}
@group(2) @binding(0) var previousFoam:texture_2d<f32>;
@group(2) @binding(1) var<uniform> foamInfo:FoamInfo;
@group(2) @binding(2) var foamSampler:sampler;
@group(2) @binding(3) var<storage,read_write> nextPixels:array<u32>;
// The core WebGPU storage formats exclude r16float. Each lane packs two
// adjacent half floats, then a single aligned GPU copy updates the next field.
fn integrate(cell:vec2u)->f32 {
  let p=foamInfo.origins.xy+(vec2f(cell)+.5)*foamSpacing;
  let oceanWeight=1.-clamp(f.beds.z+f.beds.w,0.,1.);
  if(oceanWeight<.01){return 0.;}
  let terrain=bedField(p);
  let shoal=shoalPoint(p,terrain);
  let depth=shoal.depth;
  if(depth<-.73){return 0.;}
  let swash=swashPacket(p,swashPoint(p,terrain,shoal),f.eye.w);
  let shallow=1.-smoothstep(.30,2.7,depth);
  let wind=f.wind.xy;
  let vorticity=noiseField(p*.056-f.wind.zw*.002).yz;
  let liquid=.037*wind+vec2f(vorticity.y,-vorticity.x)*.27
    +shoal.direction*shallow*(1.9*swash.w-.43);
  let dt=min(f.forward.w,.065);
  let uv=(p-liquid*dt-foamInfo.origins.zw)/foamSpan;
  var old=0.;
  if(foamInfo.flags.y<.5 && all(uv>vec2f(.001)) && all(uv<vec2f(.999))){
    let at=vec2i(clamp(uv*f32(${Le}),vec2f(1.),vec2f(${Le-2}.)));
    let centre=textureSampleLevel(previousFoam,foamSampler,uv,0.).x;
    let neighbors=textureLoad(previousFoam,at+vec2i(1,0),0).x+textureLoad(previousFoam,at-vec2i(1,0),0).x
      +textureLoad(previousFoam,at+vec2i(0,1),0).x+textureLoad(previousFoam,at-vec2i(0,1),0).x;
    old=mix(centre,.25*neighbors,clamp(dt*.85,0.,.14));
  }
  let tau=mix(1.05,5.8,smoothstep(.09,.75,old));
  let decay=old*exp(-dt/tau);
  var fold=0.;
  if(f.weather.w>.31 && depth>.06){
    for(var layer=0;layer<4;layer++){
      let lod=log2(max(1.,.68*f32(textureDimensions(normMap).x)/seaPatch[layer]));
      let sample=textureSampleLevel(normMap,seaSampler,oceanUv(shoal.position,layer),layer,lod);
      fold=max(fold,sample.w);
    }
    fold*=smoothstep(.05,.68,depth)*mix(.34,1.,f.weather.w);
  }
  let windBreak=smoothstep(.56,.90,f.weather.w);
  let crest=swash.w;
  let washZone=smoothstep(-.11,.045,depth+swash.x)*(1.-smoothstep(.16,1.18,depth));
  let cliff=rockWash(vec3f(p.x,f.misc.y+swash.x,p.y),swash.x)*(.13+.87*max(crest,fold));
  let front=crest*washZone*(.48+.37*windBreak);
  let broken=smoothstep(.045,.65,length(swash.yz))*shallow*crest*.42;
  let source=max(max(fold,cliff),front+broken)*oceanWeight;
  let density=1.-(1.-decay)*exp(-source*dt*11.4);
  return clamp(density,0.,1.);
}
var<workgroup> densityTile:array<f32,64>;
@compute @workgroup_size(8,8)
fn advectFoam(@builtin(global_invocation_id) id:vec3u,@builtin(local_invocation_index) lane:u32){
  densityTile[lane]=integrate(id.xy);
  workgroupBarrier();
  if(lane%2u==0u){
    nextPixels[id.y*${Le/2}u+id.x/2u]=pack2x16float(vec2f(densityTile[lane],densityTile[lane+1u]));
  }
}
`;function En(e,t){const r=e.createBuffer({label:"Foam origin and history",size:32,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}),a=e.createBuffer({label:"Half-float foam output",size:Le*Le*2,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC}),i=[0,1].map(g=>e.createTexture({label:`Foam advection ${g}`,size:[Le,Le],format:"r16float",usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING})),o=e.createSampler({minFilter:"linear",magFilter:"linear"}),n=i.map(g=>[{binding:0,resource:g.createView()},{binding:1,resource:{buffer:r}},{binding:2,resource:o}]),c=n.map(g=>e.createBindGroup({layout:Qr(e),entries:g}));let s,f,l=0,u=!1,d=!1,p=0,m=0;const h=[48,49,50,51,52],x=new Float32Array(5),w=new Float32Array(8);async function P(){if(u)return;const g=GPUShaderStage.COMPUTE,k=e.createBindGroupLayout({entries:[{binding:0,visibility:g,buffer:{type:"uniform",minBindingSize:at}}]}),z=e.createBindGroupLayout({entries:[{binding:0,visibility:g,texture:{sampleType:"float"}},{binding:1,visibility:g,buffer:{type:"uniform",minBindingSize:32}},{binding:2,visibility:g,sampler:{type:"filtering"}},{binding:3,visibility:g,buffer:{type:"storage"}}]}),L=me+Je+At+zt+`
      @group(1) @binding(0) var dispMap:texture_2d_array<f32>;
      @group(1) @binding(1) var normMap:texture_2d_array<f32>;
      @group(1) @binding(2) var seaSampler:sampler;
    `+ta+ea+_n,_=await e.createComputePipelineAsync({label:"Foam advection and decay",layout:e.createPipelineLayout({bindGroupLayouts:[k,ra(e),z]}),compute:{module:e.createShaderModule({code:L,label:"Foam transport"}),entryPoint:"advectFoam"}});if(u)return;const b=e.createBindGroup({layout:k,entries:[{binding:0,resource:{buffer:t,size:at}}]}),T=n.map(S=>e.createBindGroup({layout:z,entries:[...S,{binding:3,resource:{buffer:a}}]}));s={pipe:_,frame:b,history:T}}return{prepare(){return f??=P()},get viewIndex(){return l},get sampleGroup(){return c[l]},get ready(){return!!s},encode(g,k,z){if(!s||u)return;if(k[50]+k[51]>.99){d&&(w[4]=0,e.queue.writeBuffer(r,0,w)),d=!1;return}const L=Jr*8,_=Math.floor(k[0]/L)*L-Ot/2,b=Math.floor(k[2]/L)*L-Ot/2;let T=0;h.forEach((R,G)=>{T+=Math.abs(k[R]-x[G]),x[G]=k[R]});const S=!d||T>.72||Math.abs(_-p)>Ot*.75||Math.abs(b-m)>Ot*.75;w.set([_,b,p,m,1,Number(S)]),e.queue.writeBuffer(r,0,w);const E=g.beginComputePass({label:"foam-advect"});E.setPipeline(s.pipe),E.setBindGroup(0,s.frame),E.setBindGroup(1,z),E.setBindGroup(2,s.history[l]),E.dispatchWorkgroups(Le/8,Le/8),E.end(),l^=1,g.copyBufferToTexture({buffer:a,bytesPerRow:Le*2},{texture:i[l]},[Le,Le]),p=_,m=b,d=!0},destroy(){u=!0,r.destroy(),a.destroy(),i.forEach(g=>g.destroy())}}}const Tn=`
@group(1) @binding(0) var dispMap: texture_2d_array<f32>;
@group(1) @binding(1) var normMap: texture_2d_array<f32>;
@group(1) @binding(2) var seaSampler: sampler;
`;function On(e,t){const r=[],a=[],i=new Map,o=e/2,n=e/4;function c(s,f){const l=`${s},${f}`,u=i.get(l);if(u!==void 0)return u;const d=r.length/2;return r.push(s,f),i.set(l,d),d}for(let s=0;s<t;s+=1){const f=2**s;for(let l=-o;l<o;l+=1)for(let u=-o;u<o;u+=1){if(s>0&&u>=-n&&u<n&&l>=-n&&l<n)continue;const p=c(u*f,l*f),m=c((u+1)*f,l*f),h=c((u+1)*f,(l+1)*f),x=c(u*f,(l+1)*f);if(s>0&&l===n&&u>=-n&&u<n){const w=c((u+.5)*f,l*f);a.push(p,w,x,w,h,x,w,m,h)}else if(s>0&&u===-n-1&&l>=-n&&l<n){const w=c((u+1)*f,(l+.5)*f);a.push(p,m,w,p,w,x,w,h,x)}else if(s>0&&l===-n-1&&u>=-n&&u<n){const w=c((u+.5)*f,(l+1)*f);a.push(p,m,w,m,h,w,p,w,x)}else if(s>0&&u===n&&l>=-n&&l<n){const w=c(u*f,(l+.5)*f);a.push(p,m,w,m,h,w,w,h,x)}else a.push(p,m,h,p,h,x)}}return{vertices:new Float32Array(r),indices:new Uint16Array(a)}}const Tt=[[-.5,0,-.5],[.5,0,-.5],[.5,0,.5],[-.5,0,.5],[-.5,1,-.5],[.5,1,-.5],[.5,1,.5],[-.5,1,.5]],Rn=[[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0],[4,7,6,5],[0,1,2,3]];function An(){const e=[];for(const[t,r,a,i]of Rn){const o=Tt[r].map((s,f)=>s-Tt[t][f]),n=Tt[a].map((s,f)=>s-Tt[t][f]),c=[o[1]*n[2]-o[2]*n[1],o[2]*n[0]-o[0]*n[2],o[0]*n[1]-o[1]*n[0]];for(const s of[t,r,a,t,a,i])e.push(...Tt[s],...c)}return new Float32Array(e)}function Fn(){const e=[0,1].map(n=>{const c=new Set([Gt[n],Ar[n]]);for(const[l,u,,,d,,p]of rt){const m=n===0?l:u,h=n===0?d:p;for(const x of[m-.5*h,m+.5*h])x>Gt[n]&&x<Ar[n]&&c.add(+x.toFixed(6))}const s=[...c].sort((l,u)=>l-u),f=[];for(let l=1;l<s.length;l++){const u=s[l-1],d=s[l]-u,p=Math.ceil(d/.15);for(let m=0;m<p;m++)f.push(u+d*m/p)}return f.push(s[s.length-1]),f}),[t,r]=e,a=t.length,i=new Float32Array(2*a*r.length),o=new Uint32Array(6*(a-1)*(r.length-1));for(let n=0;n<r.length;n++)for(let c=0;c<a;c++)i.set([t[c],r[n]],2*(n*a+c));for(let n=0;n<r.length-1;n++)for(let c=0;c<a-1;c++){const s=n*a+c;o.set([s,s+1,s+a+1,s,s+a+1,s+a],6*(n*(a-1)+c))}return{vertices:i,indices:o,axes:e}}const Va=zi+`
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
}`;function st(e,t,r,a){const i=e.createBuffer({label:t,usage:a,size:r.byteLength+3&-4,mappedAtCreation:!0});return new Uint8Array(i.getMappedRange()).set(new Uint8Array(r.buffer,r.byteOffset,r.byteLength)),i.unmap(),i}const Pr=256;async function Dn(e,t,r,a,i,o){const n=e.createBindGroupLayout({label:"Surface frame",entries:[{binding:0,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,buffer:{type:"uniform",minBindingSize:at}},{binding:1,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:"float"}},{binding:2,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,texture:{sampleType:"float"}},{binding:3,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:"float"}},{binding:4,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:"float"}},{binding:5,visibility:GPUShaderStage.FRAGMENT,buffer:{type:"read-only-storage",minBindingSize:kt.byteLength}}]}),c=e.createPipelineLayout({label:"Surface layout",bindGroupLayouts:[n,ra(e),pi(e),Qr(e)]}),s=zt+Tn+ta+ea+Rr+xi(3)+Ha,f=e.createShaderModule({label:"Coast, salt flats and sea optics",code:me+Je+hi+s+dn}),l=[{arrayStride:8,attributes:[{shaderLocation:0,offset:0,format:"float32x2"}]}],u=[{arrayStride:24,attributes:[{shaderLocation:0,offset:0,format:"float32x3"},{shaderLocation:1,offset:12,format:"float32x3"}]},{arrayStride:32,stepMode:"instance",attributes:[{shaderLocation:2,offset:0,format:"float32x4"},{shaderLocation:3,offset:16,format:"float32x4"}]}],d={color:{srcFactor:"src-alpha",dstFactor:"one-minus-src-alpha"},alpha:{srcFactor:"one",dstFactor:"one-minus-src-alpha"}},p=(F,U,ue,xe,ne,ze,fe="none")=>e.createRenderPipelineAsync({label:U,layout:c,vertex:{module:F,entryPoint:ue,buffers:ne},fragment:{module:F,entryPoint:xe,targets:[{format:a,blend:ze}]},primitive:{topology:"triangle-list",cullMode:fe},depthStencil:{format:"depth32float",depthWriteEnabled:!ze,depthCompare:"greater-equal"}}),[m,h,x,w,P]=await Promise.all([p(f,"Open coast clipmap terrain","bedVertex","coastBedFragment",l),p(f,"Unoccluded solid materials","modelVertex","coastModelFragment",u),p(f,"Open coast wave optics","waterVertex","coastWaterFragment",l,d),i,o]),g=e.createTexture({label:"Reef ground shadow and AO",size:[Pr,Pr],format:"rgba8unorm",usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING}),k=g.createView(),z=(F,U)=>e.createTexture({label:F,size:ar,format:U,usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING}),L=z("Pool face and floor SDF lighting","rgba8unorm"),_=z("Refracted RGB receiver caustics","rgba16float"),b=L.createView(),T=_.createView(),S=cn(e,t),E={binding:0,resource:{buffer:t,size:at}},R=st(e,"Pool box BVH and SDF bins",kt,GPUBufferUsage.STORAGE),G={binding:5,resource:{buffer:R}},y=S.views.map(F=>e.createBindGroup({label:"Surface frame and pool wave state",layout:n,entries:[E,{binding:1,resource:k},{binding:2,resource:F},{binding:3,resource:b},{binding:4,resource:T},G]})),M=e.createSampler({minFilter:"linear",magFilter:"linear"}),B=S.views.map(F=>e.createBindGroup({layout:yi(e),entries:[{binding:0,resource:F},{binding:1,resource:M}]})),X=On(40,14),Y=An(),re=st(e,"Stitched clipmap vertices",X.vertices,GPUBufferUsage.VERTEX),j=st(e,"Stitched clipmap triangles",X.indices,GPUBufferUsage.INDEX),Q=st(e,"White architecture box",Y,GPUBufferUsage.VERTEX),ge=st(e,"White architecture placements",new Float32Array(rt.flat()),GPUBufferUsage.VERTEX),ie=En(e,t);let K=P,ke=!1,ve=!1,A=!1,I=!1,D=1/0,ee=1/0,ce=1/0,v=-1,O=-1,$,q;async function Ge(){if(ke)return;const F=e.createShaderModule({label:"Architectural water and reef optics",code:me+Je+At+Va+s+Dr+Ua+un}),U=e.createShaderModule({label:"Instanced basalt tracing",code:me+Je+At+Rr+Ha+Ln+Pn}),ue=e.createShaderModule({label:"Reef ground SDF visibility",code:me+Je+At+Va+`
       @group(0) @binding(1) var outMap:texture_storage_2d<rgba8unorm,write>;
       fn reliefUV(id:vec2u)->vec2f {return (vec2f(id)+.5)/vec2f(textureDimensions(outMap));}
       @compute @workgroup_size(8,8) fn bakeReef(@builtin(global_invocation_id) id:vec3u){
         let xz=(reliefUV(id.xy)-.5)*180.;
         let field=bedField(xz);let p=vec3f(xz.x,field.x,xz.y);let normal=bedNormal(field);
         let vis=reefArchitecturalLight(p,normal,select(f.moon.xyz,f.sun.xyz,f.sun.y>0.));
         textureStore(outMap,id.xy,vec4f(vis,0.,1.));
       }
       `}),xe=e.createShaderModule({label:"Pool light and caustic receiver atlas",code:me+Je+zi+Dr+Mn+Ua+Sn}),ne=(we,Ye)=>e.createComputePipelineAsync({layout:"auto",compute:{entryPoint:Ye,module:we}}),[ze,fe,ye,je,Me,it,Xe]=await Promise.all([p(F,"Occluded pool and reef bed","bedVertex","bedFragment",l),p(F,"White architecture","modelVertex","modelFragment",u),p(F,"Boundary-aligned water optics","detailedWaterVertex","waterFragment",l,d),p(U,"Instanced basalt SDF","reefVertex","reefFragment",[],void 0,"front"),ne(ue,"bakeReef"),ne(xe,"bakePoolLight"),ne(xe,"bakePoolCaustics")]);if(ke)return;const ot=e.createBindGroup({layout:Me.getBindGroupLayout(0),entries:[E,{binding:1,resource:k}]}),dt=e.createBindGroup({layout:it.getBindGroupLayout(0),entries:[E,{binding:1,resource:b},G]}),C=S.views.map(we=>e.createBindGroup({layout:Xe.getBindGroupLayout(0),entries:[E,{binding:2,resource:T},{binding:3,resource:we},{binding:4,resource:M},G]})),N=Fn(),se=st(e,"Pool water exact strip vertices",N.vertices,GPUBufferUsage.VERTEX),te=st(e,"Pool water 15 cm triangles",N.indices,GPUBufferUsage.INDEX);q={bed:ze,model:fe,water:ye,reef:je,reefLight:Me,poolLight:it,poolCaustics:Xe,reefLightGroup:ot,poolLightGroup:dt,causticGroups:C,poolVertices:se,poolIndices:te,poolIndexCount:N.indices.length}}return{prepareDetail(){return $??=Promise.all([Ge(),ie.prepare(),S.prepare()]).then(()=>{})},setOcean(F){K=F},encode(F,U){const ue=U[52],xe=U[50];if(A=xe>.05,I=ue>.05,ve=!!q&&A,S.encode(F,U),ie.encode(F,U,K.sampleGroup),K.encodeProbes(F,ie.sampleGroup,B[S.viewIndex]),!q)return;const ne=U[33]>0?32:36,ze=Math.hypot(U[ne]-D,U[ne+1]-ee,U[ne+2]-ce),fe=(Me,it,Xe,ot,dt=ot)=>{const C=F.beginComputePass({label:Xe});C.setPipeline(Me),C.setBindGroup(0,it),C.dispatchWorkgroups(Math.ceil(ot/8),Math.ceil(dt/8)),C.end()},ye=I&&(Math.abs(ue-v)>.065||ze>.009),je=A&&(Math.abs(U[50]-O)>.047||ze>.009);ye&&(v=ue,fe(q.reefLight,q.reefLightGroup,"Update reef relief",Pr)),je&&(O=xe,fe(q.poolLight,q.poolLightGroup,"Update pool static receiver light",...ar)),A&&U[33]>.024&&fe(q.poolCaustics,q.causticGroups[S.viewIndex],"Update dispersive pool caustics",...ar),(ye||je)&&(D=U[ne],ee=U[ne+1],ce=U[ne+2]),I||(v=-1),A||(O=-1)},draw(F){const U=ve?q:void 0;F.setBindGroup(0,y[S.viewIndex]),F.setBindGroup(1,K.sampleGroup),F.setBindGroup(2,w.sampleGroup),F.setBindGroup(3,ie.sampleGroup),F.setPipeline(U?.bed??m),F.setVertexBuffer(0,re),F.setIndexBuffer(j,"uint16"),F.drawIndexed(X.indices.length),A&&(F.setPipeline(U?.model??h),F.setVertexBuffer(0,Q),F.setVertexBuffer(1,ge),F.draw(Y.length/6,rt.length)),I&&q&&(F.setPipeline(q.reef),F.draw(36,si.length)),F.setPipeline(U?.water??x),F.setVertexBuffer(0,re),F.drawIndexed(X.indices.length),A&&U&&(F.setVertexBuffer(0,U.poolVertices),F.setIndexBuffer(U.poolIndices,"uint32"),F.drawIndexed(U.poolIndexCount,1,0,0,1))},destroy(){ke=!0,ie.destroy(),S.destroy(),g.destroy(),L.destroy(),_.destroy(),R.destroy(),q?.poolVertices.destroy(),q?.poolIndices.destroy(),re.destroy(),j.destroy(),Q.destroy(),ge.destroy()}}}const H={submitted:0,completed:0,firstLightMs:0,firstFrameMs:0,firstGpuDoneMs:0,deviceReadyMs:0,pipelinesReadyMs:0,surfaceDetailMs:0,cloudsVisibleMs:0,cloudsFullMs:0,cpuMs:0,fps:0,frameMs:0,scale:1,shaderErrors:0,audioReady:!1,fftSize:0,fftPasses:0,cloudReadyProgress:0,cloudFade:0,underwaterDepth:0,seaLevel:0};class In{constructor(t,r,a){this.canvas=t,this.world=r,this.audio=a}canvas;world;audio;device;context;format;uniform;bolts;depth;sky;ocean;surface;running=!1;disposed=!1;last=0;smoothed=0;fftSize=256;pendingSize=null;generation=0;weakAdapter=!1;autoScale=1;slowTime=0;fastTime=0;packed=new Float32Array(64);desiredSize(){return this.world.quality==="low"||this.weakAdapter&&this.world.quality==="auto"?128:256}firstLight;async start(){if(!navigator.gpu)throw new Error("WebGPU is not available.");const t=navigator.gpu.requestAdapter({powerPreference:"high-performance"});this.firstLight=No(this.canvas,this.world,()=>{H.firstLightMs=performance.now()});let r=performance.now();const a=i=>{this.running||this.disposed||(this.world.step(Math.min(.1,(i-r)/1e3)),r=i,this.audio.update(this.world.audioFrame,null),requestAnimationFrame(a))};requestAnimationFrame(a);try{await this.initialize(t)}catch(i){throw this.dispose(),i}}async initialize(t){window.__worldStats=H;const r=await t;if(!r)throw new Error("No WebGPU adapter.");this.weakAdapter=!!r.info?.isFallbackAdapter||matchMedia("(pointer:coarse)").matches&&navigator.hardwareConcurrency<=4,this.device=await r.requestDevice(),H.deviceReadyMs=performance.now(),this.device.addEventListener("uncapturederror",n=>{H.shaderErrors++,this.fail(n.error.message)}),this.device.lost.then(n=>{this.disposed||this.fail(`GPU device lost: ${n.message}`)});const a=this.canvas.getContext("webgpu");if(!a)throw new Error("No WebGPU canvas context.");this.context=a,this.format=navigator.gpu.getPreferredCanvasFormat(),this.uniform=this.device.createBuffer({size:256,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST,label:"frame-uniform"}),this.bolts=this.device.createBuffer({size:this.world.boltPoints.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST,label:"lightning channels"}),this.fftSize=this.desiredSize();const i=Xo(this.device,this.uniform,this.bolts,this.format),o=qa(this.device,this.uniform,this.fftSize);try{[this.sky,this.ocean,this.surface]=await Promise.all([i,o,Dn(this.device,this.uniform,this.bolts,this.format,i,o)])}catch(n){throw H.shaderErrors++,this.dispose(),n}this.disposed||(H.pipelinesReadyMs=performance.now(),H.fftSize=this.fftSize,H.fftPasses=2,this.running=!0,this.resize(),addEventListener("resize",this.resize,{passive:!0}),requestAnimationFrame(this.tick))}updateOcean(){const t=this.desiredSize();if(t===this.pendingSize)return;const r=++this.generation;this.pendingSize=null,t!==this.fftSize&&(this.pendingSize=t,qa(this.device,this.uniform,t).then(a=>{if(this.disposed||r!==this.generation){a.destroy();return}const i=this.ocean;this.surface.setOcean(a),this.ocean=a,this.fftSize=t,H.fftSize=t,this.pendingSize=null,i.destroy()},a=>{r===this.generation&&!this.disposed&&this.fail(String(a))}))}resize=()=>{if(!this.running)return;this.updateOcean();const t=this.world.quality,r=Math.min(devicePixelRatio||1,2)*(t==="low"?.65:t==="auto"?this.autoScale:1),a=Math.min(this.device.limits.maxTextureDimension2D,Math.max(1,Math.floor(innerWidth*r))),i=Math.min(this.device.limits.maxTextureDimension2D,Math.max(1,Math.floor(innerHeight*r)));(this.canvas.width!==a||this.canvas.height!==i||!this.depth)&&(this.canvas.width=a,this.canvas.height=i,this.context.configure({device:this.device,format:this.format,alphaMode:"opaque",usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC}),this.depth?.destroy(),this.depth=this.device.createTexture({size:[a,i],format:"depth32float",usage:GPUTextureUsage.RENDER_ATTACHMENT,label:"world depth"})),this.sky.resize(a,i,t==="low"?4:t==="high"?2:3),this.world.resetHistory(),this.sky.invalidateHistory(),H.scale=r};tick=t=>{if(!this.running)return;const r=this.last?t-this.last:0;this.last=t;const a=performance.now();this.world.step(Math.min(.1,(r||16.667)/1e3),this.ocean.getCameraWaterLevel());const i=this.packed;this.world.pack(i,this.canvas.width,this.canvas.height,this.world.quality==="low"?0:this.world.quality==="high"?2:1);const o=this.device.queue;o.writeBuffer(this.uniform,0,i),i[55]>0&&o.writeBuffer(this.bolts,0,this.world.boltPoints),this.audio.update(this.world.audioFrame,this.ocean.getProbes());const n=this.device.createCommandEncoder({label:"nature frame"});this.ocean.encode(n,i[40],i[41]),this.sky.encode(n),this.surface.encode(n,i);const c=this.context.getCurrentTexture().createView(),s=n.beginRenderPass({colorAttachments:[{view:c,loadOp:"clear",storeOp:"store",clearValue:[0,0,0,1]}]});this.sky.draw(s),s.end();const f=n.beginRenderPass({colorAttachments:[{view:c,loadOp:"load",storeOp:"store"}],depthStencilAttachment:{view:this.depth.createView(),depthLoadOp:"clear",depthClearValue:0,depthStoreOp:"discard"}});this.surface.draw(f),f.end(),o.submit([n.finish()]);const l=this.ocean;l.afterSubmit().catch(d=>{this.running&&this.ocean===l&&this.fail(String(d))});const u=++H.submitted;(u===1||u%15===0)&&o.onSubmittedWorkDone().then(()=>{this.running&&(H.completed=u,u===1&&(H.firstGpuDoneMs=performance.now(),this.firstLight?.finish(),this.surface.prepareDetail().then(()=>{H.surfaceDetailMs=performance.now()},d=>{this.running&&(H.shaderErrors++,this.fail(String(d)))})))},()=>{}),r>0&&(this.smoothed=this.smoothed?.92*this.smoothed+.08*r:r,H.frameMs=this.smoothed,H.fps=1e3/this.smoothed),H.cpuMs=performance.now()-a,u===1&&(H.firstFrameMs=performance.now()),H.cloudReadyProgress=this.sky.cloudReadyProgress,H.cloudFade=this.sky.cloudFade,H.underwaterDepth=i[19],H.seaLevel=i[53],!H.cloudsVisibleMs&&H.cloudFade>0&&(H.cloudsVisibleMs=performance.now()),!H.cloudsFullMs&&H.cloudFade===1&&(H.cloudsFullMs=performance.now()),window.__worldProbes=this.ocean.getProbes(),window.__worldOceanField=this.ocean.getField(),this.world.quality==="auto"&&u>60&&r<125&&!document.hidden&&(this.slowTime=this.smoothed>19?this.slowTime+r:0,this.fastTime=this.smoothed<17?this.fastTime+r:0,(this.slowTime>1500&&this.autoScale>.65||this.fastTime>14e3&&this.autoScale<1)&&(this.autoScale=Math.max(.65,Math.min(1,this.autoScale+(this.slowTime>1500?-.12:.06))),this.slowTime=0,this.fastTime=0,this.resize())),requestAnimationFrame(this.tick)};fail(t){this.disposed||(this.dispose(),this.canvas.dispatchEvent(new CustomEvent("world-error",{detail:t})))}dispose(){this.firstLight?.dispose(),this.running=!1,this.disposed=!0,removeEventListener("resize",this.resize),this.depth?.destroy(),this.sky?.destroy(),this.ocean?.destroy(),this.surface?.destroy(),this.uniform?.destroy(),this.bolts?.destroy(),this.device?.destroy()}}const Gn=new Set(["auto","low","medium","high"]),Mi=["cloud","windSpeed","rain","storm"],Nn=500;function Cn(e){const[t,r,a]=e.camera.position,o={terrain:Xr[e.terrain.weights.indexOf(Math.max(...e.terrain.weights))],time:e.time.toISOString(),lat:e.latitude,lon:e.longitude,flow:e.timeScale,live:+e.realTime,drift:+e.autoDrift,...Object.fromEntries(Mi.map(n=>[n,e.baseline[n]])),x:t,y:r,z:a,yaw:e.camera.yaw,pitch:e.camera.pitch,fov:e.camera.fov,quality:e.quality};return new URLSearchParams(Object.entries(o).map(([n,c])=>[n,String(c)])).toString()}function Bn(e){const t=new URLSearchParams(e.replace(/^#/,"")),r=(n,c,s,f)=>{const l=t.get(n);return l?.trim()&&Number.isFinite(+l)?Math.min(f,Math.max(s,+l)):c},a=new Ro({time:t.get("time")||void 0,latitude:r("lat",31.23,-90,90),longitude:r("lon",121.47,-180,180),timeScale:r("flow",1,0,3600)}),i=Xr.find(n=>n===t.get("terrain"));i&&a.setTerrainPreset(i);for(const n of Mi)a.baseline[n]=r(n,a.baseline[n],0,n==="windSpeed"?30:1);for(const[n,c]of["x","y","z"].entries())a.camera.position[n]=r(c,a.camera.position[n],-1e7,1e7);a.camera.yaw=r("yaw",a.camera.yaw,-1e9,1e9),a.camera.pitch=r("pitch",a.camera.pitch,-1.45,1.45),a.camera.fov=r("fov",a.camera.fov,35*Math.PI/180,105*Math.PI/180),t.get("live")==="1"&&a.setTimeScale("sync"),t.has("drift")&&(a.autoDrift=t.get("drift")==="1");const o=t.get("quality");return o&&Gn.has(o)&&a.setQuality(o),a.resetHistory(),a}function qn(e,t,r){let a;const i=()=>{clearTimeout(a),a=void 0},o=()=>{i();const n=t(),c=`#${Cn(e)}`;return n.hash!==c&&(n.hash=c,r(n)),n.href};return{cancel:i,flush:o,schedule(){i(),a=setTimeout(o,Nn)},flushPending(){a!==void 0&&o()}}}const qt=document.documentElement.lang.startsWith("zh"),Wt=document.querySelector("#app"),He=document.querySelector("#world-canvas"),qr=document.querySelector("#start-card"),Un=document.querySelector("#start"),ja=document.querySelector("#start-title"),Ur=document.querySelector("#controls"),fr=document.querySelector("#audio-unlock"),Xa=document.querySelector("#unsupported"),Pi=document.querySelector("#status"),Ft=document.querySelector("#look-status"),Li=Gi("kannmu-world"),Ya=so(Li.get("look")),ur=matchMedia("(prefers-reduced-motion: no-preference)"),Oe=Bn(location.hash),he=new eo,_i=new In(He,Oe,he),Wn=new URLSearchParams(location.hash.slice(1)).has("x"),oa=document.querySelectorAll("[data-site-language]"),Ve=qn(Oe,()=>new URL(location.href),e=>{history.replaceState(history.state,"",e),Za(e,oa)});let Fe="prelaunch",pr=!1,St=0,Ei=!1,lt,Ut,Lr=!1,ir;const hr=new AbortController,Ti=new AbortController;function Wr(){window.clearTimeout(ir),Ft.removeAttribute("data-visible"),Ft.textContent=""}function $n(e,t){if(Wt.toggleAttribute("data-pointer-locked",e),e){Wr();return}t&&(window.clearTimeout(ir),Ft.textContent=qt?"点击画面锁定视角 · 按 H 打开控制":"Click view to look around · Press H for controls",Ft.setAttribute("data-visible",""),ir=window.setTimeout(()=>{Ft.removeAttribute("data-visible"),ir=window.setTimeout(Wr,350)},3650))}function mr(){Ei=!0,St&&(cancelAnimationFrame(St),St=0,Fe==="entered"&&Ve.schedule())}function Oi(){if(!pr||Fe!=="entered"||Ei||Wn||!ur.matches)return;const[e,,t]=Oe.cameraBasis().forward;let r=0,a=0;const i=o=>{if(!ur.matches){mr();return}r||=o;const n=Math.min(1,(o-r)/1200),c=n*n*(3-2*n),s=(c-a)*2.4;Oe.camera.position[0]+=e*s,Oe.camera.position[2]+=t*s,Oe.collideCamera(),a=c,n<1?St=requestAnimationFrame(i):(St=0,Ve.schedule())};St=requestAnimationFrame(i)}function Hn(e){mr();const t=lt?Number(getComputedStyle(He).opacity):1;lt?.cancel();const r=()=>{Oe.setTerrainPreset(e),Ut?.updateTerrain(),Ve.schedule()};if(!ur.matches||!pr){lt=void 0,r();return}const a=He.animate([{opacity:t},{opacity:.1}],{duration:110,fill:"forwards",easing:"ease-out"});lt=a,a.finished.then(()=>{lt===a&&(r(),lt=He.animate([{opacity:.1},{opacity:1}],{duration:170,easing:"ease-out"}),a.cancel())},()=>{})}function or(){H.audioReady=he.isUnlocked,Fe==="entered"&&(he.isUnlocked&&document.activeElement===fr&&He.focus({preventScroll:!0}),fr.hidden=he.isUnlocked,Ut?.updateAudio())}function na(){if(Fe!=="entered"||he.isUnlocked)return;if(Lr){he.unlock();return}Lr=!0,Oe.setAudioEnabled(!0),he.setEnabled(!0);const e=he.unlock();he.audioContext?.addEventListener("statechange",or,{signal:Ti.signal}),or();const t=()=>{Lr=!1,or(),Fe==="entered"&&!he.isUnlocked&&(Pi.textContent=qt?"声音尚未启用。可再次点击启用声音。":"Sound is not enabled. Use Enable sound to try again.")};e.then(t,t)}function Vn(){if(!he.isUnlocked){na();return}Oe.setAudioEnabled(!Oe.audio.enabled),he.setEnabled(Oe.audio.enabled),or()}function $r(){ja.classList.add("visually-hidden"),Wt.prepend(ja),qr.hidden=!0}function Hr(e){if(Fe==="failed")return;const t=Fe==="entered";Fe="failed",hr.abort(),Ti.abort(),mr(),lt?.cancel(),Ut?.destroy(),Wt.removeAttribute("data-pointer-locked"),Wr(),Ve.cancel(),he.setEnabled(!1),$r(),He.hidden=Ur.hidden=fr.hidden=!0,Xa.hidden=!1,t&&Xa.focus({preventScroll:!0}),e!==void 0&&console.error(e)}function Ri(e){if(!(!e.isTrusted||Fe!=="prelaunch")){if(Fe="entered",hr.abort(),Wt.dataset.entered="",He.tabIndex=0,Ut=Go(Oe,He,{root:Ur,lang:qt?"zh":"en",changeTerrain:Hn,takeOver:mr,audioReady:()=>he.isUnlocked,onAudioToggle:Vn,setSpatial:t=>he.setSpatial(t),setVolume:t=>he.setVolume(t),setQuality:()=>{pr&&_i.resize()},onChange:Ve.schedule,shareURL:Ve.flush,createLock:qi,look:Ya,saveLook:()=>{Li.set("look",Ya)},onLockChange:$n}),Ut.enter(e),na(),qr.inert=!0,ur.matches){const t=qr.animate([{opacity:1},{opacity:0}],{duration:500,fill:"forwards",easing:"ease-out"});t.finished.then(()=>{$r(),t.cancel()},()=>{})}else $r();Ur.hidden=!1,Pi.textContent=qt?"已进入世界。按 H 打开控制。":"Entered the world. Press H for controls.",Oi()}}Un.addEventListener("click",Ri,{signal:hr.signal});window.addEventListener("keydown",e=>{e.isTrusted&&!e.repeat&&(e.key==="Enter"||e.key===" ")&&!er(e)&&(e.preventDefault(),e.stopImmediatePropagation(),Ri(e))},{signal:hr.signal});fr.addEventListener("click",na);He.addEventListener("world-error",e=>Hr(e.detail));window.addEventListener("pagehide",Ve.flushPending);document.addEventListener("visibilitychange",()=>{document.hidden&&Ve.flushPending()});for(const e of oa)e.addEventListener("click",()=>{Fe==="entered"&&Ve.flush()});location.hash&&Za(new URL(location.href),oa);document.querySelector('.skip-link[href="#app"]')?.addEventListener("click",e=>{e.preventDefault(),Wt.focus()});navigator.gpu?_i.start().then(()=>{pr=!0,Oi()},Hr):Hr();if("serviceWorker"in navigator){const e=qt?"../":"./";navigator.serviceWorker.register(`${e}sw.js`,{scope:e}).catch(()=>{})}"modelContext"in document&&import(new URL("../webmcp.mjs",import.meta.url).href).then(({registerActions:t})=>t({solarPosition:Tr,lunarPosition:Or})).catch(()=>{});
