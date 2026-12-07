import {$,msg,t,num,siteMount} from './i18n.js';
const shared=siteMount?import('../../../tools/shared/runtime.js').catch(()=>null):Promise.resolve(null);

// A right-hand drawer: the native horizontal snap stops are reversed from a left drawer.
function drawer(change) {
 const el=$('inspector'), scroller=el.querySelector('.drawer-scroll'),sheet=el.querySelector('.sheet'),trigger=$('inspect-open');
 let armed=false,sequence=0,tab='signals';
 const buttons=[...el.querySelectorAll('[role=tab]')];
 function choose(name,focus=false){
   tab=name; for(const b of buttons){const on=b.id==='tab-'+name; b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1;$(b.getAttribute('aria-controls')).hidden=!on; if(on&&focus)b.focus();} change(tab);
 }
 for(const [i,b] of buttons.entries()){
   b.addEventListener('click',()=>choose(b.id.slice(4)));
   b.addEventListener('keydown',e=>{ const ix={ArrowLeft:(i+3)%4,ArrowRight:(i+1)%4,Home:0,End:3}[e.key]; if(ix!==undefined){e.preventDefault();choose(buttons[ix].id.slice(4),true)} });
 }
 const observe=new IntersectionObserver(entries=>{const r=entries.at(-1).intersectionRatio;if(!el.open)return;if(r>.15)armed=true;else if(armed && r<.002)el.close();},{root:el,threshold:[.002,.16,.99]}); observe.observe(sheet);
 async function open(name=tab){
   if(el.open){choose(name);return;} const id=++sequence;armed=false;el.showModal();trigger.setAttribute('aria-expanded','true');choose(name);
   if(!CSS.supports('scroll-initial-target','nearest')){scroller.scrollTo({left:0,behavior:'instant'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));}
   if(id===sequence && el.open) scroller.scrollTo({left:scroller.scrollWidth,behavior:'auto'});
 }
 function close(){if(!el.open)return; ++sequence;if(!armed||scroller.scrollLeft<1){el.close();return;}scroller.scrollTo({left:0,behavior:'auto'});}
 trigger.addEventListener('click',()=>open());$('inspect-close').addEventListener('click',close);
 el.addEventListener('click',e=>{if(!sheet.contains(e.target))close()});
 el.addEventListener('cancel',e=>{if(e.cancelable){e.preventDefault();close()}});
 el.addEventListener('close',()=>{armed=false;trigger.setAttribute('aria-expanded','false');change(null);trigger.focus()});
 if(!CSS.supports('animation-timeline:scroll()')) scroller.addEventListener('scroll',()=>el.style.setProperty('--shade',Math.min(1,scroller.scrollLeft/sheet.offsetWidth)),{passive:true});
 return {open,close,get tab(){return el.open?tab:null}};
}
const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
function pairs(host,values){ host.replaceChildren(...values.map(([key,val])=>{const row=el('div','');row.append(el('dt',key),el('dd',val));return row;})); }
const palette={wall:'#434a45',void:'#cbd2d0',ramp:'#b59968',cone:'#5a9692',walked:'#a96137',shortest:'#5279a0'};
function plan(info,config,floorSelect){
 const {world,pose,path=[],trajectory=[]}=info;if(!world||!pose)return;
 const floorCount=world.floors, follow=pose.floor??Math.round(pose.y/world.floorHeight);
 if(floorSelect.options.length!==floorCount+1) floorSelect.replaceChildren(new Option(msg('follow'),'auto'),...Array.from({length:floorCount},(_,i)=>new Option(`${i+1}`,`${i}`)));
 const floor=floorSelect.value==='auto'?follow:Number(floorSelect.value), c=$('map'), g=c.getContext('2d');
 const {width:w,depth:h,unit,originX:ox=0,originZ:oz=0,floorHeight:fh}=world;
 const scale=Math.min((c.width-44)/(w*unit),(c.height-44)/(h*unit)),x0=(c.width-w*unit*scale)/2,z0=(c.height-h*unit*scale)/2;
 const X=x=>x0+(x-ox)*scale,Y=z=>z0+(z-oz)*scale,s=unit*scale;
 g.fillStyle='#f0f0e9';g.fillRect(0,0,c.width,c.height);
 for(const cell of world.cells){if(cell.f!==floor)continue;const x=x0+cell.x*s,y=z0+cell.z*s;
   const voidLike=['void','skybridge','lightwell'].includes(cell.kind);
   g.fillStyle=voidLike?palette.void:cell.kind?.includes('ramp')?'#e1cfac':'#f8f8f1';g.fillRect(x,y,s,s);
   g.strokeStyle='#e2e4da';g.lineWidth=.65;g.strokeRect(x,y,s,s);
   if(cell.kind?.includes('ramp')){g.strokeStyle=palette.ramp;g.lineWidth=1;for(let i=1;i<5;i++){g.beginPath();g.moveTo(x+i*s/5,y+s*.2);g.lineTo(x+i*s/5,y+s*.8);g.stroke();}}
 }
 // Intersect the actual baked building with this storey's plan cut. Thin piers,
 // parapets, bridge decks and holes are not represented by module sockets alone.
 for(const b of info.scene.walkables){if(!b.walkable || b.floor!==floor || !Number.isFinite(b.y))continue;
   const cx=Math.floor(((b.minX+b.maxX)/2-ox)/unit),cz=Math.floor(((b.minZ+b.maxZ)/2-oz)/unit);
   const cell=world.cells[(floor*h+cz)*w+cx];if(!['skybridge','lightwell'].includes(cell?.kind))continue;
   g.fillStyle='#f8f8f1';g.fillRect(X(b.minX),Y(b.minZ),(b.maxX-b.minX)*scale,(b.maxZ-b.minZ)*scale);
 }
 const cut=floor*fh+.70;g.fillStyle=palette.wall;
 for(const b of info.scene.colliders){if(b.walkable||b.minY>cut||b.maxY<cut)continue;g.fillRect(X(b.minX),Y(b.minZ),Math.max(1,(b.maxX-b.minX)*scale),Math.max(1,(b.maxZ-b.minZ)*scale));}
 g.save();g.beginPath();g.rect(x0,z0,w*s,h*s);g.clip();
 const level=p=>p.floor??Math.round(p.y/fh); const stroke=(points,color,dash)=>{g.beginPath();let pen=false;for(const p of points){if(level(p)!==floor){pen=false;continue;}if(p.breakBefore)pen=false;if(pen)g.lineTo(X(p.x),Y(p.z));else g.moveTo(X(p.x),Y(p.z));pen=true;}g.strokeStyle=color;g.lineWidth=3;g.setLineDash(dash);g.stroke();g.setLineDash([]);};
 stroke(path,palette.shortest,[7,5]); stroke(trajectory,palette.walked,[]);
 if(follow===floor){const a=pose.yaw*Math.PI/180-Math.PI/2, half=Math.atan(Math.tan((config.fov??70)*Math.PI/360)*$('view').clientWidth/$('view').clientHeight),x=X(pose.x),y=Y(pose.z);g.beginPath();g.moveTo(x,y);g.arc(x,y,s*.78,a-half,a+half);g.closePath();g.fillStyle='#5a96925a';g.fill();g.strokeStyle=palette.cone;g.lineWidth=1.6;g.stroke();g.beginPath();g.arc(x,y,4.2,0,Math.PI*2);g.fillStyle='#254d47';g.fill();}
 g.restore();$('map-caption').textContent=t(`Floor ${floor+1} of ${floorCount} • ${w} × ${h} cells`,`第 ${floor+1} / ${floorCount} 层，${w} × ${h} 单元`);
}
function graph(history){
 const c=$('curve'),g=c.getContext('2d'), style=getComputedStyle(c),ink=style.getPropertyValue('--kt-accent').trim()||'#35543e';g.clearRect(0,0,c.width,c.height);
 if(!history.length){$('curve-caption').textContent=msg('initial');return;}
 const values=history.slice(-160),min=Math.min(0,...values),max=Math.max(.00001,...values),Y=v=>c.height-12-(c.height-26)*(v-min)/(max-min);
 g.strokeStyle='#aab3a4';g.lineWidth=1;g.beginPath();g.moveTo(6,Y(0));g.lineTo(c.width-6,Y(0));g.stroke();
 g.strokeStyle=ink;g.lineWidth=3;g.beginPath();values.forEach((v,i)=>{const x=8+i*(c.width-16)/Math.max(1,values.length-1);i?g.lineTo(x,Y(v)):g.moveTo(x,Y(v));});g.stroke();if(values.length===1){g.fillStyle=ink;g.fillRect(6,Y(values[0])-2,4,4)}
 $('curve-caption').textContent=t(`Last ${values.length} steps · min ${num(Math.min(...values),3)} / max ${num(Math.max(...values),3)}`,`最近 ${values.length} 步，最小 ${num(Math.min(...values),3)} / 最大 ${num(Math.max(...values),3)}`);
}
function signals(result,history){
 const s=result.telemetry,k=s.kinematics||{},n=s.navigation||{},x=s.exploration||{};
 pairs($('signals'),[[msg('step'),num(s.step_index,0)],[msg('reward'),num(result.reward,3)],[msg('distance'),num(n.geodesic_dist_m)+' m'],[msg('path'),num(k.path_length_m)+' m'],[msg('coverage'),num(x.unique_cells,0)],[t('Collision','碰撞'),k.collided?t('Yes','是'):t('No','否')]]);graph(history);
 pairs($('breakdown'),Object.entries(s.reward_breakdown||{}).map(([k,v])=>[k,num(v,4)]));
 $('atomic').textContent=JSON.stringify({kinematics:k,navigation:n,perception:s.perception,exploration:x,subgoals:s.subgoals,events:s.events},null,2);
 const assertions=s.verification?.assertions??s.verification;
 if(Array.isArray(assertions) && assertions.length){const list=el('ul','');for(const a of assertions){const row=el('li',''),info=el('details','');info.append(el('summary',`${a.passed?msg('pass'):msg('fail')} — ${a.id}`),el('pre',JSON.stringify({value:a.value,target:a.target,error:a.error,tolerance:a.tolerance,score_0_1:a.score_0_1},null,2)));row.append(info);list.append(row);}$('assertions').replaceChildren(list);}
 else $('assertions').textContent=assertions?JSON.stringify(assertions,null,2):msg('pending');
}
function snippet(kind,cfg){
 const json=JSON.stringify(cfg,null,2),url=new URL('../runner.html',import.meta.url).href;
 if(kind==='config')return json;
 if(kind==='runner')return `// ${url}\nconst gym = window.WFCSpatialGym;\nconst initial = gym.reset(${json});\nconsole.log(initial.observation);\nconst frame = gym.step({type: 'ACT', forward: 1});`;
 return `import json\nfrom wfc_spatial_gym import WFCSpatialGym\n\nconfig = json.loads(${JSON.stringify(JSON.stringify(cfg))})\nwith WFCSpatialGym(${JSON.stringify(url)}, config=config) as gym:\n    observation, info = gym.reset()\n    print(observation['task_prompt'])`;
}
async function download(data,ext){const type=ext==='jsonl'?'application/x-ndjson':'application/json',name='wfc-spatial-trace.'+ext,libs=await shared;
 if(libs)return libs.downloadFile(data,name,type);
 const href=URL.createObjectURL(new Blob([data],{type})),a=Object.assign(document.createElement('a'),{href,download:name});a.click();setTimeout(()=>URL.revokeObjectURL(href),1500);
}
export function inspector({api,env,getFrame,getHistory,onDrawer,onReplay,error}){
 let source=null,original=null,cursor=0,playing=0,own=0;
 function display(){const f=getFrame(),tab=panel.tab;if(!tab||!f)return;
   if(tab==='map')plan(env.inspect(),env.config,$('map-floor'));
   if(tab==='signals')signals(f,source?source.steps.slice(Math.max(0,cursor-160),cursor).map(s=>s.reward):getHistory());
   if(tab==='sensors'){try{env.render($('preview'),$('sensor').value);$('sensor-caption').textContent=`${$('sensor').selectedOptions[0].textContent} · ${$('preview').width} × ${$('preview').height}`;}catch(e){$('sensor-caption').textContent=msg('graphics');}}
   if(tab==='api'){const {seed,task,complexity,sensors,reward,budget}=env.config;$('config').textContent=JSON.stringify({seed,task,complexity,sensors,reward},null,2);$('run-budget').textContent=t(`Step budget: ${budget}`,`步数预算：${budget}`);}
 }
 const panel=drawer(tab=>{onDrawer(tab);if(!tab)pause();display()});
 $('map-key').append(...Object.keys(palette).map(k=>{const li=el('li',msg(k));li.style.setProperty('--swatch',palette[k]);return li;}));
 $('map-floor').addEventListener('change',display);$('sensor').addEventListener('change',display);
 const status=(s,bad=false)=>{$('api-status').textContent=s;$('api-status').classList.toggle('status-bad',bad)};
 const field=$('manual-copy');
 for(const b of document.querySelectorAll('[data-copy]'))b.onclick=async()=>{const text=snippet(b.dataset.copy,env.config),helper=await shared;
   try{if(helper)await helper.copyText(text);else await navigator.clipboard.writeText(text);field.hidden=true;status(msg('copyOk'));}catch{field.value=text;field.hidden=false;if(document.activeElement===b){field.focus();field.select();}status(msg('manual'));}
 };
 for(const ext of ['json','jsonl'])$('export-'+ext).onclick=()=>{try{download(api.exportTrace(ext),ext)}catch(e){status(e.message,true)}};
 function pause(){clearInterval(playing);playing=0;$('play').textContent=msg('play')}
 function ownCall(fn){own++;try{return fn()}finally{own--}}
 function seek(i){if(!source)return;cursor=Math.max(0,Math.min(source.steps.length,i));ownCall(()=>api.replay(source,cursor,{observe:false}));$('scrub').value=String(cursor);$('cursor').textContent=`${cursor} / ${source.steps.length}`;$('takeover').disabled=!!(getFrame()?.terminated||getFrame()?.truncated);display();}
 function start(trace){const checked=api.verifyTrace(trace);if(!checked?.ok)throw Error(JSON.stringify(checked));const live=original??api.exportTrace();
   pause();source=trace;original=live;onReplay(true);$('playback').hidden=false;$('scrub').max=String(trace.steps.length);seek(0);status(msg('traceOk'));
 }
 function finish(restore){pause();const backup=original,priorRewards=source?.steps.slice(Math.max(0,cursor-160),cursor).map(s=>s.reward);source=original=null;$('playback').hidden=true;onReplay(false,priorRewards);if(restore&&backup)ownCall(()=>api.replay(backup,backup.steps.length,{observe:false}));display();}
 $('review').onclick=()=>{try{start(api.exportTrace())}catch(e){status(e.message,true)}};
 $('trace-file').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>128*1024*1024)throw Error(t('Trace exceeds 128 MiB.','轨迹超过 128 MiB。'));const {parseTrace}=await import('../gym/env.js');start(parseTrace(await file.text()))}catch(err){status(err.message,true)}finally{e.target.value=''}};
 $('scrub').oninput=e=>{pause();try{seek(+e.target.value)}catch(err){status(err.message,true)}};
 $('play').onclick=()=>{if(playing)return pause();if(!source?.steps.length)return;if(cursor===source.steps.length)seek(0);$('play').textContent=msg('pause');playing=setInterval(()=>{try{if(cursor>=source.steps.length)return pause();const a=source.steps[cursor].action;ownCall(()=>api.step(a,{observe:false,realtime:a.type==='VELOCITY'}));cursor++;$('scrub').value=cursor;$('cursor').textContent=`${cursor} / ${source.steps.length}`;$('takeover').disabled=!!(getFrame()?.terminated||getFrame()?.truncated);display()}catch(e){pause();status(e.message,true)}},90)};
 $('takeover').onclick=()=>{finish(false);panel.close()};$('exit-replay').onclick=()=>{try{finish(true)}catch(e){status(e.message,true)}};
 return {open:panel.open,display,external(){if(source&&!own)finish(false)},get active(){return !!panel.tab}};
}
