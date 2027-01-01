import { inView, quiet } from './presence.mjs';

const button=document.querySelector('[data-kuro-intro]');
const zh=document.documentElement.lang.startsWith('zh');
const t=(en,cn)=>zh?cn:en;
const about=button.dataset.kuroIntro==='about';
const chapters=zh?[
  ['Kuro','我是 Kuro。我会读中文文章，也能讲解工具和游戏。'],
  ['涵无','涵无做了这个网站，也让我在这里当向导。这一页是他的研究和近况。'],
  ['网站','你可以选篇文章来听，也可以写一句话让我读。'],
]:[
  ['Kuro','I’m Kuro. I read articles in Mandarin and explain tools and games.'],
  ['Kannmu','Kannmu built this site and made me its guide. Here you’ll find his latest research.'],
  ['Site','Pick an article to listen to, or write a line for me to read.'],
];
const place=button.dataset.kuroIntro;
const shell=button.closest('.kr-presence');
const help=button.closest('details');
const busy=()=>['speaking','paused','loading'].includes(window.kannmuKuro?.state);
let visits=0;
try {visits=Math.max(0,parseInt(localStorage.getItem('kuro:visits'),10)||0);} catch { /* optional */ }
const hour=new Date().getHours();
const key=place==='home'?`home${visits?3:hour<12?0:hour<18?1:2}${visits%3}`:place;

function chaptersPlayer(dock) {
  const link=document.createElement('a');
  link.textContent=t('Let Kuro speak','让 Kuro 说一句话');link.href='/tools/kuro/'+(zh?'zh/':'');
  function jump(start){
    dock.speak('',{parts:chapters.map(([,text])=>text),start});
    chapters.forEach(([name],i)=>{
      const tab=document.createElement('button');tab.textContent=name;tab.onclick=()=>jump(i);dock.extra.append(tab);
    });
    dock.extra.append(link);
  }
  jump(0);
}
const guideLine=()=>help?.querySelector(`.tool-guide-body [lang="${document.documentElement.lang}"] p,.game-guide-body p`);
let ticket=0,timer,greeting,activeCue,lastCue,lastTime=0,welcoming=false;
function shortLine(text,language) {
  const limit=language==='zh'?48:128;
  if([...text].length<=limit) return text;
  const start=[...text].slice(0,limit).join('');
  return start.match(/^.*[。！？.!?](?=\s|$|\p{Script=Han})/u)?.[0] ||
    (language==='en'?start.replace(/\s+\S*$/,''):start);
}
async function play(automatic,content,source) {
  if(automatic && (quiet() || !inView(button) || busy())) return;
  const id=++ticket;
  activeCue=source;
  welcoming=automatic && !source;
  try {
    const [{getDock},{guides}]=await Promise.all([import('./dock.mjs'),import('./guides.mjs')]);
    if(ticket!==id || (automatic && (quiet() || !inView(button) || busy()))) return;
    const dock=getDock(shell);
    if(!automatic && window.kannmuKuro.settings.muted) window.kannmuKuro.configure({muted:false});
    if(!automatic && about) return chaptersPlayer(dock);
    const station=source?.dataset.station;
    const clip=station==='archive'?'articles':station||(source?null:key);
    const reference=help && (source||guideLine());
    const text=(guides[clip]?.[Number(zh)]||content||reference?.textContent||document.querySelector('#rd-title')?.textContent||'').trim();
    if(!text) return;
    const speechLang=(reference || zh) && /\p{Script=Han}/u.test(text)?'zh':'en';
    reference?.setAttribute('data-kr-line','');
    const result=await dock.speak(shortLine(text,speechLang),{lang:speechLang,automatic,preview:true,clip})
      .finally(()=>reference?.removeAttribute('data-kr-line'));
    if(id!==ticket) return;
    activeCue=null;
    if(result.status==='completed' && place==='home' && !source) {
      try {localStorage.setItem('kuro:visits',String(visits+1));} catch { /* optional */ }
    }
  } catch { /* The static page and manual retry remain usable. */ }
  finally {if(id===ticket) welcoming=false;}
}
function stop() {
  clearTimeout(timer);clearTimeout(greeting);ticket++;activeCue=null;welcoming=false;
  if(shell.hasAttribute('data-preview') && busy()) window.kannmuKuro.stop();
}
button.onclick=()=>{
  if(busy() && !window.kannmuKuro.silent) {window.kannmuKuro.stop();return;}
  stop();play(false);
};
// A deliberate dwell, not a stream of requests as the cursor crosses a grid.
// Only authored labels are eligible. Never read input values or search results.
const targets='.station,.toolbox-open,.toolbox-group-head,.tool-guide-body li,.game-guide-body li,.rd-prose h2,.pf-views [data-view]';
function enter(event) {
  if(event.type==='pointerover' && event.pointerType!=='mouse') return;
  const target=event.target.closest(targets);
  if(!target || target.contains(event.relatedTarget) || target.closest('[contenteditable]')) return;
  if(!inView(button)) return;
  if(!busy() || shell.hasAttribute('data-preview')) {
    const rect=target.getBoundingClientRect(),face=button.getBoundingClientRect();
    const dx=rect.left+rect.width/2-face.left-face.width/2;
    shell.style.setProperty('--kr-turn',`${Math.max(-2.5,Math.min(2.5,dx/100))}deg`);
  }
  if(event.type==='focusin' && !target.matches(':focus-visible')) return;
  if(help && !help.contains(target)) return;
  clearTimeout(timer);
  const name=target.querySelector('h2,h3')?.textContent||target.textContent.trim();
  timer=setTimeout(()=>{
    if(!inView(button) || quiet() || (lastCue===name && Date.now()-lastTime<8000)) return;
    // A deliberate choice can replace a greeting, never a manual reading.
    if(welcoming && shell.hasAttribute('data-preview')) stop();
    if(busy()) return;
    lastCue=name;lastTime=Date.now();
    play(true,name,target);
  },750);
}
function leave(event) {
  const target=event.target.closest(targets);
  if(!target || target.contains(event.relatedTarget)) return;
  clearTimeout(timer);
  shell.style.removeProperty('--kr-turn');
  if(activeCue===target) stop();
}
for(const type of ['pointerover','focusin']) document.addEventListener(type,enter);
for(const type of ['pointerout','focusout']) document.addEventListener(type,leave);
window.addEventListener('uisoundchange',()=>{if(quiet()) stop();});
document.addEventListener('visibilitychange',()=>{if(document.hidden) stop();});
function greet() {
  if(document.prerendering) return document.addEventListener('prerenderingchange',greet,{once:true});
  if(document.hidden) return document.addEventListener('visibilitychange',greet,{once:true});
  if(help && !help.open) return;
  clearTimeout(greeting);
  greeting=setTimeout(()=>play(true),220);
}
function onGuide(){
  if(!help.open) return stop();
  // Some tools put Quick start below the work area. Keep the guide above
  // the fixed navigation when it opens near the bottom of a small screen.
  const rect=button.getBoundingClientRect();
  if(rect.bottom>innerHeight-80 && rect.top<innerHeight) help.scrollIntoView({block:'center'});
  greet();
}
if(help) {help.addEventListener('toggle',onGuide);onGuide();}
else greet();
