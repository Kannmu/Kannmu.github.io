// Build a compact, exact membership index from the site's frozen English bigrams.
// Both members must have varied uses on their own before an absent pair is interesting.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const source = new URL('../web-slop-index/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('references.json', source)));
const neighbors = new Map();
const pairs = new Set();
const minContexts = 16;
for (const id of ['hn', 'arxiv']) {
  const file = readFileSync(new URL(`reference-${id}.txt.gz`, source));
  if (createHash('sha256').update(file).digest('hex') !== manifest.sources[id].sha256) {
    throw new Error(`Unexpected reference digest for ${id}`);
  }
  for (const pair of gunzipSync(file).toString('utf8').trimEnd().split('\n')) {
    if (pairs.has(pair)) continue;
    pairs.add(pair);
    const [left, right] = pair.split(' ');
    for (const word of [left, right]) neighbors.set(word, (neighbors.get(word) || 0) + 1);
  }
}
const words = [...neighbors.keys()].filter(word => /^[a-z]{4,}$/.test(word) && neighbors.get(word) >= minContexts).sort();
const rows = new Map(words.map(word => [word, []]));
for (const pair of pairs) {
  const [left, right] = pair.split(' ');
  if (rows.has(left) && rows.has(right)) rows.get(left).push(right);
}
const data = Object.fromEntries([...rows].map(([word, next]) => [word, next.sort().join(' ')]));
const out = new URL('../../../docs/tools/reading-friction/pairs.json', import.meta.url);
const json = JSON.stringify({ minContexts, rows: data }) + '\n';
if (process.argv.includes('--check')) {
  if (readFileSync(out, 'utf8').trimEnd() !== json.trimEnd()) throw new Error('Rebuild the reading-friction pair index.');
} else writeFileSync(out, json);
console.log(`${words.length} eligible words, ${[...rows.values()].reduce((sum, row) => sum + row.length, 0)} observed pairs.`);
