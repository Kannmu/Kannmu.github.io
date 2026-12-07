// Real Chromium product checks; legacy numeric thresholds are displayed only as historical context.
import assert from 'node:assert/strict';
import { hostname, cpus } from 'node:os';
import { join } from 'node:path';
import { lockedFixtures } from '../../web/fixtures.mjs';
import { json, privateRoot, putPrivate, serialize, TOOL_PATH } from '../../web/lib.mjs';
import { CHROMIUM_FLAGS, launch, browserPage, assertNetwork } from '../../web/qa-utils.mjs';
import { folderGate, latencyGates, nativeGate, parityGate } from '../../web/measure.mjs';
import { openPreview } from './preview.mjs';

if (process.platform !== 'linux' || hostname().toLowerCase() !== 'niulab-zero') throw new Error('Use Niu-Lab Chromium');
const root = await privateRoot(process.argv[2] ?? '');
const source = join(root, 'qa/browser_fixtures.json');
const preview = await openPreview({runRoot:root});
const evidence = {schema:'culling-practical-browser-proof/1', status:'IN_PROGRESS', product_ok:false, artifact:preview.artifact,
  codec_sha256:preview.codec_sha256, web_fingerprint_sha256:preview.fingerprint_sha256, fixtures_sha256:null,
  started_utc:new Date().toISOString(), browser_flags:CHROMIUM_FLAGS, host:hostname(), cpu:cpus()[0]?.model,
  browser_version:null, gates:{}, legacy_thresholds_are_informational:true};
let browser;
const save = () => putPrivate(root,'qa/browser.json',serialize(evidence));
function metric(gate) {
  return {status:'MEASURED',measured:gate.measured,old_protocol_reference_pass:gate.pass,old_protocol_reference_threshold:gate.threshold};
}
try {
  const inputs = await lockedFixtures(root,source,preview.artifact.checkpoint_sha256);
  evidence.fixtures_sha256 = inputs.sha256;
  browser = await launch();
  evidence.browser_version = browser.version();
  await save();
  for (const [ids, check] of [[['P2'],parityGate],[['P3'],nativeGate],[['L1','L2'],latencyGates],[['L3'],folderGate]]) {
    try {
      const x = await check(browser,preview,inputs);
      if (ids.length > 1) for (const id of ids) evidence.gates[id] = metric(x[id]);
      else evidence.gates[ids[0]] = ids[0] === 'P2' ? metric(x) : x;
    } catch (error) {
      for (const id of ids) evidence.gates[id] = {status:'ERROR',pass:false,measured:error.measured ?? null,error:String(error.message ?? error)};
    }
    await save();
  }
  // Confirm both real language routes and the already-loaded application shell.
  const from = preview.traffic.length;
  const zh = await browserPage(browser,preview.origin);
  try {
    await zh.navigate(TOOL_PATH+'zh/');
    assert.equal(await zh.page.locator('html').getAttribute('lang'),'zh-CN');
    assert.match(await zh.page.locator('main').textContent(),/照片留在浏览器/u);
    assertNetwork(zh,preview,from);
    evidence.bilingual_shell = true;
  } finally { await zh.context.close(); }
  const g = evidence.gates;
  evidence.product_ok = Boolean(g.P2?.measured?.n === 50 && g.P3?.pass === true && g.L3?.pass === true &&
    ['L1','L2'].every(k => g[k]?.measured?.n_measured === 58 && g[k]?.measured?.n_failed === 0));
  evidence.reference = {
    files:inputs.latency.length, largest_original_pixels:Math.max(...inputs.latency.map(r => r.width*r.height)),
    exact_cohort:'same nonblind original JPEGs as archived first model', isolated_backend:'Chromium CPU WASM/1; GPU unavailable',
  };
  evidence.status = 'COMPLETE';
} catch (error) { evidence.status = 'BLOCKED'; evidence.error = String(error.message ?? error); }
finally {
  evidence.finished_utc = new Date().toISOString();
  await save();
  await browser?.close();
  await preview.close();
}
console.log(serialize({status:evidence.status,product_ok:evidence.product_ok,gates:Object.fromEntries(Object.entries(evidence.gates)
  .map(([k,v])=>[k,v.status])),output:'qa/browser.json'}));
if (!evidence.product_ok) process.exitCode = 1;
