import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {world, shortest} from '../../../docs/gyms/wfc-spatial/v2/world.js';
import {normalize} from '../../../docs/gyms/wfc-spatial/v2/contract.js';

const base = new URL('../../../docs/gyms/wfc-spatial/', import.meta.url);
const file = path => readFile(new URL(path, base));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

test('archived v1 schemas and original model results retain published bytes', async () => {
  const manifest = JSON.parse(await file('spec/version.json'));
  assert.equal(manifest.version, '1.0');
  for (const path of ['spec/schema.json', 'v1/world.js']) {
    assert.equal(digest(await file(path)), manifest.sha256[path], path);
  }
  const {splits} = JSON.parse(await file('spec/official-splits.json'));
  const seeds = new Set();
  for (const [name, {count, episodes, sha256}] of Object.entries(splits)) {
    assert.equal(count, Number(name.split('-')[1]));
    assert.equal(episodes.length, count);
    assert.equal(digest(episodes.map(({seed, difficulty}) => `${seed},${difficulty}\n`).join('')), sha256);
    for (const {seed} of episodes) {
      assert.ok(!seeds.has(seed));
      seeds.add(seed);
    }
  }
  assert.equal(seeds.size, 1250);
  const {runs} = JSON.parse(await readFile(new URL('../../../docs/_data/wfc_runs.json', import.meta.url)));
  for (const run of runs.filter(item => item.benchmark_version === '1.0')) {
    const record = JSON.parse(await file(`results/${run.id}.json`));
    const bytes = await file(`results/${record.trace_file}`);
    assert.equal(digest(bytes), record.file_sha256);
    assert.equal(bytes.toString('utf8').trim().split('\n').length, run.episodes);
  }
});

test('v2 generator keeps released geometry deterministic and connected', async () => {
  const {$defs: defs} = JSON.parse(await file('spec/schema-v2.json'));
  const config = normalize({v: '2.0', difficulty: 'standard', seed: '24607201', topo: 'acyclic'}, defs);
  const a = world(config), b = world(config);
  assert.deepEqual([...a.nodes], [...b.nodes]);
  assert.equal(shortest(a.nodes, a.nodes.keys().next().value).dist.size, a.nodes.size);
});
