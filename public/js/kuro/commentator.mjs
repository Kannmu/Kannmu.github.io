// No player or synthesis until this page's guide has been activated.
export function commentator(anchor, lines, cooldown=6000) {
  const zh=document.documentElement.lang.startsWith('zh');
  const button=document.createElement('button');
  button.type='button';button.className='kr-tip';
  button.innerHTML='<img width="32" height="32" src="/js/kuro/poster.webp" alt="Kuro"><span></span>';
  button.title=zh?'语音讲解':'Voice guide';
  const bubble=button.querySelector('span');
  const last=new Map();
  let enabled=false;
  async function play(queue) {
    const text=bubble.textContent;
    try {
      const {getDock}=await import('./dock.mjs');
      const dock=getDock();
      const finished=dock.speak(text,{queue});
      const label=document.createElement('label');
      const check=document.createElement('input');
      check.type='checkbox';check.checked=enabled=true;
      check.onchange=()=>{enabled=check.checked;};
      label.append(check,zh?' 语音讲解':' Voice guide');dock.extra.append(label);
      if((await finished).status==='blocked') enabled=false;
    } catch {enabled=false;}
  }
  button.onclick=()=>play(false);
  function cue(event,data={},target=anchor) {
    const line=lines[event];
    if(!line || !target || !target.isConnected) return;
    const text=typeof line==='function'?line(data):line;
    if(button.parentElement!==target) target.append(button);
    bubble.textContent=text;
    const now=performance.now();
    if(!enabled || document.hidden || now-(last.get(event)??-Infinity)<cooldown) return;
    last.set(event,now);play(true);
  }
  cue('enter');
  return cue;
}
