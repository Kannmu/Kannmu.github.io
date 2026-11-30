import {copyText,downloadFile} from '../shared/runtime.js';
import {withPhoto,canvasOf,encodeCanvas,cropPhoto} from '../shared/local-photo.mjs';
import {SIDE,VERSION,infer} from './engine.mjs';

const el=id=>document.getElementById('lc-'+id), text=JSON.parse(el('copy').textContent);
const limit=64, records=[];let active=0, busy=false, stopping=false, worker=null, workerDisabled=false;
const notice=s=>{el('status').textContent=s;};
function fail(name,reason){const li=document.createElement('li');li.textContent=`${name}: ${reason}`;el('errors').append(li);el('errors').hidden=false;}
function resetErrors(){el('errors').replaceChildren();el('errors').hidden=true;}
function errorText(e){return Object.hasOwn(text,e?.message)?text[e.message]:text.failed;}
function lock(state,canStop=false){
  busy=state;el('stop').hidden=!state||!canStop;el('stop').disabled=false;
  for(const n of el('app').querySelectorAll('button:not(#lc-stop),select,input'))n.disabled=state;
  if(!state)el('progress').hidden=true;
}
function progress(message,i,n){const bar=el('progress');bar.hidden=false;bar.max=Math.max(1,n);bar.value=i;notice(`${message} ${i} / ${n}`);}
function run(pixels,w,h,ratio){
  // Keep a copy on the page for ratio changes. A module worker may be missing in older browsers.
  if(workerDisabled||!globalThis.Worker)return infer(pixels,w,h,ratio);
  return new Promise((resolve,reject)=>{
    const fallback=()=>{worker?.terminate();worker=null;workerDisabled=true;infer(pixels,w,h,ratio).then(resolve,reject);};
    try{worker??=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
      worker.onmessage=({data})=>data.error?reject(Error('model')):resolve(data.result);
      worker.onerror=fallback;worker.onmessageerror=fallback;worker.postMessage({pixels,w,h,ratio});
    }catch{fallback();}
  });
}
async function readOne(file){
  return withPhoto(file,async img=>{
    const w=img.naturalWidth,h=img.naturalHeight, scale=Math.min(1,720/Math.max(w,h));
    const proxy=canvasOf(SIDE,SIDE),small=canvasOf(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
    const ctx=proxy.getContext('2d',{willReadFrequently:true});ctx.fillStyle='white';ctx.fillRect(0,0,SIDE,SIDE);ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,SIDE,SIDE);
    const pixels=ctx.getImageData(0,0,SIDE,SIDE).data;proxy.width=1;
    const p=small.getContext('2d');p.imageSmoothingQuality='high';p.drawImage(img,0,0,small.width,small.height);
    const result=await run(pixels,w,h,Number(el('ratio').value));
    const blob=await encodeCanvas(small,'image/png');small.width=1;
    const thumb=new Image(),url=URL.createObjectURL(blob);thumb.src=url;
    try{await thumb.decode();}catch(e){URL.revokeObjectURL(url);throw e;}
    return {file,w,h,pixels,result,thumb,url,choice:0};
  });
}
function contactTile(canvas,r){
  const b=r.result.choices[r.choice].rect,sx=r.thumb.naturalWidth/r.w,sy=r.thumb.naturalHeight/r.h;
  const scale=Math.min(canvas.width/b.width,canvas.height/b.height),w=scale*b.width,h=scale*b.height;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#242725';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(r.thumb,b.x*sx,b.y*sy,b.width*sx,b.height*sy,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
}
function paint(){
  const rec=records[active];if(!rec)return;
  const pick=rec.result.choices[rec.choice].rect,thumb=rec.thumb;
  const tile=el('list').children[active]?.querySelector('canvas');if(tile)contactTile(tile,rec);
  const src=el('source'),out=el('result');src.width=thumb.naturalWidth;src.height=thumb.naturalHeight;
  const sx=src.width/rec.w,sy=src.height/rec.h,x=pick.x*sx,y=pick.y*sy,w=pick.width*sx,h=pick.height*sy;
  const ctx=src.getContext('2d');ctx.drawImage(thumb,0,0);ctx.fillStyle='rgba(0,0,0,.44)';ctx.beginPath();ctx.rect(0,0,src.width,src.height);ctx.rect(x,y,w,h);ctx.fill('evenodd');
  ctx.strokeStyle='#f5df62';ctx.lineWidth=Math.max(2,src.width/230);ctx.strokeRect(x,y,w,h);
  out.width=Math.max(1,Math.round(w));out.height=Math.max(1,Math.round(h));out.getContext('2d').drawImage(thumb,x,y,w,h,0,0,out.width,out.height);
  el('name').textContent=rec.file.name;el('size').textContent=`${rec.w} × ${rec.h}`;el('out-size').textContent=`${pick.width} × ${pick.height}`;
  el('choices').replaceChildren(...rec.result.choices.map((_,i)=>{
    const b=document.createElement('button');b.type='button';b.disabled=busy;b.textContent=i+1;b.setAttribute('aria-label',`${text.frame} ${i+1}`);b.setAttribute('aria-pressed',String(i===rec.choice));
    b.onclick=()=>{rec.choice=i;paint();el('choices').children[i].focus();};return b;
  }));
}
function render(){
  const has=records.length>0;el('edit').hidden=!has;el('empty').hidden=has;el('add').hidden=!has;el('clear').hidden=!has;
  el('count').textContent=records.length;el('copy-img').hidden=!(navigator.clipboard?.write&&globalThis.ClipboardItem);
  el('list').replaceChildren(...records.map((r,i)=>{
    const b=document.createElement('button'),img=canvasOf(160,100),name=document.createElement('span');b.type='button';b.disabled=busy;
    contactTile(img,r);img.setAttribute('aria-hidden','true');name.textContent=r.file.name;b.title=r.file.name;b.setAttribute('aria-pressed',String(active===i));b.append(img,name);
    b.onclick=()=>{active=i;for(const [idx,node] of Array.from(el('list').children).entries())node.setAttribute('aria-pressed',String(idx===i));paint();};return b;
  }));paint();
}
async function add(files){
  if(busy||!files.length)return;resetErrors();stopping=false;const old=records.length, list=Array.from(files).slice(0,limit-old);
  if(list.length!==files.length)fail(String(files.length-list.length),text.limit);
  if(!list.length)return;lock(true,true);let processed=0;
  try{
    for(const file of list){if(stopping)break;progress(text.working,processed,list.length);
      try{records.push(await readOne(file));}catch(e){fail(file.name,errorText(e));}processed++;
      if(records.length===old+1){active=old;render();}
    }
  }finally{lock(false);render();notice(`${stopping?text.stopped:text.ready}: ${records.length}${processed+old>records.length?` (${processed+old-records.length} ${text.errorCount})`:''}`);}
}
let lastRatio=el('ratio').value;
el('ratio').onchange=async()=>{
  if(!records.length){lastRatio=el('ratio').value;return;}
  lock(true);resetErrors();const next=[];
  try{for(const r of records){progress(text.working,next.length,records.length);next.push(await run(r.pixels,r.w,r.h,Number(el('ratio').value)));}
    next.forEach((s,i)=>{records[i].result=s;records[i].choice=0;});lastRatio=el('ratio').value;notice(`${text.ready}: ${records.length}`);
  }catch(e){el('ratio').value=lastRatio;fail(text.frame,errorText(e));notice('');}finally{lock(false);render();}
};
el('stop').onclick=()=>{stopping=true;el('stop').disabled=true;};
el('choose').onclick=el('add').onclick=()=>el('input').click();
el('input').onchange=()=>{const files=Array.from(el('input').files);el('input').value='';void add(files);};
el('example').onclick=async()=>{
  if(busy)return;lock(true);try{
    const res=await fetch(new URL('stream.webp',import.meta.url));if(!res.ok)throw Error('sample');
    const file=new File([await res.blob()],'stream.webp',{type:'image/webp'});lock(false);await add([file]);
  }catch{lock(false);notice(text.failed);}
};
const drop=el('app');let depth=0;
drop.addEventListener('dragenter',e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();depth++;drop.dataset.drag='';}});
drop.addEventListener('dragleave',()=>{if(--depth<=0){depth=0;delete drop.dataset.drag;}});
drop.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault();});
drop.addEventListener('drop',e=>{e.preventDefault();delete drop.dataset.drag;depth=0;void add(e.dataTransfer.files);});
el('clear').onclick=()=>{for(const r of records){r.thumb.removeAttribute('src');URL.revokeObjectURL(r.url);}records.length=0;active=0;worker?.terminate();worker=null;resetErrors();notice('');render();el('choose').focus();};
const type=()=>el('format').value==='PNG'?'image/png':'image/jpeg';
function outname(r,index){const safe=r.file.name.replace(/\.[^.]*$/,'').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,90)||'photo';return `${String(index+1).padStart(3,'0')}-${safe}-crop.${type()==='image/png'?'png':'jpg'}`;}
function manifest(){return {model:`LiveCrop Lite ${VERSION}`,ratio:el('ratio').selectedOptions[0].value==='0'?'source':el('ratio').selectedOptions[0].textContent,
  coordinates:'pixels in the orientation shown; origin top-left; width and height are extents',photos:records.map((r,i)=>({file:r.file.name,output:outname(r,i),source:{width:r.w,height:r.h},frame:r.choice+1,crop:r.result.choices[r.choice].rect}))};}
