// Diagnostic only. There is deliberately no ONNX model or certification in this probe.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { hostname } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const cfg=parseArgs({options:{root:{type:'string'},out:{type:'string'},side:{type:'string',default:'192'},modes:{type:'string',default:'native-full,native-hints,native-webcodecs'},'codec-dir':{type:'string'}}}).values;
assert.equal(hostname(),'NiuLab-Zero');
process.umask(0o077);
const root=await realpath(cfg.root), inv=join(root,'qa/original_inventory.json');
const practical=await realpath(join(root,'practical'));
assert.ok((await stat(practical)).isDirectory() && ((await stat(practical)).mode&0o077)===0);
const within=(dir,file)=>file.startsWith(dir+sep);
const target=resolve(cfg.out);
assert.ok(within(practical,target) && await realpath(dirname(target))===dirname(target));
const bytes=await readFile(inv), inventory=JSON.parse(bytes);
const sha=raw=>createHash('sha256').update(raw).digest('hex');
const fileSha=path=>new Promise((resolve,reject)=>{
  const h=createHash('sha256'); createReadStream(path).on('data',data=>h.update(data)).on('end',()=>resolve(h.digest('hex'))).on('error',reject);
});
// These are a separate real-color/orientation check, not additions to L1.
const colors=inventory.parity.filter(row=>row.wide_gamut_icc===true || row.id.startsWith('qa_iphone_'));
assert.ok(colors.length>=2,'ICC/EXIF supplement missing');
const timed=inventory.latency, warm=inventory.warmup;
assert.equal(timed.length,58); assert.equal(warm.length,3);
assert.equal(new Set([...timed,...warm].map(row=>row.sha256)).size,61);
const checked=new Map();
for(const row of [...timed,...warm,...colors]) {
  const path=await realpath(row.path);
  assert.ok([join(root,'qa/originals'),join(root,'qa/original_supplements')].some(dir=>within(dir,path)) && path===row.path);
  if(!checked.has(path)) {
    assert.equal(await fileSha(path),row.sha256,`Changed input ${row.id}`);
    const s=await stat(path); assert.ok(s.isFile()); checked.set(path,s.size);
  }
}
const requested=cfg.modes.split(',');
assert.ok(requested[0]==='native-full' && new Set(requested).size===requested.length);
assert.ok(requested.every(x=>['native-full','native-hints','native-webcodecs','wasm-dct'].includes(x)));
const side=Number(cfg.side); assert.ok(Number.isInteger(side)&&side>=64&&side<=512);
const own=dirname(fileURLToPath(import.meta.url));
const fixtures=[...warm,...timed,...colors];
const assets=new Map([['/',{body:Buffer.from('<!doctype html><meta charset="utf-8"><input id="local" type="file" multiple>'),mime:'text/html'}]]);
for (const name of ['bench-worker.mjs','practical-preprocess.mjs']) assets.set('/'+name,{body:await readFile(join(own,name)),mime:'text/javascript'});
if(requested.includes('wasm-dct')) {
  const codec=await realpath(cfg['codec-dir']); assert.ok(within(practical,codec));
  for(const name of ['jpeg-dct.mjs','jpeg-dct.wasm']) assets.set('/codec/'+name,{body:await readFile(join(codec,name)),mime:name.endsWith('wasm')?'application/wasm':'text/javascript'});
}
const requests=[];
const server=createServer((req,res)=>{
  const asset=assets.get(req.url);
  if(!asset||req.method!=='GET'||req.headers.host!==`127.0.0.1:${server.address().port}`) {
    requests.push({rejected:true,method:req.method}); res.writeHead(404).end(); return;
  }
  requests.push({path:req.url,method:req.method});
  res.writeHead(200,{'Content-Type':asset.mime,'Content-Length':asset.body.length,'Cache-Control':'no-store',
    'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; img-src blob: 'self'","X-Robots-Tag":"noindex"});
  res.end(asset.body);
});
const { chromium }=createRequire(import.meta.url)(process.env.PLAYWRIGHT_ROOT);
const launchArgs=['--disable-gpu','--disable-webgpu','--disable-accelerated-2d-canvas','--disable-background-networking'];
let browser;
try {
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
  const origin=`http://127.0.0.1:${server.address().port}`;
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:launchArgs});
  const context=await browser.newContext({serviceWorkers:'block'});
  let externalRequests=0;
  await context.route('**/*',route=>{
    const req=route.request();
    if(req.url().startsWith(origin+'/')&&req.method()==='GET'&&!req.postData())return route.continue();
    externalRequests++; return route.abort();
  });
  const page=await context.newPage();
  await page.goto(origin);
  await page.locator('#local').setInputFiles(fixtures.map(x=>x.path));
  const data=await page.evaluate(async({fixtureNames,rows,requested,side,warmCount,timedCount})=>{
    const worker=new Worker('/bench-worker.mjs',{type:'module'});
    try {
      let id=0;
      function call(msg){return new Promise((resolve,reject)=>{
        const seq=++id;
        const clean=()=>{worker.removeEventListener('message',listener);worker.removeEventListener('error',onError);};
        const listener=({data})=>{if(data.id===seq){clean();resolve(data);}};
        const onError=event=>{clean();reject(new Error(event.message||'Worker failed'));};
        worker.addEventListener('message',listener); worker.addEventListener('error',onError,{once:true});
        worker.postMessage({id:seq,...msg});
      });}
      if(!(await call({type:'setup',config:{side,padding:[124,116,104],modes:requested}})).ok)throw new Error('Failed to start worker');
      const files=Array.from(document.querySelector('#local').files);
      if(files.length!==fixtureNames.length||files.some((f,i)=>f.name!==fixtureNames[i]))throw new Error('Picker changed inventory order');
      const boots=[], samples=[], colorCases=[];
      for(let i=0;i<files.length;i++) {
        // Predeclared rotation of arm order; native first for the very first warm-up, no timing-dependent selection.
        const shift=i%requested.length, rotated=[...requested.slice(shift),...requested.slice(0,shift)];
        const values={}, pixels={};
        for(const mode of rotated) {
          const began=performance.now();
          const {details,error}=await call({type:'process',mode,blob:files[i]});
          const elapsed=performance.now()-began;
          if(error||!details) throw new Error(`${i} ${mode}: ${error}`);
          const {rgb,...record}=details;
          if(rgb.length!==side*side*3)throw new Error('Wrong tensor size');
          pixels[mode]=rgb; values[mode]={...record,wallMilliseconds:elapsed};
        }
        const base=pixels['native-full'];
        for(const mode of requested.slice(1)) {
          let abs=0,max=0,errorCount=0;
          if(JSON.stringify(values[mode].fit)!==JSON.stringify(values['native-full'].fit)||
              JSON.stringify(values[mode].originalDimensions)!==JSON.stringify(values['native-full'].originalDimensions))
            throw new Error(`Unexpected geometry change ${i} ${mode}: ${JSON.stringify(values[mode])}`);
          for(let k=0;k<base.length;k++){const d=Math.abs(base[k]-pixels[mode][k]); abs+=d;max=Math.max(max,d);errorCount+=Number(d!==0);}
          values[mode].pixelComparison={mae:abs/base.length,max,changedChannels:errorCount};
        }
        const row={...rows[i],bytes:files[i].size,values};
        (i<warmCount?boots:i<warmCount+timedCount?samples:colorCases).push(row);
      }
      return {warmup:boots,timed:samples,colorCases};
    } finally {worker.terminate();}
  },{fixtureNames:fixtures.map(x=>basename(x.path)),rows:fixtures.map(({id,sha256})=>({id,sha256})),requested,side,warmCount:warm.length,timedCount:timed.length});
  const stats=(list)=>{const a=[...list].sort((a,b)=>a-b);const q=p=>{const x=p*(a.length-1),lo=Math.floor(x);return a[lo]+(x-lo)*(a[Math.ceil(x)]-a[lo]);};return {median:q(.5),p95:q(.95),max:a.at(-1),min:a[0]};};
  const summary=Object.fromEntries(requested.map(mode=>[mode,{
    overall:stats(data.timed.map(x=>x.values[mode].wallMilliseconds)),
    worker:stats(data.timed.map(x=>x.values[mode].milliseconds.total)),
    decodeAndStage:stats(data.timed.map(x=>x.values[mode].milliseconds.decodeAndStage)),
    actualPaths:Object.fromEntries([...new Set(data.timed.map(x=>x.values[mode].used))].map(used=>[used,data.timed.filter(y=>y.values[mode].used===used).length])),
    geometries:Array.from(new Set(data.timed.map(x=>x.values[mode].scaleDenominator))).sort(),
    largest:[...data.timed].sort((a,b)=>{
      const area=r=>r.values[mode].originalDimensions.reduce((m,v)=>m*v,1);
      return area(b)-area(a);
    }).slice(0,2).map(x=>({id:x.id,bytes:x.bytes,geometry:x.values[mode].originalDimensions,
      decodedDimensions:x.values[mode].decodedDimensions,wallMilliseconds:x.values[mode].wallMilliseconds})),
    ...(mode==='native-full'?{}:{byteMAE:stats(data.timed.map(x=>x.values[mode].pixelComparison.mae))})
  }]));
  assert.equal(externalRequests,0);
  assert.ok(requests.every(x=>!x.rejected || x.method==='GET'));
  const out={diagnostic:true,model_inference:false,scope:'wall = local File to Worker header + decoder + complete-frame geometry/letterbox + packed uint8 + transferable tensor back; one photo at a time; diagnostic only',
    host:hostname(),chromium:browser.version(),flags:launchArgs,side,padding:[124,116,104],modes:requested,order:'deterministic round-robin per original',
    timing_runs_per_original_and_mode:1,inventory_sha256:sha(bytes),assets_sha256:Object.fromEntries([...assets].map(([p,a])=>[p,sha(a.body)])),
    requests:requests.filter(x=>!x.rejected),externalRequests,counts:{warmup:warm.length,timed:timed.length,color_only:colors.length},summary,...data};
  await writeFile(target,JSON.stringify(out,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify({summary,colors:data.colorCases.map(x=>Object.fromEntries([['id',x.id],...requested.map(m=>[m,{
    path:x.values[m].used,orientation:x.values[m].orientation,geometry:x.values[m].originalDimensions,byteMAE:x.values[m].pixelComparison?.mae}])]))},null,2));
} finally { await browser?.close(); await new Promise(resolve=>server.close(resolve)); }
