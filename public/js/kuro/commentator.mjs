// Hints stay in the host's layout. Their portrait becomes the player on activation.
export function commentator(anchor, lines, cooldown=6000) {
  const zh=document.documentElement.lang.startsWith('zh');
  const el=document.createElement('div');el.className='kr-presence kr-tip';
  el.innerHTML=`<button type="button" class="kr-call" aria-label="${zh?'听 Kuro 讲解':'Listen to Kuro'}">
    <span class="kr-projection"><span class="kr-face"><img width="320" height="320" src="/js/kuro/poster.webp" alt="Kuro"></span><i class="kr-wave" aria-hidden="true"></i></span>
    <span class="kr-note"></span></button>`;
  const button=el.querySelector('button'),note=el.querySelector('.kr-note');
  const opt=document.createElement('label'),check=document.createElement('input');
  check.type='checkbox';opt.append(check,zh?' 语音讲解':' Voice guide');opt.hidden=true;el.append(opt);
  const last=new Map();
  async function play(queue) {
    const text=note.textContent;
    try {
      const {getDock}=await import('./dock.mjs');
      const dock=getDock(el);
      if(!queue) {opt.hidden=false;check.checked=true;}
      const {status}=await dock.speak(text,{queue});
      if(status==='blocked'||status==='error'||(status==='stopped'&&window.kannmuKuro.state==='idle')) check.checked=false;
    } catch {check.checked=false;}
  }
  button.onclick=()=>{
    if(el.hasAttribute('data-live')) {window.kannmuKuro.stop();return;}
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
  cue('enter');
  return cue;
}
