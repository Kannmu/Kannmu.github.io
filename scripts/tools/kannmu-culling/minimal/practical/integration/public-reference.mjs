// Measure unmodified public scoring code privately on the same originals; no release or blind inputs.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { hostname } from 'node:os';
import { readFile } from 'node:fs/promises';
import { extname, join, relative, resolve } from 'node:path';
import { digest, json, putPrivate, privateRoot, safeName, serialize, TOOL_PATH } from '../../web/lib.mjs';
import { launch, distribution } from '../../web/qa-utils.mjs';

const [rootArg, sourceArg] = process.argv.slice(2);
assert.ok(rootArg && sourceArg && hostname().toLowerCase() === 'niulab-zero');
const root = await privateRoot(rootArg);
const source = resolve(sourceArg);
const it = await json(join(root,'qa/browser_fixtures.json'));
const proof = await json(join(root,'qa/browser.json'));
const stage = await json(join(root,'web-stage/stage.json'));
const original = await json(join(root,'baselines/public.json'));
const publicSHA = 'a3fcd260ab721144169568135142321f31984fdd0dc2697802d8489b60b00f2d';
const media = {'.html':'text/html;charset=utf-8','.mjs':'text/javascript;charset=utf-8','.wasm':'application/wasm',
  '.onnx':'application/octet-stream','.json':'application/json;charset=utf-8'};
assert.equal(original.sha256,publicSHA);
const onnx = await readFile(join(root,'baselines/public.onnx'));
assert.equal(digest(onnx),publicSHA);
const binaries = new Map([[TOOL_PATH+'qa.html',Buffer.from('<!doctype html><meta charset=utf-8><title>Nonblind runtime comparison</title><input type=file multiple id=timed><input type=file multiple id=warmup>')],
  [TOOL_PATH+original.artifact,onnx],[TOOL_PATH+'model.json',Buffer.from(serialize(original))]]);
const entries = ['model.mjs','photo-ops.mjs','area-rgb.mjs','rank.mjs','worker.mjs','../shared/local-photo.mjs'];
const fromPath = (name) => resolve(source,TOOL_PATH.slice(1),name);
for (const name of entries) {
  const path = fromPath(name);
  assert.ok(safeName(relative(source,path)));
  binaries.set('/'+relative(source,path),await readFile(path));
}
for (const [filename, identity] of Object.entries(stage.files)) {
  if (!filename.startsWith(TOOL_PATH.slice(1)+'runtime/ort/') || !['.mjs','.wasm'].includes(extname(filename))) continue;
  const raw = await readFile(join(root,'web-stage/site',filename));
  assert.equal(digest(raw),identity);
  binaries.set('/'+filename,raw);  // identical pinned ORT distribution
}
const traffic = [];
const web = createServer((req,res) => {
  const data = binaries.get(req.url);
  traffic.push({method:req.method,known:!!data});
  if (!data || req.method !== 'GET' || req.headers['content-length'] || req.headers['transfer-encoding']) return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':media[extname(req.url)],'Content-Length':data.length,
    'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self';"});
  res.end(data);
});
await new Promise((ok,no) => {web.once('error',no);web.listen(0,'127.0.0.1',ok);});
let browser;
try {
  const url=`http://127.0.0.1:${web.address().port}`;
  browser=await launch();
  assert.equal(browser.version(),proof.browser_version);
  const context=await browser.newContext({serviceWorkers:'block'});
  const external=[];
  await context.route('**/*',route => {
    if (!route.request().url().startsWith(url+'/')) {external.push(route.request().method());return route.abort();}
    return route.continue();
  });
  const tab=await context.newPage();
  const errs=[];tab.on('pageerror',err=>errs.push(String(err)));
  await tab.goto(url+TOOL_PATH+'qa.html');
  await tab.locator('#timed').setInputFiles(it.latency.map(x=>x.path));
  await tab.locator('#warmup').setInputFiles(it.warmup.map(x=>x.path));
  const found=await tab.evaluate(async u=>{
    const {openProcessor}=await import(u+'rank.mjs');
    const p=await openProcessor();
    try {
      const start=performance.now(), version=await p.run('load'),cold=performance.now()-start;
      for(const blob of document.querySelector('#warmup').files) await p.run('score',blob);
      const result=[];
      for(const blob of document.querySelector('#timed').files) {
        const t=performance.now();
        try {
          const {score}=await p.run('score',blob);
          result.push({ms:performance.now()-t,score});
        } catch(e) {result.push({reason:e.code ?? e.message,failed_after_ms:performance.now()-t});}
      }
      return {result,version,cold};
    } finally {p.close();}
  },TOOL_PATH);
  const reference=new Map(proof.gates.L1.measured.raw.map(x=>[x.sha256,x.milliseconds]));
  assert.equal(found.version,original.version);
  assert.equal(found.result.length,58);
  assert.deepEqual(errs,[]); assert.deepEqual(external,[]);
  // Chromium may request favicon automatically. All scored photos stayed inside the browser.
  assert.ok(traffic.every(x=>x.method==='GET'));
  const rows=it.latency.map((row,i)=>({id:row.id,sha256:row.sha256,...found.result[i],candidate_ms:reference.get(row.sha256)}));
  const common=rows.filter(x=>Number.isFinite(x.ms));
  const old=distribution(common.map(x=>x.ms)), current=distribution(common.map(x=>x.candidate_ms));
  const result={protocol:'nonblind late performance reference; no model/codec selection or blind rerun',
    browser:browser.version(),wasm_threads:1,disable_gpu:true,source_uses_original_published_size_caps:true,
    public_model_sha256:publicSHA,candidate_model_sha256:proof.artifact.sha256,
    served_asset_sha256:Object.fromEntries([...binaries.entries()].map(([key,bytes])=>[key,digest(bytes)])),
    total_originals:rows.length,public_scored:common.length,public_skipped:rows.length-common.length,
    public_wasm_cold_loopback_ms:found.cold,common_scored_variants_ms:{public:old,practical:current},
    raw:rows};
  await putPrivate(root,'qa/public_browser_reference.json',serialize(result));
  console.log(serialize({public_scored:common.length,public_rejected:rows.filter(x=>x.reason).map(x=>x.reason),
    common_scored_variants_ms:result.common_scored_variants_ms}));
  await context.close();
} finally { await browser?.close(); await new Promise(ok=>web.close(ok)); }
