import { portrait, inView, quiet } from './presence.mjs';
import { guides } from './guides.mjs';
// Hints stay in the host's layout. Their portrait becomes the player on activation.
export function commentator(anchor, lines, cooldown=6000) {
  const zh=document.documentElement.lang.startsWith('zh');
  const el=document.createElement('div');el.className='kr-presence kr-tip';
  el.innerHTML=portrait('tip',zh);
  const button=el.querySelector('button'),note=el.querySelector('.kr-note');
  const opt=document.createElement('label'),check=document.createElement('input');
  check.type='checkbox';opt.append(check,zh?' 语音讲解':' Voice guide');opt.hidden=true;el.append(opt);
  const last=new Map();
  async function play(queue,clip) {
    const text=note.textContent;
    try {
      const {getDock}=await import('./dock.mjs');
      if(clip && (quiet() || !inView(el) || window.kannmuKuro.state!=='idle')) return;
      const dock=getDock(el);
      if(!queue && !clip) {opt.hidden=false;check.checked=true;}
      const {status}=await dock.speak(text,{queue,clip,preview:!!clip,automatic:!!clip});
      if(status==='blocked'||status==='error'||(status==='stopped'&&window.kannmuKuro.state==='idle')) check.checked=false;
    } catch {check.checked=false;}
  }
  button.onclick=()=>{
    if(el.hasAttribute('data-live') && !window.kannmuKuro.silent) {window.kannmuKuro.stop();return;}
    play(false);
  };
  check.onchange=()=>{if(!check.checked) window.kannmuKuro.stop();};
  function cue(event,data={},target=anchor) {
    const line=lines[event];
    if(!line || !target?.isConnected) return;
    if(el.parentElement!==target) target.append(el);
    note.textContent=typeof line==='function'?line(data):line;
    const now=performance.now();
    if(!check.checked || document.hidden || now-(last.get(event)??-Infinity)<cooldown) return;
    last.set(event,now);play(true);
  }
  const hush=()=>{if(el.hasAttribute('data-preview') && (document.hidden || quiet())) window.kannmuKuro.stop();};
  document.addEventListener('visibilitychange',hush);
  window.addEventListener('uisoundchange',hush);
  cue('enter');
  const initial=note.textContent;
  const clip=Object.keys(guides).find(key=>guides[key][Number(zh)]===initial);
  if(clip && !quiet() && 'IntersectionObserver' in window) {
    const observer=new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting) return;
      observer.disconnect();
      if(!check.checked && note.textContent===initial) play(false,clip);
    });
    observer.observe(el);
  }
  return cue;
}