const json=()=>JSON.stringify(manifest(),null,2);
const output=(r,mime)=>cropPhoto(r.file,r.result.choices[r.choice].rect,mime);
async function action(task,clipboard=false){if(busy||!records.length)return;lock(true);notice(text.working);try{await task();notice(clipboard?text.copied:text.done);}catch(e){notice(clipboard?text.clipboard:e.message==='zip-limit'?text.zipLimit:text.exportError);}finally{lock(false);}}
el('save').onclick=()=>action(async()=>downloadFile(await output(records[active],type()),outname(records[active],active)));
el('copy-img').onclick=()=>action(()=>navigator.clipboard.write([new ClipboardItem({'image/png':output(records[active],'image/png')})]),true);
el('copy-data').onclick=()=>action(()=>copyText(json()),true);
el('json').onclick=()=>action(()=>downloadFile(json()+'\n','livecrop.json','application/json'));
el('zip').onclick=()=>action(async()=>{
  const {zipStored}=await import('../shared/zip-store.mjs');
  async function* entries(){for(const [i,r] of records.entries()){progress(text.exporting,i,records.length);yield {name:outname(r,i),blob:await output(r,type())};}yield {name:'livecrop.json',blob:new Blob([json()+'\n'])};}
  downloadFile(await zipStored(entries()),'livecrop.zip');
});
render();
