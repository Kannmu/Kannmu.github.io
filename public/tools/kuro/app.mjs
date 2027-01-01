import { createCopyFeedback } from '../shared/copy-feedback.mjs';
import { downloadFile, syncToolLanguageLinks } from '../shared/runtime.js';
const $=id=>document.getElementById(id);
const t=(en,cn)=>document.documentElement.lang.startsWith('zh')?cn:en;
const line=$('line'), voice=$('voice'), status=$('report');
const feedback=createCopyFeedback({status,field:$('manual')});
const samples={
  en:['Hi, I’m Kuro. What are you working on today?','The last train has gone. The lights are still on.'],
  zh:['你好，我是 Kuro。今天想聊点什么？','末班车已经开走了，站台上的灯还亮着。'],
  ja:['こんにちは、Kuroです。','きょうは、いいてんきですね。'],
};
const link=()=>{
  const url=new URL(location.pathname,location.origin);
  url.hash=new URLSearchParams({lang:voice.value,text:line.value});return url;
};
function update() {
  feedback.reset();$('count').textContent=`${line.value.length} / 200`;
  $('speak').disabled=$('link').disabled=!line.value.trim();
  $('film').disabled=!exportJob && !line.value.trim();
  syncToolLanguageLinks(link());
}
let example=0;
function load() {
  const params=new URLSearchParams(location.hash.slice(1));
  if(Object.hasOwn(samples,params.get('lang'))) voice.value=params.get('lang');
  line.value=(params.get('text')??samples[voice.value][0]).slice(0,200);
  update();
}
line.oninput=update;
voice.onchange=()=>{
  if(Object.values(samples).flat().includes(line.value)) line.value=samples[voice.value][0];
  update();
};
$('example').onclick=()=>{line.value=samples[voice.value][++example%2];update();line.focus();};
$('link').onclick=()=>feedback.copy(link().href,{button:$('link')});
let dock;
async function player() {
  const {getDock}=await import('../../js/kuro/dock.mjs');
  dock??=getDock($('kuro-stage'));
  return window.kannmuKuro;
}
$('speak').onclick=async()=>{
  feedback.reset();
  try {
    await player();
    // On short screens the keyboard or a scroll to the buttons can crop the portrait.
    if($('kuro-stage').getBoundingClientRect().top<0) $('kuro-stage').scrollIntoView({block:'start'});
    const result=await dock.speak(line.value.trim(),{lang:voice.value});
    if(['no_speech','error'].includes(result.status)) status.textContent=t('Check the language and text, then try again.','请检查所选语言和文字，再试一次。');
  } catch {status.textContent=t('Could not load the player. Try again.','播放器加载失败，请重试。');}
};
let exportJob;
$('film').onclick=async()=>{
  if(exportJob){exportJob.abort();return;}
  const button=$('film'), label=button.textContent;
  const signal=(exportJob=new AbortController()).signal;
  button.textContent=t('Cancel','取消');feedback.reset();status.textContent=t('Preparing video…','正在准备视频…');
  try {
    const kuro=await player();kuro.stop();
    const file=await kuro.film(line.value.trim(),{lang:voice.value,signal,authorize:dock.authorize,progress:(i,n)=>{status.textContent=t(`Frame ${i} of ${n}`,`正在绘制第 ${i} 帧，共 ${n} 帧`);}});
    signal.throwIfAborted();downloadFile(file,'Kuro.webm');status.textContent=t('Video ready.','视频已生成。');
  } catch(error) {
    status.textContent=signal.aborted||error.name==='AbortError'?'':t('Could not save video. Try a recent version of Chrome or Edge.','未能保存视频，请用新版 Chrome 或 Edge 重试。');
  } finally {exportJob=null;button.disabled=!line.value.trim();button.textContent=label;if(dock && window.kannmuKuro.state==='idle') window.kannmuKuro.stop();}
};
window.addEventListener('hashchange',load);load();
