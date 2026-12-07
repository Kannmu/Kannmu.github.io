// Freeze a single preprocessing mode after the paired, model-free diagnosis.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { openAsBlob } from 'node:fs';
import { readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { hostname } from 'node:os';
import { join, relative, sep } from 'node:path';
import { DEFAULT_SIDE, DEFAULT_PADDING, inspectPhoto, webCodecsTarget } from './practical-preprocess.mjs';

const [experiment]=process.argv.slice(2);
assert.equal(hostname(),'NiuLab-Zero');
process.umask(0o077);
const root=await realpath(experiment), practical=await realpath(join(root,'practical'));
assert.equal(practical,join(root,'practical'));
assert.equal((await stat(practical)).mode&0o077,0);
const reports=join(practical,'codec/reports');
const file=async p=>{const bytes=await readFile(p);return {p,bytes,sha256:createHash('sha256').update(bytes).digest('hex')};};
const json=async p=>{const f=await file(p);return {...f,report:JSON.parse(f.bytes)};};
const inv=await json(join(root,'qa/original_inventory.json'));
const hints=await json(join(reports,'native-first.json'));
const dct=await json(join(reports,'dct-comparison.json'));
const correctness=await json(join(reports,'guard-correctness.json'));
const src=await file(new URL('./practical-preprocess.mjs',import.meta.url));
const labels=[inv.report.latency,inv.report.warmup];
assert.deepEqual(labels.map(r=>r.length),[58,3]);
for(const {report:r} of [hints,dct]) {
  assert.equal(r.diagnostic,true);assert.equal(r.model_inference,false);assert.equal(r.inventory_sha256,inv.sha256);
  assert.equal(r.side,DEFAULT_SIDE);assert.deepEqual(r.padding,DEFAULT_PADDING);assert.equal(r.timing_runs_per_original_and_mode,1);
  assert.equal(r.externalRequests,0);assert.equal(r.counts.timed,58);assert.equal(r.counts.warmup,3);
  assert.deepEqual(labels[0].map(x=>x.sha256),r.timed.map(x=>x.sha256));
  assert.deepEqual(labels[1].map(x=>x.sha256),r.warmup.map(x=>x.sha256));
}
assert.ok(correctness.report.correctness_only);
const c=correctness.report.results;
assert.deepEqual(c.filter(x=>x.mode==='native-webcodecs'&&x.test==='synthetic-jpeg-orientation').map(x=>x.orientation),[1,2,3,4,5,6,7,8]);
assert.ok(c.some(x=>x.test==='small-jpeg-uses-full-decode'&&x.used==='native-full'));
const correlations=[];
// The fast-path guard was added after the comparison only to exclude undersampled results in smaller/unusual inputs.
// Verify it does not change routing or dimensions for a single measured original or warm-up.
for(const [a,b] of [[labels[0],dct.report.timed],[labels[1],dct.report.warmup]]) {
  for(const [i,x] of a.entries()) {
    const path=await realpath(x.path);
    assert.ok(path===x.path&&path.startsWith(join(root,'qa/originals')+sep));
    const header=await inspectPhoto(await openAsBlob(path));
    const target=webCodecsTarget(header,DEFAULT_SIDE);
    const recorded=b[i].values['native-webcodecs'];
    assert.equal(recorded.used,'native-webcodecs');
    assert.ok(target);
    assert.deepEqual(recorded.decodedDimensions,[Math.ceil(header.width/8),Math.ceil(header.height/8)]);
    assert.ok(recorded.decodedDimensions[0]>=target.desiredWidth&&recorded.decodedDimensions[1]>=target.desiredHeight);
    correlations.push({id:x.id,sha256:x.sha256,desired:[target.desiredWidth,target.desiredHeight],decoded:recorded.decodedDimensions});
  }
}
const mode='native-webcodecs', compare=dct.report.summary;
for(const k of ['median','p95','max']) {
  assert.ok(compare[mode].overall[k]<compare['native-full'].overall[k] && compare[mode].overall[k]<compare['wasm-dct'].overall[k]);
}
const faster=dct.report.timed.filter(p=>p.values[mode].wallMilliseconds<p.values['native-full'].wallMilliseconds).length;
const evidence=[hints,dct,correctness].map(x=>({file:relative(practical,x.p),sha256:x.sha256}));
const report={schema:'kannmu-culling-practical-codec-lock/1',status:'LOCKED_PREPROCESSING',
  module:'practical-preprocess.mjs',source_sha256:src.sha256,
  options:{side:DEFAULT_SIDE,padding:DEFAULT_PADDING,mode,canvasQuality:'high'}, use_guard:true,
  guards:{jpeg_bits:8,jpeg_component_counts:[1,3],jpeg_sof:[192,193,194],maximum_bytes:128*1024*1024,maximum_pixels:160_000_000,
    maximum_edge:16384,minimum_source_edge_for_dct:8,
    criterion:'ceil(rawWidth/8) >= desiredWidth and ceil(rawHeight/8) >= desiredHeight and desiredWidth*desiredHeight*16 < rawWidth*rawHeight',
    desiredDimensions:'integer half-up full-frame 192 fit, reversed into encoded axes for EXIF 5–8'},
  fallback:'native-full',frame_contract:'full frame, center-floor letterbox, sRGB Canvas, original retained for preview',
  profiling_only:{without_model:true,measured:58,disjoint_warmups:3,webcodecs_faster_than_native_full:faster,
    modes:compare,browser:dct.report.chromium,inventory_sha256:inv.sha256,evidence,
    final_guard_agrees_with_measured_routes:correlations.length,per_original_guard:correlations},
  deployment:{codec_wasm_assets:[],no_photo_upload_route:true},
  caveats:['The reported numbers are preprocessing only; use the browser and selected model for end to end.',
    'A progressive JPEG still needs entropy decoding. 149 MP remains a clear tail outlier.',
    'Browser and Python are not byte-exact, so measure model-score consistency independently.']};
const out=join(practical,'codec_lock.json');
await writeFile(out,JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
console.log(JSON.stringify({lock:out,source_sha256:src.sha256,selected:mode,route_attestation:correlations.length,all_timed_faster:faster},null,2));
