import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { makeDeck, readPool } from '../../../public/tools/undercover-pair-lab/engine.mjs';

const [, , project, ...extra] = process.argv;
if (!project || extra.length) {
  console.error('Usage: node scripts/tools/undercover-pair-lab/undercover-pair-release.mjs <SPS-DC project directory>');
  process.exit(2);
}
const bytes = readFileSync(resolve(project, 'data/game_v4/pairs.json'));
const pool = readPool(JSON.parse(bytes.toString('utf8')));
const paper = readFileSync(resolve(project, 'paper/main.pdf'));
if (paper.length < 1024 || !paper.subarray(0, 5).equals(Buffer.from('%PDF-')) ||
    !paper.subarray(-32).toString('ascii').includes('%%EOF')) throw new Error('Missing or incomplete paper PDF');

const starter = makeDeck(pool, { seed: 'spsdc-starter-v4' }).deck;
starter.pairs = starter.pairs.slice(0, 12);
starter.categories = starter.categories.filter((category) => starter.pairs.some((pair) => pair.category === category.id));
const site = new URL('../../../public/tools/undercover-pair-lab/', import.meta.url);
for (const [file, data] of [
  ['pairs.json', bytes], ['sample-deck.json', `${JSON.stringify(starter, null, 2)}\n`], ['sps-dc.pdf', paper],
]) writeFileSync(new URL(file, site), data);
console.log(`Staged ${pool.pairs.length} pairs from SPS-DC ${pool.version}, a ${starter.pairs.length}-round starter deck, and the compiled paper.`);
