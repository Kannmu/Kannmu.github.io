// Maintainer command. Recompute published records before generating the data
// used by both localized pages and the machine-readable leaderboard.
import {readFile, readdir, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import * as legacy from '../../docs/benchmarks/wfc-spatial/v1/contract.js';
import {episode as legacyEpisode} from '../../docs/benchmarks/wfc-spatial/v1/episode.js';
import {verifyTrace, traceRecords} from '../../docs/benchmarks/wfc-spatial/replay.js';

const root = new URL('../../docs/', import.meta.url), bench = new URL('benchmarks/wfc-spatial/', root);
const dir = new URL('results/', bench), target = new URL('_data/wfc_runs.json', root);
const json = async url => JSON.parse(await readFile(url, 'utf8'));
const checksum = bytes => createHash('sha256').update(bytes).digest('hex');
const defs1 = (await json(new URL('spec/schema.json', bench))).$defs;
const engines = new Map([['1.0', {...legacy, defs: defs1, episode: legacyEpisode}]]);
const reference = await json(new URL('spec/official-splits-v2.json', bench));
const comparable = ({batch_mode, embed_frames, ...rules}) => rules;
const nav = new Set(['nav_goal', 'vertical_nav', 'sensor_degraded']);
const round = (n, decimals) => Number(n.toFixed(decimals));
const mean = xs => xs.reduce((sum, n) => sum + n, 0) / xs.length;
async function engine(version) {
  assert.ok(['1.0', '2.0'].includes(version), `Unknown rule version: ${version}`);
  if (!engines.has(version)) {
    const [contract, {episode}, spec] = await Promise.all([
      import('../../docs/benchmarks/wfc-spatial/v2/contract.js'), import('../../docs/benchmarks/wfc-spatial/v2/episode.js'),
      json(new URL('spec/schema-v2.json', bench))
    ]);
    engines.set(version, {...contract, episode, defs: spec.$defs});
  }
  return engines.get(version);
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
  const version = rows[0].config.v;
  const rules = await engine(version);
  const tier = version === '2.0' ? rows[0].config.difficulty : null;
  const suite = version === '2.0' ? reference.splits[tier] : null;
  if (version === '2.0') {
    assert.ok(suite && r.split === reference.protocol, 'V2 rankings require the published six-task protocol');
    assert.equal(r.benchmark_version, version);
    assert.equal(r.attempts_per_episode, 1);
    assert.equal(r.retries, 0);
    const manifest = await readFile(new URL('spec/version-v2.json', bench));
    assert.equal(r.ruleset_sha256, checksum(manifest));
    assert.deepEqual(rows.map(({config: {task, seed}}) => ({task, seed})), suite.episodes);
    assert.equal(checksum(suite.episodes.map(({task, seed}) => `${task},${seed}\n`).join('')), suite.sha256);
  }
  const tasks = [];
  let passed = 0;
  for (const [index, raw] of rows.entries()) {
    assert.equal(raw.config.v, version, 'Do not mix rule versions in a run');
    const {config, evaluation: ev, poses, nodes, steps} = await verifyTrace(raw, rules);
    const row = r.results[index];
    assert.deepEqual(config, raw.config);
    assert.deepEqual(row.config, config);
    if (suite) {
      const expected = rules.normalize({task: config.task, seed: config.seed, difficulty: tier}, rules.defs);
      assert.deepEqual(comparable(config), comparable(expected), 'Ranked runs must use the tier’s complete default protocol');
      rules.validate(ev, rules.defs.report, rules.defs);
    }
    if (row.assignment) {
      const preview = rules.episode(config, rules.defs, () => {}, () => '');
      assert.equal(row.assignment, preview.initial().task_prompt.text);
    }
    assert.deepEqual(raw.steps, steps);
    assert.deepEqual(raw.poses, poses);
    assert.deepEqual(raw.nodes, nodes);
    assert.deepEqual(raw.evaluation, ev, `${r.id}/${config.seed}`);
    assert.deepEqual(row.evaluation, raw.evaluation);
    assert.ok(!Number.isNaN(Date.parse(ev.timestamp)));
    if (updated_at < ev.timestamp) updated_at = ev.timestamp;
    passed += ev.metrics.SR;
    const status = ev.metrics.SR ? 'passed' : ev.reason === 'BUDGET' ? 'timeout' : 'off_target';
    const details = version === '1.0' ? {
      SR: ev.metrics.SR, topology_f1: ev.metrics.topology_f1 === null ? null : round(ev.metrics.topology_f1, 2),
      qa_accuracy: ev.metrics.qa_accuracy === null ? null : round(ev.metrics.qa_accuracy, 3),
      dtg_m: ev.metrics.DTG === null ? null : round(ev.metrics.DTG, 1),
      spl: ev.metrics.SPL === null ? null : round(ev.metrics.SPL, 2), collision_rate: round(ev.metrics.collision_rate, 3),
      distance_error_m: ev.metrics.position_error_m === null ? null : round(ev.metrics.position_error_m, 1),
      heading_error_deg: ev.metrics.heading_error_deg === null ? null : round(ev.metrics.heading_error_deg, 1), score: null
    } : ev.metrics;
    tasks.push({task: config.task, seed: config.seed, steps: ev.steps, status, ...details});
  }
  assert.equal(tasks.length, r.episodes);
  assert.equal(r.results.length, r.episodes);
  assert.equal(passed / tasks.length, r.success_rate);
  const efficiencies = tasks.filter(task => nav.has(task.task) && task.spl !== null).map(task => task.spl);
  const score = suite ? round(mean(tasks.map(task => task.score)), 2) : null;
  runs.push({id: r.id, origin: r.origin, model: r.model, reasoning: r.reasoning, verified: true, benchmark_version: version,
    tier, protocol: r.split, harness: r.harness.agent + ' + Playwright', harness_detail: r.harness,
    prompt: r.prompt, ...(r.system_prompt ? {system_prompt: r.system_prompt} : {}),
    episodes: r.episodes, passed, success_rate: round(r.success_rate, 3), score,
    average_steps: round(mean(tasks.map(task => task.steps)), 1), navigation_spl: efficiencies.length ? round(mean(efficiencies), 2) : null,
    record: 'results/' + filename, trace: 'results/' + r.trace_file, file_sha256: r.file_sha256, tasks});
}
// Primary ranks are per tier; a stable ID makes equal displayed scores reproducible.
runs.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.id.localeCompare(b.id));
const summary = {schema_version: '2.0', updated_at, runs};
if (process.argv.includes('--write')) await writeFile(target, JSON.stringify(summary, null, 2) + '\n');
else assert.equal(legacy.canonical(await json(target)), legacy.canonical(summary), 'Stale ranking: verify the source then run with --write');
console.log(`Verified ${runs.length} maintainer run(s), ${runs.reduce((sum, run) => sum + run.episodes, 0)} episodes; ${runs.filter(run => run.score !== null).length} v2 ranked run(s). No scores uploaded.`);
