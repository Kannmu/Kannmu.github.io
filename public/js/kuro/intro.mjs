// Only this small interaction adapter is loaded before activation.
const button=document.querySelector('[data-kuro-intro]');
const zh=document.documentElement.lang.startsWith('zh');
const t=(en,cn)=>zh?cn:en;
const about=button.dataset.kuroIntro==='about';
const chapters=zh?[
  ['Kuro','我是 Kuro。你在文章旁边看到的蓝发头像，就是我。我可以读中文文章，也会在一些工具和游戏里介绍操作。'],
  ['涵无','涵无是这个网站的作者。我是他放在这里的数字向导。这一页记录了他的研究、论文和近况。'],
  ['网站','你可以在文章目录里选一篇来听，也可以打开工具，处理图片、文字和声音。要让我念你写的文字，请打开下面的链接。'],
]:[
  ['Kuro','I’m Kuro, the blue-haired guide on this site. I read articles in Mandarin and explain how to use a few of the tools and games.'],
  ['Kannmu','Kannmu built this site. I’m his digital guide. This page lists his research, publications and recent work.'],
  ['Site','You can read articles or use the tools to work with pictures, text and sound. Follow the link below to hear me read your words.'],
];
let visits=0;
try {visits=Number(localStorage.getItem('kuro:visits'))||0;} catch { /* optional */ }
button.onclick=async()=>{
  try {
    const {getDock}=await import('./dock.mjs');
    const dock=getDock();
    const link=document.createElement('a');
    if(about) {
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
      const [path,name]=[['archive',t('Articles','文章')],['tools',t('Tools','工具')],['games',t('Games','游戏')]][visits%3];
      dock.speak(t(`${greeting}, I’m Kuro. Take a look at ${name}.`,`${greeting}，我是 Kuro。可以从${name}开始逛。`));
      link.href=(zh?'/zh/':'/')+path+'/';link.textContent=name;dock.extra.append(link);
      try {localStorage.setItem('kuro:visits',String(++visits));} catch { /* optional */ }
    }
  } catch {button.disabled=true;}
};
