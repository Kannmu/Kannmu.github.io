import { kuro } from './kuro.mjs';
const zh=document.documentElement.lang.startsWith('zh');
const t=(en,cn)=>zh?cn:en;
let dock;
export function getDock(inline) {
  if(dock) return dock;
  if(!document.querySelector('link[href*="/js/kuro/player.css"]')) document.head.append(Object.assign(document.createElement('link'),{rel:'stylesheet',href:'/js/kuro/player.css'}));
  const el=inline||document.createElement('aside');
  el.classList.add('kuro-player',inline?'kuro-inline':'kuro-dock');
  el.setAttribute('aria-label','Kuro');
  const label=(en,cn)=>`aria-label="${t(en,cn)}" title="${t(en,cn)}"`;
  el.innerHTML=`<button class="kr-orb" type="button" ${label('Open Kuro','展开 Kuro')} hidden><img alt="" src="/js/kuro/poster.webp"><i></i></button>
  <div class="kr-pane">
    <button type="button" class="kr-fold" ${label('Minimize','收起')} ${inline?'hidden':''}>−</button>
    <div class="kr-face"></div>
    <div class="kr-words" aria-live="polite"></div>
    <div class="kr-load" role="status" hidden>${t('First use: about 12 MB, then cached.','首次约 12 MB，缓存后可复用。')}<progress></progress></div>
    <div class="kr-actions">
      <button type="button" data-prev ${label('Previous sentence','上一句')} hidden>‹</button>
      <button type="button" data-pause>${t('Pause','暂停')}</button>
      <button type="button" data-stop>${t('Stop','停止')}</button>
      <button type="button" data-next ${label('Next sentence','下一句')} hidden>›</button>
      <select ${label('Speed','语速')}>${[.8,1,1.25,1.5].map(v=>`<option value="${v}">${v}×</option>`).join('')}</select>
      <button type="button" data-mute>${t('Mute','静音')}</button>
      <button type="button" data-cc ${label('Captions','字幕')}>${t('CC','字幕')}</button>
    </div>
    <div class="kr-extra"></div>
    <small>Made with AI <a href="/js/kuro/CHANGES.md" target="_blank" rel="noopener" title="Talking avatar by Steve Darlow, Pocket Avatar">ⓘ Pocket Avatar</a></small>
  </div>`;
  if(!inline) document.body.append(el);
  const q=s=>el.querySelector(s);
  const orb=q('.kr-orb'),pane=q('.kr-pane'),words=q('.kr-words'),extra=q('.kr-extra'),loading=q('.kr-load'),bar=q('progress');
  const pause=q('[data-pause]'),mute=q('[data-mute]'),cc=q('[data-cc]'),prev=q('[data-prev]'),next=q('[data-next]');
  kuro.mount(q('.kr-face'));
  function open(){el.hidden=pane.hidden=false;orb.hidden=true;}
  function fold(){if(inline)return;pane.hidden=true;orb.hidden=false;orb.focus({preventScroll:true});}
  orb.onclick=open;q('.kr-fold').onclick=fold;
  el.addEventListener('keydown',e=>{if(e.key==='Escape')fold();});
  let seek,position=0,length=0;
  function update(){
    const {subtitles,muted,rate}=kuro.settings;
    const s=kuro.state;
    el.dataset.state=s;
    words.hidden=!subtitles && s!=='error' && !muted;
    loading.hidden=s!=='loading';
    if(!loading.hidden) bar.removeAttribute('value');
    pause.disabled=!['speaking','paused'].includes(s);
    pause.textContent=s==='paused'?t('Resume','继续'):t('Pause','暂停');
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
  kuro.on('state',update);kuro.on('settings',update);
  kuro.on('progress',(n,total)=>{bar.max=total;bar.value=n;});
  kuro.on('subtitle',(text,i)=>{words.textContent=text;position=i;update();});
  update();
  return dock={open,fold,extra,words,el,
    navigation(fn,count){seek=fn;length=count;update();},
    async speak(text,options={}) {
      open();extra.replaceChildren();seek=null;words.textContent=text;
      const out=await kuro.say(text,{lang:zh?'zh':'en',...options});
      if(out.status==='blocked') words.textContent=t('Click again to allow audio.','请再点一次以播放声音。');
      return out;
    },
  };
}
