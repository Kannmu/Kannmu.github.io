// Only this small interaction adapter is loaded before activation.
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
let visits=0;
try {visits=Number(localStorage.getItem('kuro:visits'))||0;} catch { /* optional */ }
button.onclick=async()=>{
  try {
    const {getDock}=await import('./dock.mjs');
    if(['loading','speaking','paused'].includes(window.kannmuKuro.state)) return window.kannmuKuro.stop();
    const dock=getDock();
    if(button.dataset.kuroIntro==='error') return dock.speak(button.querySelector('.kr-note').textContent);
    if(about) {
      const link=document.createElement('a');
      const {splitText}=await import('../tts/tts.mjs');
      const sections=chapters.map(([,text])=>zh?[...splitText(text)]:[text]);
      const say=i=>dock.speak('',{parts:sections.flat(),start:sections.slice(0,i).flat().length});
      function jump(start){
        say(start);
        chapters.forEach(([name],i)=>{
          const key=document.createElement('button');key.textContent=name;key.onclick=()=>jump(i);dock.extra.append(key);
        });
        dock.extra.append(link);
      }
      link.textContent=t('Let Kuro speak','让 Kuro 说一句话');link.href='/tools/kuro/'+(zh?'zh/':'');jump(0);
    } else {
      const hour=new Date().getHours();
      const greeting=visits?t('Welcome back','欢迎回来'):hour<12?t('Good morning','早上好'):hour<18?t('Good afternoon','下午好'):t('Good evening','晚上好');
      const name=[t('Articles','文章'),t('Tools','工具'),t('Games','游戏')][visits%3];
      dock.speak(t(`${greeting}, I’m Kuro. Take a look at ${name}.`,`${greeting}，我是 Kuro。可以从${name}开始逛。`));
      try {localStorage.setItem('kuro:visits',String(++visits));} catch { /* optional */ }
    }
  } catch {button.disabled=true;}
};
