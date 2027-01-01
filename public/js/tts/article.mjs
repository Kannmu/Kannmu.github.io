const SKIP = 'a, pre, code, script, style, template, noscript, svg, math, .katex, figure, button, [hidden], [aria-hidden="true"], [data-tts-skip]';
const BLOCK = 'p, div, section, li, ul, ol, dl, dt, dd, h1, h2, h3, h4, h5, h6, blockquote, tr, hr, br';

export function articleText(body, points) {
  const parts = [];
  function visit(node) {
    if (node.nodeType === 3) {
      if (points) for (let i=0;i<node.nodeValue.length;i++) {
        if (!/[\s，]/u.test(node.nodeValue[i])) points.push([node,i]);
      }
      parts.push(node.nodeValue.replace(/\s+/g, ' '));
    } else if (node.nodeType === 1) {
      if (node.matches(SKIP)) { parts.push(' '); return; }
      const block = node.matches(BLOCK);
      if (block) parts.push('\n');
      for (const child of node.childNodes) visit(child);
      if (block) parts.push('\n');
      else if (node.matches('td, th')) parts.push('，');
    }
  }
  visit(body);
  return parts.join('').split('\n').map(line => line.replace(/ +/g, ' ').trim()).filter(Boolean).join('\n');
}

const labels = { idle: '朗读正文', playing: '停止朗读' };
const messages = {
  blocked: '浏览器阻止了声音，请再点一次朗读。',
  error: '暂时无法朗读，请稍后重试。',
  no_speech: '没有可朗读的中文正文。',
};

// Index only non-whitespace UTF-16 positions. Whitespace normalization and
// inline markup therefore cannot shift a highlight onto a different sentence.
async function narrate(body, signal) {
  const [{ getDock },{ kuro },{ splitText }] = await Promise.all([
    import('../kuro/dock.mjs'),import('../kuro/kuro.mjs'),import('./tts.mjs'),
  ]);
  signal.throwIfAborted();
  const points=[],parts=[],ranges=[];
  let offset=0;
  for(const sentence of splitText(articleText(body,points))) {
    const first=points[offset];
    offset+=sentence.replace(/[\s，]/gu,'').length;
    if(!/\p{Script=Han}|\bKuro\b/u.test(sentence)) continue;
    const last=points[offset-1];
    if(!first || !last) continue;
    const range=document.createRange();
    range.setStart(...first);range.setEnd(last[0],last[1]+1);
    parts.push(sentence);ranges.push(range);
  }
  if(!parts.length) return {status:'no_speech'};
  const dock=getDock(), events=new AbortController();
  const follow=document.createElement('button');
  follow.textContent='回到朗读处';follow.hidden=true;
  dock.extra.replaceChildren(follow);dock.open();
  let target,marker,next=0;
  function track() {
    follow.hidden=true;
    if(!target) return;
    const rect=target.getBoundingClientRect();
    const inset=getComputedStyle(dock.el).position==='sticky'?dock.el.offsetHeight+20:90;
    if(rect.top<inset || rect.bottom>innerHeight*.73) window.scrollBy({top:rect.top-Math.max(inset,innerHeight*.3),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  follow.onclick=track;
  const release=e=>{if(!dock.el.contains(e.target)) follow.hidden=false;};
  for(const event of ['wheel','touchmove']) window.addEventListener(event,release,{passive:true,signal:events.signal});
  window.addEventListener('keydown',e=>{if(['PageDown','PageUp','ArrowUp','ArrowDown','Home','End',' '].includes(e.key))release(e);},{signal:events.signal});
  const off=kuro.on('subtitle',(_,i)=>{
    target=ranges[i];marker?.classList.remove('kr-reading');
    if(!target) return;
    if(globalThis.Highlight && CSS.highlights) CSS.highlights.set('kuro-reading',new Highlight(target));
    else {marker=target.startContainer.parentElement;marker.classList.add('kr-reading');}
    if(follow.hidden) track();
  });
  dock.navigation(i=>{next=i;kuro.stop();},parts.length);
  try {
    let result;
    do {
      const start=next;next=null;
      result=await kuro.say('',{parts,start,signal,authorize:dock.authorize});
    } while(next!==null && !signal.aborted);
    if(result.status==='completed') {
      dock.finish();dock.words.textContent='读完了。';
      const back=document.createElement('a');back.href='/zh/archive/';back.textContent='返回文章目录';dock.extra.append(back);
    }
    return result;
  } finally {
    dock.navigation(null,0);follow.remove();off();events.abort();
    CSS.highlights?.delete('kuro-reading');marker?.classList.remove('kr-reading');
  }
}

function mount(controls, tts) {
  const button = controls.querySelector('button');
  const body = document.getElementById(button.getAttribute('aria-controls'));
  if (!body || !tts.available) return;
  const play = controls.querySelector('[data-tts-play]');
  const stop = controls.querySelector('[data-tts-stop]');
  const status = controls.querySelector('[data-tts-status]');
  let reading;

  function show(isReading) {
    const label = labels[isReading ? 'playing' : 'idle'];
    button.setAttribute('aria-label', label);
    button.title = label;
    play.hidden = isReading;
    stop.hidden = !isReading;
  }

  button.addEventListener('click', async () => {
    if (reading) { reading.stop(); return; }
    status.textContent = '';
    const abort=new AbortController();
    reading={stop:()=>abort.abort()};
    show(true);
    const {signal}=abort;
    const audio=()=>tts.speak(articleText(body),{signal}).finished;
    const result=await narrate(body,signal).catch(()=>signal.aborted?{status:'stopped'}:audio());
    const outcome=result.status;
    reading = undefined;
    show(false);
    status.textContent = messages[outcome] ?? '';
  });
  controls.hidden = false;
}

if (typeof document !== 'undefined') {
  const controls = document.querySelectorAll('[data-article-speech]');
  if (controls.length) {
    await import('./tts.mjs' + new URL(import.meta.url).search);
    for (const control of controls) mount(control, window.kannmuTTS);
  }
}
