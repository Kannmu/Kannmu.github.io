import { kuro } from './kuro.mjs';
const zh=document.documentElement.lang.startsWith('zh');
const t=(en,cn)=>zh?cn:en;
const label=(en,cn)=>`aria-label="${t(en,cn)}" title="${t(en,cn)}"`;
const icon=id=>`<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="/games/shared/game-icons.svg#${id}"/></svg>`;
const path=d=>`<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
let dock;
export function getDock(inline=document.querySelector('.kr-presence')) {
  if(dock) return dock;
  const el=inline||document.createElement('aside');
  el.classList.add('kuro-player');
  el.setAttribute('aria-label','Kuro');
  if(!inline) {
    el.hidden=true;el.classList.add('kr-dock');
    el.innerHTML=`<button class="kr-orb" type="button" ${label('Show Kuro','展开 Kuro')} hidden><i class="kr-wave"></i></button>
      <div class="kr-projection"><div class="kr-face"></div></div>`;
    const head=document.querySelector('.rd-head');
    if(head) {el.classList.add('kr-reader');head.after(el);}
    else (document.querySelector('main')||document.body).prepend(el);
  }
  const reader=el.classList.contains('kr-reader');
  if(reader && inline) el.insertAdjacentHTML('afterbegin',`<button class="kr-orb" type="button" ${label('Show Kuro','展开 Kuro')} hidden><i class="kr-wave"></i></button>`);
  const q=s=>el.querySelector(s);
  const call=q('.kr-call'), name=call?.getAttribute('aria-label');
  const brief=el.matches('.kr-home,.kr-error,.kr-tip,.kr-guide');
  const pane=document.createElement('div');pane.className='kr-pane';pane.hidden=true;
  pane.innerHTML=`<div class="kr-words" aria-live="polite"></div>
    <div class="kr-ask" hidden>${t('First use: ~12 MB.','首次约 12 MB。')}
      <button type="button" data-accept>${t('Load','下载')}</button><button type="button" data-decline>${t('Cancel','取消')}</button>
    </div>
    <div class="kr-load" role="status" hidden>${t('First use: ~12 MB, then cached.','首次约 12 MB，之后用缓存。')}<progress></progress></div>
    <div class="kr-actions">
      <button type="button" data-prev ${label('Previous sentence','上一句')} hidden>${path('M6 5v14m12-13L9 12l9 6z')}</button>
      <button type="button" data-pause>${icon('pause')}${icon('play')}</button>
      <button type="button" data-next ${label('Next sentence','下一句')} hidden>${path('M18 5v14M6 6l9 6-9 6z')}</button>
      <button type="button" data-stop ${label('Stop','停止')}>${path('M5 5h14v14H5z')}</button>
      <select ${label('Speed','语速')} ${brief?'hidden':''}>${[.8,1,1.25,1.5].map(v=>`<option value="${v}">${v}×</option>`).join('')}</select>
      <button type="button" data-mute ${label('Mute','静音')}>${path('M3 9h4l5-4v14l-5-4H3z M15 9q3 3 0 6m3-9q6 6 0 12')}${path('M3 9h4l5-4v14l-5-4H3z m13 1 5 5m0-5-5 5')}</button>
      <button type="button" data-cc ${label('Captions','字幕')} ${brief?'hidden':''}>CC</button>
      <button type="button" class="kr-fold" ${label('Audio only','只听声音')} ${inline&&!reader?'hidden':''}>${icon('chevron-down')}</button>
    </div>
    <div class="kr-extra"></div>`;
  el.append(pane);
  if(!q('.kr-credit')) pane.insertAdjacentHTML('beforeend','<small class="kr-credit">Made with AI <a href="/js/kuro/CHANGES.md" target="_blank" rel="noopener" title="Talking avatar by Steve Darlow, Pocket Avatar">ⓘ</a></small>');
  const orb=q('.kr-orb'),words=q('.kr-words'),extra=q('.kr-extra'),loading=q('.kr-load'),bar=q('progress');
  const pause=q('[data-pause]'),mute=q('[data-mute]'),cc=q('[data-cc]'),prev=q('[data-prev]'),next=q('[data-next]');
  let seek,position=0,length=0,folded=false,styled=false,closing;
  function show() {
    pane.hidden=!styled||folded||!el.hasAttribute('data-live');
    if(orb) {
      if(!inline) el.hidden=!styled||!el.hasAttribute('data-live');
      orb.hidden=!folded;(call||q('.kr-projection')).hidden=folded;
    }
  }
  const style=Object.assign(document.createElement('link'),{rel:'stylesheet',href:'/js/kuro/player.css'});
  style.onload=()=>{styled=true;show();};
  // Keep the host layout intact even when the controls stylesheet cannot load.
  style.onerror=()=>{decline?.();close();style.remove();};
  document.head.append(style);
  kuro.mount(q('.kr-face'));
  function open(){clearTimeout(closing);folded=false;el.hidden=false;el.setAttribute('data-live','');show();}
  function close(){
    folded=false;el.removeAttribute('data-live');show();
    if(!inline) el.hidden=true;
    if(call) call.title=call.ariaLabel=name;
  }
  function fold(){
    if(inline&&!reader) return;
    if(kuro.state==='idle') return close();
    folded=true;show();orb.focus({preventScroll:true});
  }
  if(orb) orb.onclick=()=>{open();pause.focus({preventScroll:true});};
  q('.kr-fold').onclick=fold;
  el.addEventListener('keydown',e=>{if(e.key==='Escape') inline?kuro.stop():fold();});
  const ask=q('.kr-ask');
  let decline;
  function authorize(signal) {
    if(signal.aborted || !style.isConnected) return false;
    decline?.();open();
    ask.hidden=false;
    return new Promise(resolve=>{
      function finish(ok) {
        signal.removeEventListener('abort',cancel);
        ask.hidden=true;decline=null;
        if(!ok) close();
        resolve(ok);
      }
      const cancel=decline=()=>finish(false);
      signal.addEventListener('abort',cancel,{once:true});
      q('[data-accept]').onclick=()=>finish(true);
      q('[data-decline]').onclick=cancel;
    });
  }
  function update(){
    const {subtitles,muted,rate}=kuro.settings;
    const s=kuro.state;
    el.dataset.state=s;
    if(call) call.title=call.ariaLabel=s==='idle'||s==='error'||kuro.silent?name:t('Stop','停止');
    words.hidden=s==='loading'||(!subtitles && s!=='error' && !muted && !kuro.silent);
    loading.hidden=s!=='loading'||el.hasAttribute('data-preview')||!bar.value;
    pause.hidden=kuro.silent||el.hasAttribute('data-preview');
    pause.disabled=!['speaking','paused'].includes(s);
    pause.title=pause.ariaLabel=s==='paused'?t('Resume','继续'):t('Pause','暂停');
    q('[data-stop]').disabled=s==='idle';
    mute.setAttribute('aria-pressed',String(muted));cc.setAttribute('aria-pressed',String(subtitles));
    q('select').value=String(rate);
    prev.hidden=next.hidden=!seek;prev.disabled=position<=0;next.disabled=position+1>=length;
  }
  pause.onclick=()=>kuro.state==='paused'?kuro.resume():kuro.pause();
  q('[data-stop]').onclick=()=>kuro.stop();
  mute.onclick=()=>kuro.configure({muted:!kuro.settings.muted});
  cc.onclick=()=>kuro.configure({subtitles:!kuro.settings.subtitles});
  q('select').onchange=e=>kuro.configure({rate:+e.target.value});
  prev.onclick=()=>seek?.(position-1);next.onclick=()=>seek?.(position+1);
  kuro.on('state',s=>{
    clearTimeout(closing);update();
    if(s==='error' && el.hasAttribute('data-preview')) closing=setTimeout(close,3000);
    if(s==='idle' && ask.hidden) closing=setTimeout(close,0);
  });
  kuro.on('settings',update);
  kuro.on('progress',(n,total)=>{bar.max=total;bar.value=n;update();});
  kuro.on('subtitle',(text,i)=>{words.textContent=text;words.scrollTop=0;position=i;update();});
  update();
  return dock={open,fold,extra,words,el,authorize,
    finish(){clearTimeout(closing);if(folded) close();else closing=setTimeout(close,6000);},
    navigation(fn,count){el.removeAttribute('data-preview');seek=fn;length=count;update();},
    async speak(text,options={}) {
      el.toggleAttribute('data-preview',!!options.preview);
      open();extra.replaceChildren();seek=null;
      if(!options.queue || kuro.state==='idle') words.textContent=text;
      const out=await kuro.say(text,{lang:zh?'zh':'en',authorize,...options});
      if(out.status==='stopped' && kuro.state==='idle') close();
      if(out.status==='blocked') {
        clearTimeout(closing);words.hidden=false;words.textContent=t('Tap again to play.','请再点一次播放。');
      }
      return out;
    },
  };
}
