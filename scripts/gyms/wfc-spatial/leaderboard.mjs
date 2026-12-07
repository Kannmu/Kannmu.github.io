// Check archived trace integrity and replay active runs before generating the
// shared data for the localized pages and machine-readable leaderboard.
import {readFile, readdir, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {verifyTrace, traceRecords} from '../../../docs/gyms/wfc-spatial/replay.js';
import * as contract from '../../../docs/gyms/wfc-spatial/v2/contract.js';
import {episode} from '../../../docs/gyms/wfc-spatial/v2/episode.js';

const root = new URL('../../../docs/', import.meta.url), bench = new URL('gyms/wfc-spatial/', root);
const dir = new URL('results/', bench), target = new URL('_data/wfc_runs.json', root);
const json = async url => JSON.parse(await readFile(url, 'utf8'));
const checksum = bytes => createHash('sha256').update(bytes).digest('hex');
const {$defs: defs} = await json(new URL('spec/schema-v2.json', bench));
const rules = {...contract, defs, episode};
const reference = await json(new URL('spec/official-splits-v2.json', bench));
const rulesetHash = checksum(await readFile(new URL('spec/version-v2.json', bench)));
const comparable = ({batch_mode, embed_frames, ...settings}) => settings;
const nav = new Set(['nav_goal', 'vertical_nav', 'sensor_degraded']);
const round = (n, decimals) => Number(n.toFixed(decimals));
const mean = xs => xs.reduce((sum, n) => sum + n, 0) / xs.length;

function legacyMetrics(metrics) {
  const rounded = (value, decimals) => value === null ? null : round(value, decimals);
  return {
    SR: metrics.SR, topology_f1: rounded(metrics.topology_f1, 2),
    qa_accuracy: rounded(metrics.qa_accuracy, 3), dtg_m: rounded(metrics.DTG, 1),
    spl: rounded(metrics.SPL, 2), collision_rate: round(metrics.collision_rate, 3),
    distance_error_m: rounded(metrics.position_error_m, 1), heading_error_deg: rounded(metrics.heading_error_deg, 1),
    score: null
  };
}

const runs = [];
let updated_at = '';
for (const filename of (await readdir(dir)).sort()) {
  if (!filename.endsWith('.json') || filename === 'leaderboard.json') continue;
  const r = await json(new URL(filename, dir));
  assert.match(r.id, /^[a-z0-9][a-z0-9-]+$/);
  assert.equal(filename, r.id + '.json');
  for (const key of ['origin', 'model', 'reasoning', 'split', 'prompt']) assert.ok(typeof r[key] === 'string' && r[key].trim(), key);
  assert.ok(r.harness?.agent && r.harness?.playwright && r.harness?.chromium, 'Missing harness metadata');
  assert.equal(r.trace_file, r.id + '.jsonl');
  const bytes = await readFile(new URL(r.trace_file, dir));
  assert.equal(checksum(bytes), r.file_sha256);
  const rows = traceRecords(bytes.toString('utf8'));
  assert.ok(rows.length);
  assert.equal(rows.length, r.episodes);
  assert.equal(r.results.length, r.episodes);
  const version = rows[0].config.v;
  assert.ok(['1.0', '2.0'].includes(version), `Unrecognized ruleset: ${version}`);
  const archived = version === '1.0';
  const tier = archived ? null : rows[0].config.difficulty;
  if (!archived) {
    const suite = reference.splits[tier];
    assert.ok(suite && r.split === reference.protocol, 'V2 rankings require the published six-task protocol');
    assert.equal(r.benchmark_version, version);
    assert.equal(r.attempts_per_episode, 1);
    assert.equal(r.retries, 0);
    assert.equal(r.ruleset_sha256, rulesetHash);
    assert.deepEqual(rows.map(({config: {task, seed}}) => ({task, seed})), suite.episodes);
    assert.equal(checksum(suite.episodes.map(({task, seed}) => `${task},${seed}\n`).join('')), suite.sha256);
  }
  const tasks = [];
  let passed = 0;
  for (const [index, raw] of rows.entries()) {
    const {config, evaluation: ev} = raw;
    const row = r.results[index];
    assert.equal(config.v, version, 'Do not mix rule versions in a run');
    assert.equal(ev.benchmark_version, version);
    assert.deepEqual(row.config, config);
    assert.deepEqual(row.evaluation, ev);
    if (archived) {
      // Verify the original canonical fingerprints without running retired code.
      assert.equal(await contract.sha(config), ev.config_hash);
      assert.equal(await contract.sha({config_hash: ev.config_hash, steps: raw.steps, poses: raw.poses, reason: ev.reason}), ev.trace_sha256);
    } else {
      const replayed = await verifyTrace(raw, rules);
      for (const field of ['config', 'steps', 'poses', 'nodes', 'evaluation']) assert.deepEqual(replayed[field], raw[field], `${r.id}/${config.seed}/${field}`);
      const expected = rules.normalize({task: config.task, seed: config.seed, difficulty: tier}, defs);
      assert.deepEqual(comparable(config), comparable(expected), 'Ranked runs must use the tier’s complete default protocol');
      rules.validate(ev, defs.report, defs);
      if (row.assignment) assert.equal(row.assignment, episode(config, defs, () => {}, () => '').initial().task_prompt.text);
    }
    assert.ok(!Number.isNaN(Date.parse(ev.timestamp)));
    if (updated_at < ev.timestamp) updated_at = ev.timestamp;
    passed += ev.metrics.SR;
    const status = ev.metrics.SR ? 'passed' : ev.reason === 'BUDGET' ? 'timeout' : 'off_target';
    tasks.push({task: config.task, seed: config.seed, steps: ev.steps, status, ...(archived ? legacyMetrics(ev.metrics) : ev.metrics)});
  }
  assert.equal(passed / tasks.length, r.success_rate);
  const efficiencies = tasks.filter(task => nav.has(task.task) && task.spl !== null).map(task => task.spl);
  const score = archived ? null : round(mean(tasks.map(task => task.score)), 2);
  runs.push({id: r.id, origin: r.origin, model: r.model, reasoning: r.reasoning, verified: true, benchmark_version: version,
    tier, protocol: r.split, harness: r.harness.agent + ' + Playwright', harness_detail: r.harness,
    prompt: r.prompt, ...(r.system_prompt ? {system_prompt: r.system_prompt} : {}),
    episodes: r.episodes, passed, success_rate: round(r.success_rate, 3), score,
    average_steps: round(mean(tasks.map(task => task.steps)), 1), navigation_spl: efficiencies.length ? round(mean(efficiencies), 2) : null,
    record: 'results/' + filename, trace: 'results/' + r.trace_file, file_sha256: r.file_sha256, tasks});
}
// Primary ranks are per tier. A stable ID fixes the order of equal scores.
runs.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.id.localeCompare(b.id));
const summary = {schema_version: '2.0', updated_at, runs};
if (process.argv.includes('--write')) await writeFile(target, JSON.stringify(summary, null, 2) + '\n');
else assert.deepEqual(await json(target), summary, 'Stale ranking: verify the source then run with --write');
const archivedRuns = runs.filter(run => run.benchmark_version === '1.0');
console.log(`Checked ${archivedRuns.length} archived v1 runs (${archivedRuns.reduce((sum, run) => sum + run.episodes, 0)} episodes) and replayed ${runs.length - archivedRuns.length} ranked v2 runs.`);
