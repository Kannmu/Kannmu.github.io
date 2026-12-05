import {TAU,wrap,clamp} from './core.mjs';

// Paper, graphite and sage keep the industrial markings independent of the page theme.
export const finishes = {
  chalk:{face:['#dfded6','#e5e4dc','#dad9d1'], ink:'#292b29', quiet:'#686c64', rim:'#383b36', tick:'#b6b8aa', hub:['#454740','#262923','#1a1d19'], accent:'#cc421e', line:'#9fa195'},
  graphite:{face:['#3b3e3d','#424543','#353837'], ink:'#f1f0e5', quiet:'#d1d1c5', rim:'#1d201f', tick:'#b4b8ac', hub:['#636761','#373b38','#262926'], accent:'#ff8b57', line:'#686c65'},
  slate:{face:['#cbd1d3','#d2d7d9','#c5ccce'], ink:'#232c31', quiet:'#4c595e', rim:'#394247', tick:'#bac4c8', hub:['#566268','#353e43','#292e31'], accent:'#b74528', line:'#919b9e'}
};
export function face(canvas) {
  const ctx=canvas.getContext('2d'); let size=0, arcs=[], skin='chalk', labels=[], cached=null;
  const r=277;
  const circle=(x,y,radius,fill)=>{ctx.beginPath();ctx.arc(x,y,radius,0,TAU);ctx.fillStyle=fill;ctx.fill();};
  const strokeLine=(ax,ay,bx,by,color,width)=>{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.stroke();};
  function update(nextArcs,nextSkin=skin){ arcs=nextArcs; skin=nextSkin; cached=null;
    if (!ctx) return;
    labels=arcs.map((a,i)=>{const chars=Array.from(a.n), span=a.end-a.start;
      const fontSize=clamp(span*145,14,20); ctx.font=`600 ${fontSize}px system-ui, sans-serif`;
      const width=153; let text=a.n;
      if(ctx.measureText(text).width>width){while(chars.length && ctx.measureText(chars.join('')+'…').width>width)chars.pop();text=chars.join('')+'…';}
      return {text,fontSize,num:String(i+1).padStart(2,'0'),small:span<.24};});
  }
  function draw(angle=0, pawl=0, editing=false, selected=-1){
    if(!ctx || !size)return;const p=finishes[skin];ctx.setTransform(size/640,0,0,size/640,size/2,size/2);ctx.clearRect(-321,-321,642,642);
    // Brush, graduations and lettering share a single bitmap and device pixel transform.
    if(!cached){const hub=ctx.createRadialGradient(-17,-20,2,0,0,64);hub.addColorStop(0,p.hub[0]);hub.addColorStop(.8,p.hub[1]);hub.addColorStop(1,p.hub[2]);cached={hub};}
    circle(0,3,308,'rgba(20,25,18,.18)');circle(0,0,306,p.rim);circle(0,0,281,p.face[0]);
    ctx.save();ctx.rotate(angle - Math.PI/2);
    for(let i=0;i<120;i++){const a=i*TAU/120,c=Math.cos(a),s=Math.sin(a),big=i%5===0;strokeLine(c*(big?284:292),s*(big?284:292),c*299,s*299,p.tick,big?2.8:1.15);}
    for(let i=0;i<arcs.length;i++) {const a=arcs[i];ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,r,a.start,a.end);ctx.closePath();ctx.fillStyle=p.face[i%3];ctx.fill(); const c=Math.cos(a.start),s=Math.sin(a.start);strokeLine(c*65,s*65,c*r,s*r,p.line,1);
      if(editing){circle(c*(r-8),s*(r-8),7,p.ink);circle(c*(r-8),s*(r-8),3,p.face[0]);}
      if(i===selected && !editing){ctx.beginPath();ctx.arc(0,0,r-4,a.start+.008,a.end-.008);ctx.strokeStyle=p.accent;ctx.lineWidth=5;ctx.stroke();}
      const l=labels[i];ctx.save();ctx.rotate(a.mid);const flip=Math.cos(a.mid+angle-Math.PI/2)<0;ctx.translate(179,0);if(flip)ctx.rotate(Math.PI);ctx.fillStyle=p.ink;ctx.textAlign='center';ctx.textBaseline='middle';
      if(!l.small){ctx.font=`600 ${l.fontSize}px system-ui,sans-serif`;ctx.fillText(l.text,0,0);}
      ctx.fillStyle=p.quiet;ctx.font='500 13px ui-monospace,monospace';ctx.fillText(l.num,l.small?0:(flip?-76:76),l.small?0:16);ctx.restore();
    }
    ctx.restore(); circle(0,2,68,'rgba(18,23,17,.24)');circle(0,0,64,p.rim);circle(0,0,61,cached.hub);
    ctx.save();ctx.rotate(angle-.58);for(let i=-3;i<=3;i++)strokeLine(i*5,-17,i*5,17,'rgba(235,236,215,.18)',1.5);ctx.restore();
    ctx.save();ctx.translate(0,-306);ctx.rotate(pawl);ctx.beginPath();ctx.moveTo(-9,-7);ctx.lineTo(9,-7);ctx.lineTo(4,17);ctx.lineTo(0,25);ctx.lineTo(-4,17);ctx.closePath();ctx.fillStyle=p.accent;ctx.fill();ctx.restore();
  }
  function resize(){const side=Math.round(canvas.getBoundingClientRect().width*(window.devicePixelRatio || 1));if(side!==size){size=side;canvas.width=canvas.height=size;cached=null;}}
  return {update,draw,resize,available:!!ctx};
}

export function feedbackDevice(enabled){
  let ac, noise, last=-1000; const Context=window.AudioContext||window.webkitAudioContext;
  function unlock(){ if(!enabled().sound||!Context)return;try{ac??=new Context(); if(ac.state==='suspended')ac.resume().catch(()=>{});
    if(!noise){noise=ac.createBuffer(1,Math.ceil(ac.sampleRate*.085),ac.sampleRate);const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;}
  }catch{/* A blocked sound device never blocks the wheel. */}}
  function tick(speed,lock=false) {const now=performance.now();if(!lock&&now-last<23)return;last=now;
    if(enabled().haptic && typeof navigator.vibrate==='function'){try{navigator.vibrate(4);}catch{/* Optional hardware. */}}
    if(!enabled().sound||!noise||ac?.state!=='running')return;
    const t=ac.currentTime, duration=lock?.08:.021;const source=ac.createBufferSource(),bp=ac.createBiquadFilter(),gain=ac.createGain(); source.buffer=noise;bp.type='bandpass';bp.frequency.value=lock?590:1450+clamp(Math.abs(speed),0,30)*27;bp.Q.value=lock?1.8:1.1;gain.gain.setValueAtTime(lock?.40:.22,t);gain.gain.exponentialRampToValueAtTime(.0001,t+duration);source.connect(bp).connect(gain).connect(ac.destination);source.onended=()=>{source.disconnect();bp.disconnect();gain.disconnect();};source.start(t);source.stop(t+duration);
  }
  return {unlock,tick,soundSupported:!!Context,hapticSupported:typeof navigator.vibrate==='function'};
}
