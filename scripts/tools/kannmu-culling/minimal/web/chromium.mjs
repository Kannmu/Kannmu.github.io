// Stage A only. No path, option or evaluator for blind datasets is accepted here.
import { hostname, cpus } from 'node:os';
import { parseArgs } from 'node:util';
import { lockedFixtures } from './fixtures.mjs';
import { privateRoot, putPrivate, serialize } from './lib.mjs';
import { openPreview } from './preview.mjs';
import { CHROMIUM_FLAGS, launch } from './qa-utils.mjs';
import { folderGate, latencyGates, nativeGate, parityGate, thresholds } from './measure.mjs';

const { values } = parseArgs({ options: {
  'run-root': { type: 'string' }, fixtures: { type: 'string' }, out: { type: 'string', default: 'reports/stage_a_chromium.json' },
} });
if (!values['run-root'] || !values.fixtures) throw new Error('Usage: chromium.mjs --run-root PATH --fixtures PATH [--out PATH]');
if (process.platform !== 'linux' || hostname().toLowerCase() !== 'niulab-zero') throw new Error('Formal Chromium validation must run on NiuLab-Zero');
const root = await privateRoot(values['run-root']);
const preview = await openPreview({ runRoot: root });
const report = {
  schema: 'culling-stage-a-chromium/1', status: 'IN_PROGRESS',
  artifact: preview.artifact, resize_sha256: preview.resize_sha256, web_fingerprint_sha256: preview.fingerprint_sha256,
  host: hostname(), cpu: cpus()[0]?.model, browser_version: null, browser_flags: CHROMIUM_FLAGS, fixtures_sha256: null,
  started_utc: new Date().toISOString(), gates: Object.fromEntries(Object.keys(thresholds).map(id => [id, {
    status: 'NOT_RUN', pass: null, measured: null, threshold: thresholds[id],
  }])),
};
let browser;
const save = () => putPrivate(root, values.out, serialize(report));
function failed(id, error) {
  return { status: 'FAIL', pass: false, measured: error.measured ?? null, threshold: thresholds[id], error: String(error.message ?? error) };
}
try {
  const inputs = await lockedFixtures(root, values.fixtures, preview.artifact.ema_sha256);
  report.fixtures_sha256 = inputs.sha256;
  report.fixture_source_summary = {
    p2_orientation_and_icc: inputs.coverage,
    latency_largest_original_pixels: Math.max(...inputs.latency.map(({ width, height }) => width * height)),
    latency_largest_original_bytes: Math.max(...inputs.latency.map(row => row.file_bytes)),
    nested_l3_paths: inputs.folder.files.filter(row => row.path.includes('/')).length,
  };
  browser = await launch();
  report.browser_version = browser.version();
  await save();
  for (const [ids, check] of [[['P2'], parityGate], [['P3'], nativeGate], [['L1', 'L2'], latencyGates], [['L3'], folderGate]]) {
    try {
      const measurements = await check(browser, preview, inputs);
      if (ids.length === 1) report.gates[ids[0]] = measurements;
      else Object.assign(report.gates, measurements);
    } catch (error) {
      for (const id of ids) report.gates[id] = failed(id, error);
    }
    await save();
  }
  report.status = Object.values(report.gates).every(gate => gate.pass) ? 'PASS' : 'FAIL';
} catch (error) {
  report.status = 'BLOCKED';
  report.error = String(error.message ?? error);
} finally {
  report.finished_utc = new Date().toISOString();
  try { await save(); }
  finally {
    try { await browser?.close(); }
    finally { await preview.close(); }
  }
}
console.log(serialize({ status: report.status, chromium: report.browser_version, output: values.out,
  gate_status: Object.fromEntries(Object.entries(report.gates).map(([id, gate]) => [id, gate.status])) }));
if (report.status !== 'PASS') process.exitCode = 1;
