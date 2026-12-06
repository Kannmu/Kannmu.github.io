import {TAU,wrap,delta,clamp,clean,split,library,filterPool,fresh,valid,geometry,atPointer,hashPack,hashRead,adjustBoundary} from './assets/core.mjs';
import {DT,trackFor,crossings,nextSpeed,restingAngle,buttonLaunch} from './assets/physics.mjs';
import {face,finishes,feedbackDevice} from './assets/instrument.mjs';
import { pageOf, registerWebMCP, schema } from '../../shared/webmcp.mjs';

const shortLabel = { type: 'string', minLength: 1, maxLength: 64 };
registerWebMCP({
  name: 'kannmu_dial_simulate_spin',
  description: 'Simulate where a Kannmu Dial spin stops for supplied choices, weights, starting angle and speed. Does not move the open wheel or read saved choices.',
  inputSchema: schema({
    choices: { type: 'array', minItems: 2, maxItems: 12, items: schema({ label: shortLabel, weight: { type: 'number', minimum: .001, maximum: 10000 } }) },
    angle: { type: 'number', minimum: -TAU, maximum: TAU, description: 'Starting wheel rotation in radians.' },
    speed: { type: 'number', minimum: -35, maximum: 35, description: 'Starting angular speed in radians per second.' },
  }, ['choices', 'speed']),
  outputSchema: schema({ selected: shortLabel, index: { type: 'integer', minimum: 0, maximum: 11 }, angle: { type: 'number' } }),
  execute({ choices, angle = 0, speed }) {
    const dial = valid({ v: 1, items: choices.map(({ label, weight }) => ({ n: label, w: weight })) });
    if (!dial) throw new TypeError('Give each choice a distinct, non-empty label.');
    const arcs = geometry(dial.items), stopped = restingAngle(trackFor(arcs), angle, speed), index = atPointer(arcs, stopped);
    return { selected: dial.items[index].n, index, angle: wrap(stopped) };
  },
});

function registerLibrary(scenes, doc) {
  registerWebMCP({
    name: 'kannmu_dial_list_choices',
    description: 'List built-in choices for one Kannmu Dial scenario in the current page language. Delivery tags may be combined; they do not apply to other scenarios.',
    inputSchema: schema({
      scene: { type: 'string', enum: scenes.map(({id}) => id), description: 'Built-in scenario ID.' },
      tags: { type: 'array', maxItems: 4, items: { type: 'string', enum: ['n', 'l', 'b', 's'] }, description: 'Delivery only: n not spicy, l light, b low cost, s with soup.' },
      limit: { type: 'integer', minimum: 1, maximum: 25 }, offset: { type: 'integer', minimum: 0 },
    }, ['scene']),
    outputSchema: schema({
      total: { type: 'integer' }, offset: { type: 'integer' }, limit: { type: 'integer' }, returned: { type: 'integer' }, nextOffset: { type: ['integer', 'null'] },
      rows: { type: 'array', maxItems: 25, items: { type: 'string', maxLength: 120 } },
    }),
    execute({ scene, tags = [], limit, offset }) {
      return pageOf(filterPool(scenes.find(s => s.id === scene), tags), { limit, offset });
    },
  }, { document: doc });
}

