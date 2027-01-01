import { TAU, atPointer, adjustBoundary, clean, delta, filterPool, fresh, geometry, hashPack, hashRead, library, split, valid, wrap } from './assets/core.mjs';
import { stepWheel, trackFor } from './assets/physics.mjs';
import { face, finishes } from './assets/instrument.mjs';
import { feedbackDevice } from './assets/feedback.mjs';
import { createMotion } from './assets/motion.mjs';

async function registerDial(scenes, doc) {
  const { hasWebMCP, pageOf, registerWebMCP, schema } = await import('../../shared/webmcp.mjs');
  if (!hasWebMCP(doc)) return;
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
    const arcs = geometry(dial.items), track = trackFor(arcs), rotor = { angle, velocity: speed };
    for (let i = 0; i < 1800 && rotor.velocity; i++) stepWheel(rotor, track);
    if (rotor.velocity) throw new RangeError('The wheel did not come to rest in the simulation.');
    const index = atPointer(arcs, rotor.angle);
    return { selected: dial.items[index].n, index, angle: wrap(rotor.angle) };
  },
  }, { document: doc });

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
  const doc=root.ownerDocument, view=doc.defaultView, $=s=>root.querySelector(s), id=k=>$('#kd-'+k);
  const key='presets:'+lang, settings=storage.get('settings',{});
  const embedded=doc.documentElement.hasAttribute('data-article-frame');
  const prefs={skin:Object.hasOwn(finishes,settings?.skin)?settings.skin:'chalk',sound:!embedded&&settings?.sound!==false,haptic:!embedded&&settings?.haptic!==false};
  const saved=storage.get(key,[]);let presets=(Array.isArray(saved)?saved:[]).slice(0,24).map(valid).filter(Boolean);
  const btn=(k,en,cn,attrs='',variant='')=>`<button type="button" class="kt-button${variant?' '+variant:''}" id="kd-${k}" ${attrs}>${t(en,cn)}</button>`;
  const close=(focus='')=>`<form method="dialog"><button class="kt-button" ${focus}>${t('Close','关闭')}</button></form>`;
  const adjust=t('Adjust slice sizes','调整扇区大小');
  root.innerHTML=`<div class="kd">
    <div class="kt-panel kd-stage">
      <div class="kd-scenario"><label for="kd-scene" class="kt-label">${t('Scenario','场景')}</label><select class="kt-field" id="kd-scene"></select></div>
      <div class="kd-wheelbay">
        <div class="kd-grip" id="kd-grip" role="group" tabindex="0" aria-label="${t('Decision wheel','决策转盘')}" aria-describedby="kd-wheel-help" aria-keyshortcuts="ArrowLeft ArrowRight">
          <div class="kd-rotor" aria-hidden="true"><canvas id="kd-wheel"></canvas></div>
          <div class="kd-pawl" id="kd-pawl" aria-hidden="true"></div>
        </div>
        <p id="kd-wheel-help">${t('Flick the rim in either direction.','沿盘边向任一方向拨动。')}<span class="kt-visually-hidden"> ${t('Use the left or right arrow key to push.','可用左右方向键拨动。')}</span></p>
      </div>
      <div class="kd-outcome">
        <div class="kd-readout"><span id="kd-state"></span><strong id="kd-result"></strong></div>
        ${btn('remove','Remove this choice','移除此选项','hidden')}${btn('endweights','Finish adjusting','完成调整','hidden')}
      </div>
      <p class="kt-visually-hidden" id="kd-announcement" role="status"></p>
      <div class="kd-bar">${btn('draw','New batch','换一批')}${btn('editor','Word bag','编辑词袋')}${btn('mute','Sound','声音','aria-pressed="false"')}${btn('settings','Settings','设置')}</div>
    </div>
    <dialog class="kt-panel kd-dialog" id="kd-settings-panel" aria-labelledby="kd-options-title">
      <div class="kd-heading"><h2 id="kd-options-title">${t('Wheel settings','转盘设置')}</h2>${close('autofocus')}</div>
      <label class="kt-label" for="kd-mode">${t('Mode','模式')}</label><select class="kt-field" id="kd-mode"><option value="pick">${t('Pick one','抽取一个')}</option><option value="knock">${t('Last one standing','淘汰赛')}</option></select>
      <label class="kt-label" for="kd-skin">${t('Wheel finish','盘面配色')}</label><select class="kt-field" id="kd-skin"><option value="chalk">${t('Ceramic sand','素陶米灰')}</option><option value="slate">${t('Mist slate','冷雾岩板')}</option><option value="graphite">${t('Graphite','石墨深灰')}</option></select>
      <div class="kd-switches"><label for="kd-sound"><input id="kd-sound" type="checkbox">${t('Ratchet sound','棘轮音效')}</label><label for="kd-haptic"><input id="kd-haptic" type="checkbox">${t('Vibration','振动反馈')}</label></div>
      <div class="kt-actions">${btn('save','Saved wheels','我的词盘')}${btn('share','Share current wheel','分享当前盘面')}${btn('reset','Restore all','恢复全部','hidden')}</div>
      <p class="kt-status" id="kd-copy-status" role="status"></p><textarea class="kt-field" id="kd-manual" readonly hidden aria-label="${t('Copy this wheel link','请复制此转盘链接')}"></textarea>
      <div class="kd-heading"><h3 id="kd-roster-title"></h3>${btn('weights',adjust,adjust,'aria-pressed="false"')}</div><p id="kd-weight-hint" hidden>${t('Use − and + beside a choice to resize its slice. To drag a divider on the wheel, close this panel first.','用选项旁的减号和加号可以调整这一格的大小。要直接拖动盘上的分割线，请先关闭面板。')}</p><ol role="list" id="kd-list"></ol>
      <details id="kd-history" hidden><summary>${t('Removed choices','已移除的选项')}</summary><ol id="kd-out"></ol></details>
    </dialog>
    <dialog class="kt-panel kd-dialog" id="kd-dialog" aria-labelledby="kd-edit-title">
      <div class="kd-heading"><h2 id="kd-edit-title">${t('Edit choices','编辑选项')}</h2>${close('autofocus')}</div>
      <label class="kt-label" for="kd-source">${t('Word bank','场景词库')}</label><select class="kt-field" id="kd-source"></select><div id="kd-tags" class="kd-tags"></div>
      <div class="kd-heading kd-cap"><label for="kd-cap">${t('Draw size','抽取数量')}</label><select class="kt-field" id="kd-cap"></select>${btn('sample','Draw choices','抽取选项')}</div>
      <details id="kd-bank" open><summary>${t('Handpick from the bank','手动挑选词条')} <span id="kd-bank-count"></span></summary><div id="kd-pool" class="kd-chips"></div>${btn('more','Show more','更多词条','hidden')}</details>
      <div class="kd-heading"><label class="kt-label" for="kd-paste">${t('Your choices','自定义词条')}</label>${btn('clear','Clear','清空')}</div><p id="kd-paste-hint">${t('Paste your choices here or on the wheel. Separate them with commas or put each choice on its own line. If you enter more than 12 choices, the app draws 8 to start and keeps the full list in the word bag.','在这里或转盘上粘贴选项，可以一行写一项，也可以用逗号或顿号隔开。超过 12 项时，先抽 8 项上盘，完整名单留在词袋里。')}</p><textarea class="kt-field" id="kd-paste" rows="7" aria-describedby="kd-paste-hint kd-error" maxlength="200000"></textarea>
      <p class="kt-status" id="kd-error" role="status"></p><div class="kt-actions"><span id="kd-count"></span>${btn('apply','Use these choices','使用这些选项','','kt-button--primary')}</div>
    </dialog>
    <dialog class="kt-panel kd-dialog" id="kd-archive" aria-labelledby="kd-save-title">
      <div class="kd-heading"><h2 id="kd-save-title">${t('Saved wheels','我的词盘')}</h2>${close()}</div>
      <label class="kt-label" for="kd-name">${t('Wheel name','词盘名称')}</label><input class="kt-field" id="kd-name" maxlength="64" autofocus><div class="kt-actions">${btn('store','Save current wheel','保存当前词盘','','kt-button--primary')}</div><p class="kt-status" id="kd-store-msg" role="status"></p><div id="kd-shelf"></div>
    </dialog>
  </div>`;
  const el=(tag,text)=>{const a=doc.createElement(tag);if(text!=null)a.textContent=text;return a;};
  const option=(select,value,text)=>{const o=el('option',text);o.value=value;select.append(o);};
  const on=(k,event,f)=>id(k).addEventListener(event,f), click=(k,f)=>on(k,'click',f), text=(k,s)=>id(k).textContent=s;
  const sceneBy=k=>scenes.find(s=>s.id===k), grip=id('grip'), canvas=id('wheel');
  const renderer=face(canvas,id('pawl')), feedback=feedbackDevice(prefs,view);
  const copy=createCopyFeedback({field:id('manual'),status:id('copy-status')});
  const tagNames={n:t('Not spicy','不辣'),l:t('Light','清淡'),b:t('$20 or less','20元内'),s:t('With soup','有汤')};
  for(const s of scenes){for(const k of ['source','scene'])option(id(k),s.id,s.title);}
  option(id('scene'),'custom',t('Custom wheel','自定义词盘'));
  for(let n=2;n<=12;n++)option(id('cap'),String(n),String(n));
  for(const [code,label] of Object.entries(tagNames)){const l=el('label'),i=el('input');i.type='checkbox';i.value=code;i.id='kd-tag-'+code;l.htmlFor=i.id;l.append(i,doc.createTextNode(label));id('tags').append(l);}
  for(const [k,ico] of [['draw','refresh-cw'],['editor','pen-line'],['settings','layout-grid'],['share','link'],['save','bookmark'],['mute','activity'],['remove','circle-minus'],['endweights','check']])id(k).prepend(icon(ico));
  function syncSound(){id('mute').setAttribute('aria-pressed',String(prefs.sound&&feedback.soundSupported));id('mute').disabled=!feedback.soundSupported;id('sound').checked=prefs.sound&&feedback.soundSupported;}
  function saveSettings(){syncSound();storage.set('settings',embedded?{...settings,skin:prefs.skin}:prefs);}
  syncSound();
  click('mute',()=>{prefs.sound=!prefs.sound;saveSettings();feedback.unlock();});
  click('settings',()=>id('settings-panel').showModal());
  id('skin').value=prefs.skin;id('haptic').checked=prefs.haptic;id('sound').disabled=!feedback.soundSupported;
  const clone=items=>items.map(i=>({...i}));
  let dial,items=[],arcs=[],track=[],result=-1,editing=false,out=[],mode='pick',lastOut='',capacity=8,tags=[],pawl=0;
  const rotor={angle:0,velocity:0};
  void registerDial(scenes, doc).catch(() => { /* The offline wheel works without WebMCP. */ });
  function pick(s,n,filters=[],avoid=[]){const pool=filterPool(s,filters);return ['people','coin','dice','yes'].includes(s.id)?pool.slice(0,n).map(n=>({n,w:1})):fresh(pool,n,avoid);}
  function fromScene(s,n=capacity,filters=[],avoid=[]){return {v:1,title:s.title,scene:s.id,items:pick(s,n,filters,avoid)};}
  function layout(){arcs=geometry(items);track=trackFor(arcs);renderer.update(arcs,prefs.skin);}
  function paint(value=pawl){pawl=value;renderer.draw(rotor.angle,pawl,editing,result);}
  const percent=a=>`${Number(((a.end-a.start)*100/TAU).toFixed(1))}%`;
  function roster(){const list=id('list');list.replaceChildren();arcs.forEach((a,i)=>{const li=el('li');li.classList.toggle('kd-picked',i===result);const num=el('span',String(i+1).padStart(2,'0'));num.className='kd-num';const name=el('span',a.n),pct=el('span',percent(a));pct.className='kd-odds';li.append(num,name,pct);
    if(editing){for(const [v,label] of [[-1,'−'],[1,'+']]){const b=el('button',label);b.type='button';b.className='kt-button';b.dataset.row=i;b.dataset.step=v;b.setAttribute('aria-label',(v>0?t('Widen choice: ','加宽扇区：'):t('Narrow choice: ','缩窄扇区：'))+a.n);li.append(b);}}
    list.append(li);});text('roster-title',`${t('Choices','盘上选项')} (${items.length})`);}
  function controls(){const busy=motion.running,done=items.length===1;
    for(const k of ['scene','editor','draw','settings','mode','save','share','reset'])id(k).disabled=busy;
    id('draw').disabled=busy || (!sceneBy(dial.scene)&&!dial.bag) || ['coin','yes','dice','people'].includes(dial.scene);
    id('weights').disabled=busy||done||out.length>0;
    id('remove').hidden=mode!=='pick'||result<0||done||editing||busy;
    id('reset').hidden=!out.length;id('weight-hint').hidden=!editing;
    id('weights').setAttribute('aria-pressed',String(editing));text('weights',editing?t('Done','完成'):adjust);
    id('endweights').hidden=!editing;
    text('state',done?t('Last remaining','最后留下'):editing?t('Adjusting slices','正在调整扇区'):busy?t('In motion','转动中'):result>=0?t('Selected','本次选中'):lastOut?t('Removed','已移除'):mode==='knock'?t('Last one standing','淘汰赛'):t('Result','结果'));
    text('result',done?items[0].n:result>=0?items[result].n:(!busy&&lastOut)||'—');
    $('.kd-stage').dataset.phase=busy?'turn':done||result>=0?'picked':'idle';
    id('history').hidden=!out.length;id('out').replaceChildren(...out.map(n=>el('li',n)));
  }
  function reset(newDial=dial){motion.reset();result=-1;editing=false;out=[];lastOut='';dial=newDial;items=clone(dial.items);layout();rotor.angle=-arcs[0].mid;id('scene').value=sceneBy(dial.scene)?.id||'custom';copy.reset();controls();roster();paint(0);}
  function removeChoice(index){
    const focusWheel=doc.activeElement===id('remove');
    const removedItem=items.splice(index,1)[0];
    lastOut=removedItem.n;
    out.push(lastOut);
    result=-1;
    // Rebuild the slices at the existing rotor angle. Deleting never supplies torque.
    layout();copy.reset();controls();roster();paint();
    if(focusWheel)grip.focus({preventScroll:true});
    const removed=`${t('Removed: ','已移除：')}${lastOut}`;
    text('announcement',items.length===1?`${removed}${t('. ','。')}${t('Last remaining: ','最后留下：')}${items[0].n}`:removed);
  }
  click('remove',()=>{if(!motion.running&&!editing&&result>=0&&items.length>1&&mode==='pick')removeChoice(result);});
  click('reset',()=>{reset();report(t('All choices restored.','已恢复全部选项。'));});
  function changeWeight(i,amt){const d=adjustBoundary(items,i,amt);if(i===0)rotor.angle+=d;layout();dial.items=clone(items);paint();}
  function refreshOdds(){for(let i=0;i<arcs.length;i++)id('list').children[i].querySelector('.kd-odds').textContent=percent(arcs[i]);}
  const motion=createMotion({
    surface:grip, rotor, track:()=>track, feedback, paint,
    canTurn:()=>items.length>1&&!editing&&!$('.kd-dialog[open]'),
    findDivider(angle){
      if(!editing)return -1;
      let best=.13,index=-1;
      arcs.forEach((a,i)=>{const d=Math.abs(delta(angle-rotor.angle-a.start));if(d<best){best=d;index=i;}});
      return index;
    },
    editDivider(i,amount){changeWeight(i,amount);refreshOdds();},
    onEdit:()=>report(t('Slice sizes updated.','扇区大小已更新。')),
    onStart(){copy.reset();result=-1;lastOut='';text('announcement','');report('');controls();roster();},
    onRest(){
      result=atPointer(arcs,rotor.angle);
      if(mode==='knock'){removeChoice(result);return;}
      controls();roster();text('announcement',`${t('Selected: ','本次选中：')}${items[result].n}`);
    },
  });
  const toggleWeights=()=>{editing=!editing;lastOut='';result=-1;controls();roster();paint();};
  click('weights',toggleWeights);click('endweights',()=>{toggleWeights();grip.focus({preventScroll:true});});
  on('list','click',e=>{const b=e.target.closest('button[data-step]');if(!b||!editing)return;const i=+b.dataset.row,j=(i+1)%items.length;changeWeight(j,Number(b.dataset.step)*TAU*.025);refreshOdds();report(`${items[i].n}: ${percent(arcs[i])}`);});
  on('mode','change',()=>{mode=id('mode').value;reset();});
  function resize(){renderer.resize();paint();}new ResizeObserver(resize).observe(grip);view.addEventListener('resize',resize);
  on('skin','change',()=>{prefs.skin=id('skin').value;saveSettings();layout();paint();});
  on('sound','change',()=>{prefs.sound=id('sound').checked;saveSettings();feedback.unlock();});
  on('haptic','change',()=>{prefs.haptic=id('haptic').checked;saveSettings();if(!prefs.haptic)feedback.stop();});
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
  function persist(next){if(!storage.set(key,next)){text('store-msg',t('This browser could not save the wheel. Use Share current wheel in Settings to copy its link.','浏览器无法保存词盘。可以在「设置」里点「分享当前盘面」，把链接复制下来。'));return false;}presets=next;shelf();return true;}
  click('store',()=>{const title=clean(id('name').value);if(!title){text('store-msg',t('Name your wheel first.','请填写词盘名称。'));id('name').focus();return;}const next=[...presets],idx=next.findIndex(p=>p.title===title);if(idx<0&&next.length>=24){text('store-msg',t('Delete a saved wheel first (24 maximum).','最多保存 24 个词盘，请先删除一个。'));return;}const s={...snapshot(),title};if(idx<0)next.unshift(s);else next[idx]=s;if(persist(next))text('store-msg',`${t('Saved: ','已保存：')}${title}`);});
  on('shelf','click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.load!=null){tags=[];capacity=8;const loaded=valid(presets[+b.dataset.load]);capacity=loaded.items.length;reset(loaded);id('archive').close();id('settings-panel').close();report(t('Saved wheel loaded.','已载入词盘。'));}else if(b.dataset.delete!=null){const next=presets.filter((_,i)=>i!==+b.dataset.delete);if(persist(next)){text('store-msg',t('Saved wheel deleted.','已删除保存的词盘。'));id('name').focus();}}});
  click('share',()=>{const u=new URL(location.href);u.searchParams.delete('article-embed');u.hash=hashPack(snapshot());copy.copy(u.href);});
  const importHash=()=>{const h=location.hash;if(!h.startsWith('#dial='))return false;const v=hashRead(h);if(v){tags=[];capacity=v.items.length;reset(v);report(t('Shared wheel loaded.','已载入分享的词盘。'));return true;}report(t('This wheel link could not be opened. Check that you copied the whole link.','无法打开这个词盘链接，请检查链接是否复制完整。'),'error');return false;};
  reset(fromScene(scenes[0],8));resize();importHash();window.addEventListener('hashchange',importHash);
}
