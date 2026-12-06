const $=id=>document.getElementById(id);
const zh=document.documentElement.lang==='zh-CN',t=(en,cn)=>zh?cn:en;
try {const engine=await import('./v1/api.js');if(!document.documentElement.classList.contains('headless'))await mount(engine);}catch(e){$('errors').textContent=e.message;}

async function mount({api,defs,initialConfig,initialObservation}){
  const [{toQuery,normalize,sha},{renderer},{world},{createCopyFeedback},runtime]=await Promise.all([import('./v1/contract.js'),import('./v1/render.js'),import('./v1/world.js'),import('/tools/shared/copy-feedback.mjs'),import('/tools/shared/runtime.js')]);
  const fields={task:['Task','任务'],seed:['Integer seed','整数种子'],grid:['Grid (W × D × H)','网格（宽 × 深 × 层）'],difficulty:['Difficulty','难度'],topo:['Passage graph','通路拓扑'],extent:['World extent','空间范围'],preset:['Visual style','视觉风格'],budget:['Step budget','步数预算'],obs:['Observation channels','观测通道'],action:['Action space','动作模式'],res:['Image size','图像尺寸'],turn:['Turn angle (°)','转向角（度）'],fov:['Vertical FOV (°)','垂直视场角（度）'],noise:['Drift σ per step','每步漂移 σ'],loops:['Extra cycles / chunk','每区块新增环数'],min_cycle:['Minimum cycle (edges)','最短环长（边数）'],camera_angles:['Camera offsets (°)','相机偏角（度）'],near:['Near plane (m)','近裁剪面（米）'],far:['Far plane (m)','远裁剪面（米）'],camera_height:['Eye height (m)','眼高（米）'],pitch:['Initial pitch (°)','初始俯仰（度）'],radius:['Goal tolerance (m)','终点容差（米）'],backward:['Allow reversing','允许后退'],embed_frames:['Embed observations in export','在轨迹中保存观测帧'],batch_mode:['Batch rendering','批测渲染']};
  const labels={nav_goal:['T1 / Goal navigation','T1 / 目标导航'],path_integration:['T2 / Path integration','T2 / 路径积分'],map_recon:['T3 / Map reconstruction','T3 / 地图重建'],perspective_qa:['T4 / Perspective QA','T4 / 视角推理'],vertical_nav:['T5 / Vertical navigation','T5 / 跨层导航'],sensor_degraded:['T6 / Degraded sensors','T6 / 受限传感器'],easy:['Easy','简单'],standard:['Standard','标准'],hard:['Hard','困难'],acyclic:['Tree','无环树'],'loop-closure':['Loop closure','可控回环'],bounded:['Bounded','有界'],unbounded:['Streaming chunks','流式区块'],semantic:['Semantic','语义'],neutral:['Neutral','素白'],metric:['Metric grid','米制网格'],discrete:['Discrete','离散'],continuous:['Continuous','连续']};
  const option=(value,text)=>new Option(text,String(value));
  function labeled(parent,input,text){const l=document.createElement('label');l.htmlFor=input.id;l.textContent=text;const wrap=document.createElement('div');wrap.append(l,input);parent.append(wrap);}
  for(const [k,names] of Object.entries(fields)){
    const spec=defs.config.properties[k],parent=$(Object.keys(fields).indexOf(k)<=9?'fields':'advanced');
    if(k==='obs'){const set=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=t(...names);set.append(legend);
      for(const x of spec.items.enum){const input=document.createElement('input'),l=document.createElement('label');input.type='checkbox';input.name='obs';input.value=x;input.id='obs-'+x;l.htmlFor=input.id;l.append(input,x);set.append(l);}parent.append(set);continue;}
    const el=document.createElement(spec.enum?'select':'input');el.id='c-'+k;el.name=k;el.className='kt-field';
    if(spec.enum)spec.enum.forEach(x=>el.add(option(x,labels[x]?t(...labels[x]):String(x))));
    else if(spec.type==='boolean'){el.type='checkbox';el.className='';}
    else if(['number','integer'].includes(spec.type)){el.type='number';el.min=spec.minimum;el.max=spec.maximum;el.step=spec.type==='integer'?1:'any';el.required=true;}
    else {el.type='text';el.required=true;if(k==='seed')el.pattern='-?[0-9]+';}
    labeled(parent,el,t(...names));
  }

  let c=initialConfig,finished=false,busy=false,history=[],reviewTrace,reviewWorld,reviewDraw;
  function setFields(c){for(const k of Object.keys(fields)){
    if(k==='obs'){document.querySelectorAll('[name="obs"]').forEach(el=>el.checked=c.obs.includes(el.value));continue;}const el=$('c-'+k);if(el.type==='checkbox')el.checked=c[k];else el.value=Array.isArray(c[k])?c[k].join(k==='camera_angles'?',':'x'):c[k];}}
  setFields(c);
  function draft(){const out={v:'1.0'};for(const k of Object.keys(fields)){
    if(k==='obs'){out.obs=[...document.querySelectorAll('[name="obs"]:checked')].map(e=>e.value);continue;}
    const el=$('c-'+k),val=el.value,s=defs.config.properties[k];out[k]=el.type==='checkbox'?el.checked:s.type==='array'?val.trim().split(k==='camera_angles'?',':/\s*[x×]\s*/).map(Number):typeof s.default==='number'?Number(val):val;
  }return normalize(out,defs);}
  $('c-task').onchange=()=>{if($('c-task').value==='sensor_degraded'){ $('c-res').value='224x224';$('c-fov').value=44;$('c-noise').value=.08;}};
  const copy=createCopyFeedback({field:$('manual'),status:$('copied'),copied:t('Copied.','已复制。'),manual:t('Select and copy the text.','请选择并复制。')});
  async function guard(fn){if(busy)return;busy=true;$('errors').textContent='';try{await fn();}catch(e){$('errors').textContent=e.message;}finally{busy=false;}}
  const url=cfg=>{const u=new URL(location.href);u.search=toQuery(cfg);u.hash='';return u;};
  $('url').onclick=()=>guard(()=>copy.copy(url(draft()).href));$('pw').onclick=()=>guard(()=>copy.copy(`await page.goto(${JSON.stringify(url(draft()).href+'&headless=1')});\nawait page.waitForFunction(() => window.KannmuBench?.wfcSpatial);\nconst first = await page.evaluate(() => KannmuBench.wfcSpatial.observe());`));
  $('mcp').onclick=()=>guard(()=>copy.copy(JSON.stringify({name:'wfc_spatial_init',arguments:{config:draft()}},null,2)));
  $('random').onclick=()=>{$('c-seed').value=String(crypto.getRandomValues(new Uint32Array(1))[0]);};
  const controls=[['MOVE_FORWARD','↑ W','前进'],['MOVE_BACKWARD','↓ S','后退'],['TURN_LEFT','↶ A','左转'],['TURN_RIGHT','↷ D','右转'],['LOOK_UP','↥ Q','抬头'],['LOOK_DOWN','↧ E','低头'],['STOP','Stop','停止']];
  for(const [a,en,cn] of controls){const b=document.createElement('button');b.type='button';b.className='kt-button';b.dataset.action=a;b.textContent=t(en,cn);b.onclick=()=>guard(()=>act(a));$('moves').append(b);}
  function update(o){$('counter').textContent=o.step_index===undefined?'':`${o.step_index} / ${c.budget}`;$('feedback').textContent=o.collision?t('Passage blocked.','通道受阻。'):'';
    const p=o.task_prompt;const cn=p?({nav_goal:`寻找 ${p.target} 号地标，并在房间中心停止。`,vertical_nav:`跨层找到 ${p.target} 号地标，在房间中心停止。`,sensor_degraded:`利用受限传感器寻找 ${p.target} 号地标，在房间中心停止。`,path_integration:`抵达 ${p.target} 号地标后，提交从脚下指向起点的世界坐标向量与朝向；也可回到起点停止。`,perspective_qa:`${p.target} 号地标在起始层的上方、下方，还是同层？`,map_recon:`至少探索 ${p.min_nodes} 间房，提交相对起点的节点、地标和连接。`})[p.task]:'';
    $('prompt').textContent=p?t(p.text,cn):t('Task prompt channel disabled.','已关闭任务提示通道。');
    $('answer-panel').hidden=!['path_integration','map_recon','perspective_qa'].includes(c.task)||finished;$('answer').placeholder=p?.answer_format??''; if(p&&['map_recon','path_integration'].includes(c.task)&&zh)$('prompt').textContent+=' 初始朝北（−Z）。';
    $('sensors').replaceChildren();for(const k of ['multi_cam','depth','normal','semantic'])if(o[k]){
      const entries=Array.isArray(o[k])?o[k]:[o[k]];entries.forEach((v,i)=>{const fig=document.createElement('figure'),im=new Image(),caption=document.createElement('figcaption');caption.textContent=k==='multi_cam'?`${k} ${c.camera_angles[i]}°`:k;im.alt=caption.textContent;
        if(['semantic','depth'].includes(k)){
          const cv=document.createElement('canvas');cv.setAttribute('aria-label',caption.textContent);fig.append(cv,caption);
          im.onload=()=>{cv.width=im.width;cv.height=im.height;const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0);
            const raw=ctx.getImageData(0,0,cv.width,cv.height),a=raw.data;
            for(let j=0;j<a.length;j+=4){if(k==='depth'){const d=(a[j]*256+a[j+1])/65535;a[j]=a[j+1]=a[j+2]=Math.round(255*Math.sqrt(d));}
              else{const id=a[j]+256*a[j+1]+65536*a[j+2];a[j]=id?(71*id)%167+62:0;a[j+1]=id?(43*id)%171+55:0;a[j+2]=id?(113*id)%169+61:0;}}
            ctx.putImageData(raw,0,0);};
        }else fig.append(im,caption);im.src=v;$('sensors').append(fig);});}
    document.querySelectorAll('[data-action]').forEach(b=>b.disabled=finished || b.dataset.action==='MOVE_BACKWARD'&&!c.backward);
  }
  window.addEventListener('wfc-state',({detail})=>{
    if(detail.config){$('review').hidden=true;$('map').getContext('2d').clearRect(0,0,480,320);$('decision').textContent='';$('metrics').replaceChildren();}
    if(busy)return;
    if(detail.config){c=detail.config;setFields(c);$('answer').value='';copy.reset();}
    finished=detail.done;if(detail.observation)update(detail.observation);
    if(detail.trace){addRecord(detail.trace);guard(()=>selectRecord(history.length-1));}
  });
  update(initialObservation);
  for(const panel of document.querySelectorAll('[data-run-record]'))panel.addEventListener('toggle',async()=>{
    const pre=panel.querySelector('pre');if(!panel.open||pre.textContent)return;
    try{const response=await fetch(panel.dataset.runRecord);if(!response.ok)throw Error(String(response.status));const record=await response.json();pre.textContent=record.prompt;}
    catch(e){$('errors').textContent=t('Could not read the run record: ','无法读取测试记录：')+e.message;}
  });
  $('setup').onsubmit=e=>{e.preventDefault();guard(async()=>{const next=draft();await api.configure(next);const o=await api.reset();c=next;finished=false;setFields(c);$('review').hidden=true;$('answer').value='';copy.reset();update(o);window.history.replaceState(null,'',url(c));});};
  async function act(a){if(finished)return;let cmd=a;if(c.action==='continuous'&&a!=='STOP'){cmd={linear_velocity:a==='MOVE_FORWARD'?3:a==='MOVE_BACKWARD'?-3:0,angular_velocity:a==='TURN_LEFT'?-90:a==='TURN_RIGHT'?90:0,pitch_delta:a==='LOOK_UP'?15:a==='LOOK_DOWN'?-15:0,dt:1};}const r=await api.step(cmd);finished=r.done;update(r.observation);if(finished)await finish();}
  async function submit(){await api.submit(JSON.parse($('answer').value));finished=true;update(await api.observe());await finish();}
  $('submit').onclick=()=>guard(submit);
  document.addEventListener('keydown',e=>{if(finished||e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,textarea,button,select,a,summary'))return;const a={w:'MOVE_FORWARD',s:'MOVE_BACKWARD',a:'TURN_LEFT',d:'TURN_RIGHT',q:'LOOK_UP',e:'LOOK_DOWN',arrowup:'MOVE_FORWARD',arrowdown:'MOVE_BACKWARD',arrowleft:'TURN_LEFT',arrowright:'TURN_RIGHT',enter:'STOP'}[e.key.toLowerCase()];if(a){e.preventDefault();guard(a==='STOP'&&!$('answer-panel').hidden&&$('answer').value.trim()?submit:()=>act(a));}});
  function addRecord(tr){history.push(tr);$('record').add(option(history.length-1,`${tr.config.task} / ${tr.config.seed}`));}
  async function finish(){const tr=await api.exportTrace();addRecord(tr);await selectRecord(history.length-1);}
  async function selectRecord(i){reviewTrace=history[i];$('record').value=i;$('compact').checked=!reviewTrace.config.embed_frames;const cfg=reviewTrace.config;reviewWorld=world(cfg);reviewWorld.light=(await import('./v1/world.js')).hash(`${cfg.seed}|light`)%360;
    for(const n of reviewTrace.nodes){const local=reviewWorld.ensure(n.id);local.mark=n.mark!==null;}
    reviewDraw??=renderer($('replay'));$('time').max=reviewTrace.steps.length;$('time').value=reviewTrace.steps.length;
    $('deck').replaceChildren(...Array.from({length:cfg.grid[2]},(_,i)=>option(i,String(i))));$('review').hidden=false;
    $('metrics').replaceChildren(...Object.entries(reviewTrace.evaluation.metrics).filter(([,v])=>v!==null).map(([k,v])=>{const s=document.createElement('span');s.textContent=`${k}: ${v}`;return s;}));paintReview(true);}
  function paintReview(follow){const tr=reviewTrace,i=Number($('time').value),p=tr.poses[i];if(follow)$('deck').value=p.node.split(',')[1];const floor=Number($('deck').value);
    reviewDraw(reviewWorld,tr.config,p);const step=tr.steps[i-1];$('decision').textContent=`${i} / ${tr.steps.length} — ${step?(step.action.type??JSON.stringify(step.action)):'RESET'}${step?.collision?' ×':''}`;
    const ctx=$('map').getContext('2d'),ns=tr.nodes.map(n=>({...n,xyz:n.id.split(',').map(Number)})).filter(n=>n.xyz[1]===floor),xs=ns.map(n=>n.xyz[0]),zs=ns.map(n=>n.xyz[2]),xmin=Math.min(...xs),zmin=Math.min(...zs),scale=Math.min(440/(Math.max(...xs)-xmin+1),280/(Math.max(...zs)-zmin+1));
    const pos=(x,z)=>[20+(x-xmin+.5)*scale,20+(z-zmin+.5)*scale];ctx.fillStyle='#eeeae2';ctx.fillRect(0,0,480,320);
    const line=(a,b,color,width)=>{ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();};
    for(const n of ns){const [x,,z]=n.xyz,q=pos(x,z);for(const id of n.links)if(id){const [nx,ny,nz]=id.split(',').map(Number);line(q,pos(ny===floor?nx:(nx+x)/2,ny===floor?nz:(nz+z)/2),'#9daba6',3);}ctx.fillStyle='#455a54';ctx.fillRect(q[0]-2,q[1]-2,4,4);}
    const route=tr.evaluation.truth.optimal_route.map(id=>id.split(',').map(Number));ctx.setLineDash([4,3]);for(let j=1;j<route.length;j++){const a=route[j-1],b=route[j];if(a[1]===floor&&b[1]===floor)line(pos(a[0],a[2]),pos(b[0],b[2]),'#88631c',5);}ctx.setLineDash([]);
    for(let j=1;j<=i;j++){const a=tr.poses[j-1],b=tr.poses[j],q=pos(b.x/6,b.z/6);if(+b.node.split(',')[1]!==floor)continue;if(+a.node.split(',')[1]===floor)line(pos(a.x/6,a.z/6),q,'#337984',2);if(tr.steps[j-1].collision){ctx.fillStyle='#b84b36';ctx.fillRect(q[0]-3,q[1]-3,6,6);}}
    if(+p.node.split(',')[1]===floor){ctx.beginPath();ctx.arc(...pos(p.x/6,p.z/6),5,0,2*Math.PI);ctx.fillStyle='#143d46';ctx.fill();}}
  $('time').oninput=()=>paintReview(true);$('deck').onchange=()=>paintReview(false);$('record').onchange=()=>guard(()=>selectRecord(Number($('record').value)));
  async function importFile(file){if(!file)return;if(!finished && !confirm(t('End this episode before opening a replay?','结束当前考场并载入回放？')))return;if(file.size>64*1024*1024)throw Error('Trace file exceeds 64 MiB.');
    const text=await file.text();let records;try{records=[JSON.parse(text)];}catch{records=text.trim().split(/\r?\n/).map(x=>JSON.parse(x));}
    const {episode}=await import('./v1/episode.js');
    const checked=[];
    for(const tr of records){const cfg=normalize(tr.config,defs),ev=tr.evaluation,actions=tr.actions??tr.steps?.map(s=>s.action);
      const reason=ev?.reason??tr.reason,fingerprint=ev?.trace_sha256??tr.trace_sha256;
      if(!Array.isArray(actions)||actions.length>cfg.budget||ev && await sha(cfg)!==ev.config_hash)throw Error('Invalid config fingerprint.');
      // Do not trust imported scores, coordinates, landmark or graph data.
      // Rerun actions in an isolated verifier before displaying any result.
      const e=episode(cfg,defs,()=>{},()=>'' );e.initial();for(const action of actions)await e.step(action);
      if(reason==='EVALUATE')await e.evaluate();const verified=await e.exportTrace();
      if(verified.evaluation.trace_sha256!==fingerprint || ev && (await sha(verified.poses)!==await sha(tr.poses)||await sha(verified.evaluation.metrics)!==await sha(ev.metrics)))throw Error('Trace does not replay under this version.');
      verified.evaluation.timestamp=ev?.timestamp??tr.timestamp;if(tr.frames)verified.frames=tr.frames;checked.push(verified);
    }
    if(!finished){await api.evaluate();finished=true;update(await api.observe());}checked.forEach(addRecord);await selectRecord(history.length-checked.length);}
  $('trace-file').onchange=e=>guard(()=>importFile(e.target.files[0]));$('drop').ondragover=e=>e.preventDefault();$('drop').ondrop=e=>{e.preventDefault();guard(()=>importFile(e.dataTransfer.files[0]));};
  const download=(s,name)=>runtime.downloadFile(s,name,name.endsWith('.jsonl')?'application/x-ndjson':'application/json');
  const portable=tr=>$('compact').checked?{config:tr.config,actions:tr.steps.map(s=>s.action),reason:tr.evaluation.reason,timestamp:tr.evaluation.timestamp,trace_sha256:tr.evaluation.trace_sha256}:tr;
  $('json').onclick=()=>download(JSON.stringify(portable(reviewTrace)),'wfc-'+reviewTrace.config.seed+'.json');$('jsonl').onclick=()=>download(history.map(v=>JSON.stringify(portable(v))).join('\n')+'\n','wfc-session.jsonl');
}