export async function mount({root,lang,storage,report,icon,createCopyFeedback}) {
  const zh=lang==='zh-CN', t=(en,cn)=>zh?cn:en;
  const scenes=library(zh?await import('./assets/zh.mjs'):await import('./assets/en.mjs'));
  const doc=root.ownerDocument, $=s=>root.querySelector(s), id=k=>$('#kd-'+k);
  const key='presets:'+lang, settings=storage.get('settings',{});
  const prefs={skin:Object.hasOwn(finishes,settings?.skin)?settings.skin:'chalk',sound:settings?.sound!==false,haptic:settings?.haptic!==false};
  const saved=storage.get(key,[]);let presets=(Array.isArray(saved)?saved:[]).slice(0,24).map(valid).filter(Boolean);
  const btn=(k,en,cn,extra='')=>`<button type="button" id="kd-${k}" ${extra}>${t(en,cn)}</button>`;
  root.innerHTML=`<div class="kd" data-skin="${prefs.skin}">
  <div class="kd-stage">
    <div class="kd-scenario"><label for="kd-scene" class="kt-visually-hidden">${t('Scenario','场景')}</label><select id="kd-scene"></select></div>
    <div class="kd-air"><div class="kd-wheel"><canvas id="kd-wheel" aria-label="${t('Weighted decision wheel; find the choices and odds in Mode.','加权转盘；可在模式中查阅选项与概率。')}" role="img"></canvas>${btn('spin','Spin','拨动','class="kd-hub"')}</div></div>
    <div class="kd-outcome"><div class="kd-readout" hidden><span id="kd-state"></span><strong id="kd-result"></strong></div>${btn('skip','Think again','再想想','hidden')}${btn('endweights','Finish adjusting','完成调整','hidden')}</div>
    <div class="kd-bar">${btn('draw','New batch','换一批')}${btn('editor','Word bag','编辑词袋')}${btn('mute','Mute','静音','aria-pressed="false"')}${btn('settings','Mode','模式')}</div>
  </div>
  <dialog class="kd-drawer" id="kd-settings-panel" aria-labelledby="kd-options-title"><div class="kd-heading"><h1 id="kd-options-title">${t('Mode and settings','模式与设置')}</h1><form method="dialog"><button autofocus>${t('Close','关闭')}</button></form></div>
    <label for="kd-mode">${t('Mode','模式')}</label><select id="kd-mode"><option value="pick">${t('Pick one','抽取一个')}</option><option value="knock">${t('Last one standing','淘汰赛')}</option></select>
    <label for="kd-skin">${t('Finish','机身配色')}</label><select id="kd-skin"><option value="chalk">${t('Ceramic sand','素陶米灰')}</option><option value="slate">${t('Mist slate','冷雾岩板')}</option><option value="graphite">${t('Matte space black','深空哑黑')}</option></select>
    <div class="kd-switches"><label for="kd-sound"><input id="kd-sound" type="checkbox">${t('Click sound','棘轮音效')}</label><label for="kd-haptic"><input id="kd-haptic" type="checkbox">${t('Haptics','触觉反馈')}</label></div>
    <div class="kd-tools">${btn('save','Saved wheels','我的词盘')}${btn('share','Share current wheel','分享当前盘面')}${btn('reset','Restore all','恢复全部','hidden')}</div>
    <p id="kd-copy-status" role="status"></p><textarea class="kt-field" id="kd-manual" readonly hidden aria-label="${t('Copy this wheel link','请复制此转盘链接')}"></textarea>
    <div class="kd-heading"><h2 id="kd-roster-title"></h2>${btn('weights','Adjust odds','调整权重','aria-pressed="false"')}</div><p id="kd-weight-hint" hidden>${t('Close this panel and drag a divider, or use − and + beside a choice.','关闭面板后拖动分割线，或直接用选项旁的减号、加号。')}</p><ol role="list" id="kd-list"></ol>
    <details id="kd-history" hidden><summary>${t('Eliminated','已淘汰')}</summary><ol id="kd-out"></ol></details></dialog>
  <dialog class="kd-drawer" id="kd-dialog" aria-labelledby="kd-edit-title"><div class="kd-heading"><h1 id="kd-edit-title">${t('Edit choices','编辑选项')}</h1><form method="dialog"><button autofocus>${t('Close','关闭')}</button></form></div>
  <label for="kd-source">${t('Word bank','场景词库')}</label><select id="kd-source"></select><div id="kd-tags" class="kd-tags"></div>
  <div class="kd-heading kd-cap"><label for="kd-cap">${t('Draw size','抽取数量')}</label><select id="kd-cap"></select>${btn('sample','Draw choices','抽取选项')}</div>
  <details id="kd-bank" open><summary>${t('Handpick from the bank','手动挑选词条')} <span id="kd-bank-count"></span></summary><div id="kd-pool" class="kd-chips"></div>${btn('more','Show more','更多词条','hidden')}</details>
  <div class="kd-heading"><label for="kd-paste">${t('Your choices','自定义词条')}</label>${btn('clear','Clear','清空')}</div><p id="kd-paste-hint">${t('Paste a list here or anywhere on the wheel. Use commas or new lines. Long lists become a word bag.','可在此处或转盘上直接粘贴，用换行、逗号或顿号分隔。长名单将成为可反复抽取的词袋。')}</p><textarea id="kd-paste" rows="7" aria-describedby="kd-paste-hint kd-error" maxlength="200000"></textarea>
  <p id="kd-error" role="status"></p><div class="kd-actions"><span id="kd-count"></span>${btn('apply','Use these choices','使用这些选项','class="kd-power"')}</div></dialog>
  <dialog class="kd-save" id="kd-archive" aria-labelledby="kd-save-title"><div class="kd-heading"><h1 id="kd-save-title">${t('Saved wheels','我的词盘')}</h1><form method="dialog"><button>${t('Close','关闭')}</button></form></div><label for="kd-name">${t('Wheel name','词盘名称')}</label><input id="kd-name" maxlength="64" autofocus><div class="kd-actions">${btn('store','Save current wheel','保存当前词盘','class="kd-power"')}</div><p id="kd-store-msg" role="status"></p><div id="kd-shelf"></div></dialog>
  </div>`;
  const el=(tag,text)=>{const a=doc.createElement(tag);if(text!=null)a.textContent=text;return a;};
  const option=(select,value,text)=>{const o=el('option',text);o.value=value;select.append(o);};
  const on=(k,event,f)=>id(k).addEventListener(event,f), click=(k,f)=>on(k,'click',f), text=(k,s)=>id(k).textContent=s;
  const sceneBy=k=>scenes.find(s=>s.id===k), body=$('.kd'), canvas=id('wheel'), renderer=face(canvas), audio=feedbackDevice(()=>prefs);
  const copy=createCopyFeedback({field:id('manual'),status:id('copy-status')});
  const tagNames={n:t('Not spicy','不辣'),l:t('Light','清淡'),b:t('$20 or less','20元内'),s:t('With soup','有汤')};
  for(const s of scenes){for(const k of ['source','scene'])option(id(k),s.id,s.title);}
  option(id('scene'),'custom',t('Custom wheel','自定义词盘'));
  for(let n=2;n<=12;n++)option(id('cap'),String(n),String(n));
  for(const [code,label] of Object.entries(tagNames)){const l=el('label'),i=el('input');i.type='checkbox';i.value=code;i.id='kd-tag-'+code;l.htmlFor=i.id;l.append(i,doc.createTextNode(label));id('tags').append(l);}
  for(const [k,ico] of [['draw','refresh-cw'],['editor','pen-line'],['settings','layout-grid'],['share','link']])id(k).prepend(icon(ico));
  const soundGlyph=doc.createElementNS('http://www.w3.org/2000/svg','svg');soundGlyph.setAttribute('viewBox','0 0 24 24');soundGlyph.setAttribute('aria-hidden','true');soundGlyph.innerHTML='<path d="M4 10h4l5-4v12l-5-4H4z"/><path class="kd-wave" d="M16 9q4 3 0 6m3-9q6 6 0 12"/><path class="kd-silent" d="m17 10 5 5m0-5-5 5"/>';id('mute').prepend(soundGlyph);
  function syncMute(){id('mute').setAttribute('aria-pressed',String(!prefs.sound));id('mute').disabled=!audio.soundSupported;id('sound').checked=prefs.sound&&audio.soundSupported;}
  syncMute();click('mute',()=>{prefs.sound=!prefs.sound;syncMute();storage.set('settings',prefs);if(prefs.sound)audio.unlock();});click('settings',()=>id('settings-panel').showModal());
  id('skin').value=prefs.skin;id('sound').checked=prefs.sound && audio.soundSupported;id('haptic').checked=prefs.haptic && audio.hapticSupported;
  id('sound').disabled=!audio.soundSupported;id('haptic').disabled=!audio.hapticSupported;
  const clone=items=>items.map(i=>({...i}));
  let dial,items=[],arcs=[],track=[],angle=0,phase='idle',result=-1,editing=false,out=[],mode='pick',lastOut='',capacity=8,tags=[],gesture=null,frame=0,vel=0,carry=0,lastTime=0,pawl=0,spring=0,springVel=0,target=0;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  registerLibrary(scenes, doc);
  function pick(s,n,filters=[],avoid=[]){const pool=filterPool(s,filters);return ['people','coin','dice','yes'].includes(s.id)?pool.slice(0,n).map(n=>({n,w:1})):fresh(pool,n,avoid);}
  function fromScene(s,n=capacity,filters=[],avoid=[]){return {v:1,title:s.title,scene:s.id,items:pick(s,n,filters,avoid)};}
  function layout(){arcs=geometry(items);track=trackFor(arcs);renderer.update(arcs,prefs.skin);}
  function paint(){renderer.draw(angle,pawl,editing,result);}
  const active=()=>phase==='coast'||phase==='settle'||phase==='drag'||phase==='shrink';
  function roster(){const list=id('list');list.replaceChildren();arcs.forEach((a,i)=>{const li=el('li');li.classList.toggle('kd-picked',i===result);const num=el('span',String(i+1).padStart(2,'0'));num.className='kd-num';const name=el('span',a.n),pct=el('span',percent(a));pct.className='kd-odds';li.append(num,name,pct);
    if(editing){for(const [v,label] of [[-1,'−'],[1,'+']]){const b=el('button',label);b.type='button';b.dataset.row=i;b.dataset.step=v;b.setAttribute('aria-label',(v>0?t('Increase odds: ','增大权重：'):t('Decrease odds: ','减小权重：'))+a.n);li.append(b);}}
    list.append(li);});text('roster-title',`${t('Choices','盘上选项')} (${items.length})`);}
  const percent=a=>`${Number(((a.end-a.start)*100/TAU).toFixed(1))}%`;
  function controls(){const busy=active(),done=items.length===1;
    for(const k of ['scene','editor','draw','settings','mode','save','share','reset'])id(k).disabled=busy;
    id('draw').disabled=busy || (!sceneBy(dial.scene)&&!dial.bag) || ['coin','yes','dice','people'].includes(dial.scene);id('weights').disabled=busy||done||out.length>0;
    id('spin').disabled=busy||editing||done;id('spin').textContent=mode==='knock'?t('Round','淘汰'):t('Spin','拨动');id('spin').setAttribute('aria-label',mode==='knock'?t('Spin next knockout round','拨动淘汰赛下一轮'):t('Spin the dial','拨动转盘'));
    id('skip').hidden=mode!=='pick'||result<0||done||editing||busy;id('reset').hidden=!out.length;id('weight-hint').hidden=!editing;
    id('weights').setAttribute('aria-pressed',String(editing));text('weights',editing?t('Done','完成'):t('Adjust odds','调整权重'));
    id('endweights').hidden=!editing; $('.kd-readout').hidden=!(done||result>=0||lastOut);
    text('state',done?t('Last one standing','最后留下'):editing?t('Adjusting odds','调整权重中'):busy?t('Turning','转动中'):result>=0?t('Selected','本次选中'):lastOut?t('Eliminated','本轮淘汰'):t('Ready','准备就绪'));
    text('result',done?items[0].n:result>=0?items[result].n:busy?'—':lastOut||dial.title||t('Custom wheel','自定义词盘'));
    body.dataset.phase=busy?'turn':done||result>=0?'picked':'idle';id('history').hidden=!out.length;id('out').replaceChildren(...out.map(n=>el('li',n)));
  }
  function reset(newDial=dial){cancelAnimationFrame(frame);frame=0;gesture=null;phase='idle';result=-1;editing=false;out=[];lastOut='';dial=newDial;items=clone(dial.items);layout();angle=-arcs[0].mid;pawl=0;id('scene').value=sceneBy(dial.scene)?.id||'custom';copy.reset();controls();roster();paint();}
  function setAngle(a,ticks=true){const edges=ticks?crossings(track,angle,a):0;if(edges){pawl=Math.sign(edges)*clamp(.12+Math.abs(vel)*.01,.12,.33);audio.tick(vel);}angle=a;}
  function shrink(index,after){phase='shrink';controls();const original=clone(items),old=original[index].w,begin=performance.now();
    const commit=()=>{frame=0;lastOut=items[index].n;out.push(lastOut);items.splice(index,1);result=-1;phase='idle';layout();if(items.length===1)angle=-arcs[0].mid;controls();roster();paint();after();};
    if(reduce.matches||!renderer.available){commit();return;}
    function step(now){const u=clamp((now-begin)/240,0,1);if(u>=1){commit();return;}original[index].w=Math.max(.0000001,old*(1-u*u*(3-2*u)));renderer.update(geometry(original),prefs.skin);renderer.draw(angle,pawl,false,-1);frame=requestAnimationFrame(step);}frame=requestAnimationFrame(step);
  }
  function finish(){frame=0;phase='idle';angle=wrap(angle);pawl=0;result=atPointer(arcs,angle);audio.tick(0,true);
    if(mode==='knock'){shrink(result,()=>report(items.length===1?`${t('Winner: ','胜出：')}${items[0].n}`:`${t('Eliminated: ','本轮淘汰：')}${lastOut}`));return;}
    report(`${t('Selected: ','本次选中：')}${items[result].n}`);controls();roster();paint();
  }
  function settle(incoming){phase='settle';const a=arcs[atPointer(arcs,angle)],pos=wrap(-angle);
    // The pawl seats at this actual resting point, not at a fictitious uniform tooth.
    // Limit spring excursion in tiny slices so a locked label can never flip.
    const margin=Math.min((a.end-a.start)*.08,.002);target=angle+pos-clamp(pos,a.start+margin,a.end-margin);
    spring=angle-target;springVel=Math.sign(incoming||1)*Math.min(.5,Math.max(0,Math.min(pos-a.start,a.end-pos))*8);}
  function animate(now){carry+=Math.min(.075,Math.max(0,(now-lastTime)/1000));lastTime=now;while(carry>=DT){carry-=DT;pawl*=.83;
    if(phase==='coast'){const previous=vel;vel=nextSpeed(track,angle,vel);setAngle(angle+vel*DT);if(!vel)settle(previous);}
    else if(phase==='settle'){springVel+=(-270*spring-18*springVel)*DT;spring+=springVel*DT;angle=target+spring;pawl=springVel*.13;if(Math.abs(spring)<.0008&&Math.abs(springVel)<.013){angle=target;finish();return;}}}
    paint();frame=requestAnimationFrame(animate);
  }
  function start(speed=null){if((active()&&phase!=='drag')||editing||items.length<2)return;audio.unlock();copy.reset();result=-1;lastOut='';phase='coast';
    vel=speed==null?buttonLaunch(track,angle).speed:clamp(speed,-35,35);
    if(reduce.matches||!renderer.available){setAngle(restingAngle(track,angle,vel),false);finish();return;}
    controls();roster();lastTime=performance.now();carry=0;frame=requestAnimationFrame(animate);
  }
  function removeSpin(){if(active()||editing||result<0||items.length<2||mode!=='pick')return;shrink(result,()=>{if(items.length===1)report(`${t('Last one standing: ','最后留下：')}${items[0].n}`);else start();});}
  click('spin',()=>start());click('skip',removeSpin);click('reset',()=>{reset();report(t('All choices restored.','已恢复全部选项。'));});
  function changeWeight(i,amt){const d=adjustBoundary(items,i,amt);if(i===0)angle+=d;layout();dial.items=clone(items);paint();}
  function gesturePoint(e,rect){const x=(e.clientX-rect.left)/rect.width-.5,y=(e.clientY-rect.top)/rect.height-.5;return {a:Math.atan2(y,x)+Math.PI/2,r:Math.hypot(x,y)};}
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0||!e.isPrimary||gesture||active()||items.length<2)return;const rect=canvas.getBoundingClientRect(),p=gesturePoint(e,rect);if(p.r>.49)return;
    let boundary=-1;if(editing){if(p.r<.16)return;let best=.12;arcs.forEach((a,i)=>{const d=Math.abs(delta(p.a-angle-a.start));if(d<best){best=d;boundary=i;}});if(boundary<0)return;}
    gesture={id:e.pointerId,rect,last:p.a,time:e.timeStamp,v:0,dist:0,boundary,prevAngle:angle};canvas.setPointerCapture(e.pointerId);audio.unlock();});
  canvas.addEventListener('pointermove',e=>{const g=gesture;if(!g||g.id!==e.pointerId)return;const p=gesturePoint(e,g.rect),d=delta(p.a-g.last),dt=clamp((e.timeStamp-g.time)/1000,.003,.12);g.last=p.a;g.time=e.timeStamp;g.dist+=Math.abs(d);
    if(editing){changeWeight(g.boundary,d);for(let i=0;i<arcs.length;i++)id('list').children[i].querySelector('.kd-odds').textContent=percent(arcs[i]);}
    else{if(g.dist<.025)return;if(phase!=='drag'){phase='drag';result=-1;lastOut='';controls();roster();}vel=g.v=clamp(.45*g.v+.55*d/dt,-35,35);setAngle(angle+d);paint();}
  });
  const endGesture=(e,cancel)=>{const g=gesture;if(!g||g.id!==e.pointerId)return;gesture=null;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
    if(editing){report(t('Odds updated.','已调整权重。'));return;}
    if(cancel){if(phase==='drag'){phase='idle';angle=g.prevAngle;controls();paint();}return;}
    if(g.dist<=.025){start();return;}const v=g.v*Math.exp(-Math.max(0,e.timeStamp-g.time-45)/65);start(v);};
  canvas.addEventListener('pointerup',e=>endGesture(e,false));for(const ev of ['pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>endGesture(e,true));
  const readout=$('.kd-readout');let swipe=null;readout.addEventListener('pointerdown',e=>{if(e.button!==0||id('skip').hidden)return;swipe={id:e.pointerId,x:e.clientX,y:e.clientY};readout.setPointerCapture(e.pointerId);});readout.addEventListener('pointerup',e=>{if(swipe?.id!==e.pointerId)return;const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;swipe=null;if(dx< -42 && -dx>Math.abs(dy)*1.5)removeSpin();});readout.addEventListener('lostpointercapture',()=>swipe=null);
  const toggleWeights=()=>{editing=!editing;lastOut='';result=-1;controls();roster();paint();};click('weights',toggleWeights);click('endweights',toggleWeights);on('list','click',e=>{const b=e.target.closest('button[data-step]');if(!b||!editing)return;const i=+b.dataset.row,j=(i+1)%items.length;changeWeight(j,Number(b.dataset.step)*TAU*.025);for(let k=0;k<arcs.length;k++)id('list').children[k].querySelector('.kd-odds').textContent=percent(arcs[k]);report(`${items[i].n}: ${percent(arcs[i])}`);});
  on('mode','change',()=>{mode=id('mode').value;reset();});
  function resize(){renderer.resize();paint();}new ResizeObserver(resize).observe(canvas);window.addEventListener('resize',resize);
  for(const k of ['skin','sound','haptic'])on(k,'change',()=>{prefs[k]=k==='skin'?id(k).value:id(k).checked;body.dataset.skin=prefs.skin;storage.set('settings',prefs);if(k==='skin'){layout();paint();}else {syncMute();audio.unlock();}});
  const visibleNames=()=>items.map(i=>i.n);
  function quickDraw(){const s=sceneBy(dial.scene),avoid=visibleNames();if(dial.bag)reset({...dial,items:fresh(dial.bag,capacity,avoid)});else if(s)reset(fromScene(s,capacity,tags,avoid));report(t('New choices drawn.','已换一批选项。'));}
  click('draw',quickDraw);on('scene','change',()=>{const s=sceneBy(id('scene').value);if(!s){id('scene').value=sceneBy(dial.scene)?.id||'custom';openEditor(true);return;}tags=[];capacity=Math.min(8,s.entries.length);reset(fromScene(s,capacity));});
  // The bag controls are live; the separate text editor only commits on Apply or paste.
  let source,bankButtons=[],bankLimit=96,bagNotes='',bankPool=[];
  const tagInputs=()=>[...id('tags').querySelectorAll('input')];
  const bagTitle=t('Custom word bag','自定义词袋');
  const customSource=()=>({id:'bag',title:bagTitle,entries:(dial.bag||visibleNames()).map(name=>({name,tags:''}))});
  const currentSource=()=>sceneBy(id('source').value)||customSource();
  function draft(){const str=id('paste').value;return {values:split(str),tooLong:str.split(/[\r\n,，、]+/u).some(s=>Array.from(s.trim()).length>64)};}
  function draftCount(){const {values,tooLong}=draft(), bad=tooLong||values.length<2||values.length>4000;
    id('apply').disabled=bad;id('paste').setAttribute('aria-invalid',String(bad));text('count',String(values.length));text('error',tooLong?t('Shorten each choice to 64 characters.','请将每项缩短至 64 个字。'):values.length>4000?t('Use up to 4,000 different choices.','词袋最多可装 4000 个不同的选项。'):values.length<2?t('Add at least two different choices.','至少需要两个不同的选项。'):values.length>12?t('A first batch of 8 will go on the wheel.','先抽 8 项上盘，剩余选项留在词袋中。'):bagNotes);
    const selected=new Set(visibleNames());for(const b of bankButtons){const inWheel=selected.has(b.textContent);b.setAttribute('aria-pressed',String(inWheel));b.disabled=inWheel&&selected.size<=2;}}
  function put(names){id('paste').value=names.join('\n');draftCount();}
  function fillBank(){bankPool=filterPool(source,tags);text('bank-count',`(${bankPool.length})`);id('tags').hidden=source.id!=='delivery';bankButtons=bankPool.slice(0,bankLimit).map(n=>{const b=el('button',n);b.type='button';return b;});id('pool').replaceChildren(...bankButtons);id('more').hidden=bankLimit>=bankPool.length;id('sample').disabled=bankPool.length<2;
    for(const o of id('cap').options)o.disabled=+o.value>Math.min(bankPool.length,12);id('cap').value=String(Math.min(capacity,bankPool.length));draftCount();}
  function openEditor(empty=false){bagNotes='';bankLimit=96;source=dial.bag?customSource():(sceneBy(dial.scene)||scenes[0]);id('source').querySelector('[value="bag"]')?.remove();if(source.id==='bag')option(id('source'),'bag',bagTitle);id('source').value=source.id;tagInputs().forEach(i=>i.checked=tags.includes(i.value));id('bank').open=true;put(empty?[]:visibleNames());fillBank();id('dialog').showModal();if(empty)id('paste').focus();}
  function useSource(next){const custom=source.id==='bag';reset({v:1,title:source.title,scene:custom?'':source.id,items:next,...(custom?{bag:source.entries.map(e=>e.name)}:{})});bagNotes=t('Wheel updated.','盘面已更新。');put(visibleNames());}
  function sample(){const n=+id('cap').value||capacity;capacity=Math.min(n,Math.max(2,bankPool.length));useSource(pick(source,capacity,tags,visibleNames()));}
  click('editor',()=>openEditor());on('source','change',()=>{source=currentSource();tags=[];capacity=Math.min(8,source.entries.length);tagInputs().forEach(i=>i.checked=false);bankLimit=96;fillBank();sample();});
  on('tags','change',()=>{tags=tagInputs().filter(i=>i.checked).map(i=>i.value);bankLimit=96;fillBank();sample();});on('cap','change',sample);click('sample',sample);click('more',()=>{bankLimit+=96;fillBank();});click('clear',()=>{bagNotes='';put([]);id('paste').focus();});on('paste','input',()=>{bagNotes='';draftCount();});
  on('pool','click',e=>{const b=e.target.closest('button');if(!b)return;const n=b.textContent,old=clone(items);let next;if(old.some(i=>i.n===n)){if(old.length<=2)return;next=old.filter(i=>i.n!==n);}else{if(old.length===12){bagNotes=t('Wheel full. Tap a selected choice to free a slice.','盘面已满，请先点掉一个已选词条。');draftCount();return;}next=[...old,{n,w:1}];}useSource(next);});
  function importText(str,close=true){if(str.length>200000)return false;const raw=str.split(/[\r\n,，、]+/u), values=split(str);if(str.length>200000||values.length>4000||values.length<2||raw.some(n=>Array.from(n.trim()).length>64))return false;
    tags=[];const large=values.length>12;capacity=large?8:values.length;const existing=new Map(dial.items.map(i=>[i.n,i.w]));const next=large?fresh(values,8):values.map(n=>({n,w:existing.get(n)??1}));reset({v:1,title:bagTitle,scene:'',items:next,bag:values});if(close){for(const k of ['dialog','settings-panel','archive'])if(id(k).open)id(k).close();}report(large?t(`Drew 8 from ${values.length} choices.`,`已从 ${values.length} 个词条中抽取 8 项。`):t('Wheel updated.','盘面已更新。'));return true;}
  click('apply',()=>importText(id('paste').value));doc.addEventListener('paste',e=>{if(e.defaultPrevented)return;const node=e.target;if(node instanceof Element && node.closest('input,textarea,[contenteditable=true]') && node!==id('paste'))return;const str=e.clipboardData?.getData('text/plain');if(!str)return;if(importText(str)){e.preventDefault();return;}if(node!==id('paste'))report(t('Paste 2–4,000 distinct choices, up to 64 characters each.','请粘贴 2 至 4000 个不同选项，每项最多 64 个字。'),'error');});
  const snapshot=()=>({...dial,items:clone(items.length>=2?items:dial.items)});
  function shelf(){const node=id('shelf');node.replaceChildren();presets.forEach((p,i)=>{const row=el('div'),load=el('button',p.title),del=el('button',t('Delete','删除'));load.type=del.type='button';load.dataset.load=i;del.dataset.delete=i;del.setAttribute('aria-label',`${t('Delete','删除')} ${p.title}`);row.append(load,del);node.append(row);});}
  click('save',()=>{id('name').value=dial.title;text('store-msg','');shelf();id('archive').showModal();});
  function persist(next){if(!storage.set(key,next)){text('store-msg',t('Storage is unavailable. Use Share link instead.','本机存储不可用，请改用分享链接。'));return false;}presets=next;shelf();return true;}
  click('store',()=>{const title=clean(id('name').value);if(!title){text('store-msg',t('Name your wheel first.','请填写词盘名称。'));id('name').focus();return;}const next=[...presets],idx=next.findIndex(p=>p.title===title);if(idx<0&&next.length>=24){text('store-msg',t('Delete a saved wheel first (24 maximum).','最多保存 24 个词盘，请先删除一个。'));return;}const s={...snapshot(),title};if(idx<0)next.unshift(s);else next[idx]=s;if(persist(next))text('store-msg',`${t('Saved: ','已保存：')}${title}`);});
  on('shelf','click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.load!=null){tags=[];capacity=8;const loaded=valid(presets[+b.dataset.load]);capacity=loaded.items.length;reset(loaded);id('archive').close();id('settings-panel').close();report(t('Saved wheel loaded.','已载入词盘。'));}else if(b.dataset.delete!=null){const next=presets.filter((_,i)=>i!==+b.dataset.delete);if(persist(next)){text('store-msg',t('Saved wheel deleted.','已删除保存的词盘。'));id('name').focus();}}});
  click('share',()=>{const u=new URL(location.href);u.hash=hashPack(snapshot());copy.copy(u.href);});
  const importHash=()=>{const h=location.hash;if(!h.startsWith('#dial='))return false;const v=hashRead(h);if(v){tags=[];capacity=v.items.length;reset(v);report(t('Shared wheel loaded.','已载入分享的词盘。'));return true;}report(t('This wheel link is invalid.','这个词盘链接无效。'),'error');return false;};
  reset(fromScene(scenes[0],8));resize();importHash();window.addEventListener('hashchange',importHash);
}
