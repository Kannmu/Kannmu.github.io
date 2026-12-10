import {$,zh,t,msg,num,localize} from './i18n.js';
import {controls} from './controls.js';
import {inspector} from './inspector.js';

// The localized route supplies only metadata and a base URL. The two routes
// mount the exact same markup and runtime, even on a plain HTTP file server.
async function mountShell(){
 if($('atelier'))return;
 const shell=new URL('../index.html',import.meta.url);
 shell.search=new URL(import.meta.url).search; // Fetch the DOM for the same published module graph.
 const response=await fetch(shell);if(!response.ok)throw Error(`HTTP ${response.status}`);
 const source=new DOMParser().parseFromString(await response.text(),'text/html');
 for (const id of ['atelier','inspector']) {
   const node = source.getElementById(id);
   if (!node) throw Error('Missing shared page structure');
   const copy = document.importNode(node, true);
   if (id === 'atelier') {
     // Move the already-bound shell controls into the shared toolbar.
     for (const controlId of ['siteSoundToggle', 'themeToggle']) {
       const control = $(controlId);
       const slot = copy.querySelector(`#${controlId}`);
       if (control && slot) {
         control.className = slot.className;
         slot.replaceWith(control);
       }
     }
   }
   document.body.append(copy);
 }
}
function showError(message){let output=$('problem');if(!output){output=document.createElement('p');output.id='problem';output.setAttribute('role','alert');document.body.append(output);}output.textContent=message;output.hidden=!message;}
const params=new URLSearchParams(location.search);
const seed=()=>String(crypto.getRandomValues(new Uint32Array(2)).reduce((a,v)=>(a<<32n)|BigInt(v),0n));
function start({installAPI}){
 const canvas=$('view'),{api,env}=installAPI();let frame=null,history=[],dirty=true,raf=0,drawerOpen=false,replay=false,broken=false,terminal=false;
 let startTime=0,endTime=0,walked=false,graphicsReason='',hudKey='',progressKey='',inspectorDue=0,lastDisplay=0,revision=0;
 let panel,human;
 const touch=matchMedia('(pointer:coarse)').matches;
 const enabled=()=>!!frame&&!terminal&&!broken&&!drawerOpen&&!replay;
 const hideIntro=()=>{walked=true;$('welcome').hidden=true;$('hud').hidden=false;};
 function request(){if(!raf && !document.hidden)raf=requestAnimationFrame(draw);}
 function draw(now){
   raf=0; if(!frame||document.hidden)return;
   if(dirty&&!broken){dirty=false;try{env.render(canvas,'rgb');}catch(e){broken=true;graphicsReason=e.message;$('welcome').hidden=true;human.clear(true);showError(msg('graphics'));console.warn('WFC-Spatial:',graphicsReason);}}
   if(panel?.active){if(now-lastDisplay>=80){lastDisplay=now;panel.display();}else if(!inspectorDue){inspectorDue=setTimeout(()=>{inspectorDue=0;request()},82-(now-lastDisplay));}}
 }
 function syncConfig(){const cfg=env.config;const radio=[...document.querySelectorAll('input[name=task]')].find(o=>o.value===cfg.task);if(radio)radio.checked=true;$('complexity').value=String(cfg.complexity);
   for(const r of document.querySelectorAll('input[name=level]'))r.checked=Number(r.value)===cfg.complexity;
   const link=new URL($('language').href);for(const k of ['seed','complexity','task'])link.searchParams.set(k,cfg[k]);$('language').href=link.href;
 }
 function resetUI(){history=[];hudKey=progressKey='';walked=false;terminal=false;startTime=performance.now();endTime=0;human.clear(true);syncConfig();showError(broken?msg('graphics'):'');}
 function syncHud(){
   const {observation:o,telemetry:s}=frame;const prompt=o.task_prompt??{};
   // The policy prompt includes the SUBMIT coordinate convention. A walker only
   // needs the current goal, not the agent's answer format or hidden location.
   const text=env.config.task==='relocalize'?(o.phase==='explore'?t('Walk through different rooms. Remember the way back to S.','走过几个不同的房间，记住返回 S 的路。'):t('You have been moved. Find your way back to S.','你被移到了别处。找到返回 S 的路。')):(zh?prompt.text_zh:prompt.text)||prompt.text||'';
   const done=s.subgoals?.completed??0,total=s.subgoals?.total??1,index=s.step_index??o.step_index??0,m=s.kinematics?.path_length_m??0;
   if(text!==hudKey){$('goal').textContent=text;hudKey=text;}
   const progress=`${done}/${total}`;if(progress!==progressKey){$('dots').replaceChildren(...Array.from({length:Math.min(16,total)},(_,i)=>{const dot=document.createElement('i');dot.className=i<done?'done':i===done?'current':'';return dot}));progressKey=progress;}
   $('meter').textContent=t(`${index} ${index===1?'step':'steps'} / ${num(m)} m`,`${index} 步 / ${num(m)} m`);$('hud').hidden=false;
   $('first-goal').textContent=text;$('instructions').textContent=msg(touch?'touchKeys':'keys');
   $('welcome').hidden=walked||replay||broken||terminal||drawerOpen;
   $('hud').hidden=!$('welcome').hidden||terminal&&!replay&&!drawerOpen;
   $('ending').hidden=!terminal||replay||drawerOpen;
   if(terminal){const success=total>0&&done>=total;
     $('end-title').textContent=msg(success?'success':frame.truncated?'budget':'ended');
     const ratio=s.navigation?.spl;
     const elapsed=endTime&&startTime?Math.max(0,Math.round((endTime-startTime)/1000)):null;
     $('end-stats').textContent=t(`${num(elapsed,0)} s · ${num(m)} m walked · ${num(Number.isFinite(ratio)?ratio*100:null,0)}% path efficiency`,`${num(elapsed,0)} 秒，行走 ${num(m)} 米，路径效率 ${num(Number.isFinite(ratio)?ratio*100:null,0)}%`);
   }
 }
 function accept(type,result){
   if(!result?.observation)return;
   frame=result;revision++;
   if(type==='reset')resetUI();
   if(type==='load'||type==='replay'){if(!replay)history=api.exportTrace().steps.slice(-160).map(s=>s.reward);syncConfig();walked=true;}
   if(type==='step'){history.push(result.reward);if(history.length>160)history.shift();hideIntro();}
   terminal=!!(result.terminated||result.truncated);
   if(terminal){if(!endTime)endTime=performance.now();human.clear(true);}else endTime=0;
   syncHud();dirty=true;request();
 }
 human=controls({canvas,enabled,step:a=>{try{api.step(a,{observe:false,realtime:true})}catch(e){human.clear(true);showError(e.message)}},active:hideIntro,openInspector:()=>panel.open()});
 panel=inspector({api,env,getFrame:()=>frame,getHistory:()=>history,onDrawer(tab){drawerOpen=!!tab;human.clear(true);if(frame)syncHud();if(tab)request()},onReplay(value,priorRewards){replay=value;if(priorRewards)history=priorRewards;human.clear(true);if(frame)syncHud();},error:showError});
 api.subscribe(({type,result})=>{if(result?.observation){panel.external();accept(type,result)}});
 function reset(config){
   try{const before=revision,result=api.reset(config,{observe:false});if(before===revision)accept('reset',result);}
   catch(e){showError(`${msg('error')} ${e.message}`);}
 }
 const selectedTask=()=>document.querySelector('input[name=task]:checked').value;
 const configFromUI=()=>({...env.config,seed:String(env.config.seed),task:selectedTask(),complexity:+$('complexity').value});
 for(const r of document.querySelectorAll('input[name=task]'))r.addEventListener('change',()=>reset(configFromUI()));
 for(const r of document.querySelectorAll('input[name=level]'))r.addEventListener('change',()=>{$('complexity').value=r.value;reset(configFromUI())});
 $('complexity').onchange=()=>reset(configFromUI());$('new-world').onclick=()=>reset({...configFromUI(),seed:seed()});
 $('next').onclick=()=>{reset({...configFromUI(),complexity:Math.min(5,+$('complexity').value+1),seed:seed()});canvas.focus()};$('see-trace').onclick=()=>panel.open('map');
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();broken=true;human.clear(true);showError(msg('graphics'));if(frame)syncHud()});
 canvas.addEventListener('webglcontextrestored',()=>{env.releaseRenderer?.(canvas);broken=false;showError('');dirty=true;if(frame)syncHud();request()});
 const sizeObserver=new ResizeObserver(()=>{dirty=true;request()});sizeObserver.observe(canvas);
 window.addEventListener('resize',()=>{dirty=true;request()});document.addEventListener('visibilitychange',()=>{if(!document.hidden){dirty=true;request()}});
 const complexity=Number(params.get('complexity'))||2,task=params.get('task');reset({seed:params.get('seed')||'42',task:['find','return','relocalize'].includes(task)?task:'find',complexity:Math.max(1,Math.min(5,Math.round(complexity))),budget:36000});
 if(params.get('inspect')==='1')panel.open();
}
try{await mountShell();localize();start(await import('../gym/api.js'));}catch(e){showError(`${msg('error')} ${e.message}`);console.error(e);}
