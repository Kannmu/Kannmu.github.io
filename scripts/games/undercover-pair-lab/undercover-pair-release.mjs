import { lstatSync, realpathSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [, , input, ...extra] = process.argv;
const sourceOnly = input === '--source-only' && extra.length === 0;
if ((!input || extra.length || input === '--source-only' && !sourceOnly) && !sourceOnly) {
  console.error('Usage: node scripts/games/undercover-pair-lab/undercover-pair-release.mjs <SPS-DC project directory> | --source-only');
  process.exit(2);
}
const site = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const localRoot = resolve(process.env.KANNMU_LOCAL_ROOT || join(site, 'local'));
const source = join(localRoot, 'games', 'undercover-pair-lab', 'src');
const output = join(site, 'public', 'games', 'undercover-pair-lab');
const { makeDeck, readPool } = await import(pathToFileURL(join(source, 'engine.mjs')).href);
let dataFiles = [];
let pairCount = null;
if (!sourceOnly) {
  const upstream = resolve(input);
  const pairBytes = readFileSync(join(upstream, 'data/game_v4/pairs.json'));
  const pool = readPool(JSON.parse(pairBytes.toString('utf8')));
  const paper = readFileSync(join(upstream, 'paper/main.pdf'));
  if (paper.length < 1024 || !paper.subarray(0, 5).equals(Buffer.from('%PDF-')) ||
      !paper.subarray(-32).toString('ascii').includes('%%EOF')) throw new Error('Missing or incomplete paper PDF');
  const starter = makeDeck(pool, { seed: 'spsdc-starter-v4' }).deck;
  starter.pairs = starter.pairs.slice(0, 12);
  starter.categories = starter.categories.filter(category => starter.pairs.some(pair => pair.category === category.id));
  pairCount = pool.pairs.length;
  dataFiles = [
    ['pairs.json', pairBytes],
    ['sample-deck.json', `${JSON.stringify(starter, null, 2)}\n`],
    ['sps-dc.pdf', paper],
  ];
}
const sourceFiles = [
  ['app.mjs', readFileSync(join(source, 'app.mjs'))],
  ['engine.mjs', readFileSync(join(source, 'engine.mjs'))],
  ['style.css', readFileSync(join(source, 'style.css'))],
  ['card-back.svg', readFileSync(join(source, 'card-back.svg'))],
];
const stat = lstatSync(output);
if (!stat.isDirectory() || realpathSync(output) !== output) throw new Error(`Refusing to write through a linked Game output directory: ${output}`);
for (const [name] of [...sourceFiles, ...dataFiles]) {
  const path = join(output, name);
  const current = lstatSync(path, { throwIfNoEntry: false });
  if (current && (!current.isFile() || realpathSync(path) !== path)) throw new Error(`Refusing to overwrite a linked Game release file: ${path}`);
}
for (const [name, body] of [...sourceFiles, ...dataFiles]) writeFileSync(join(output, name), body);
console.log(sourceOnly
  ? 'Published the canonical local Undercover Game code files.'
  : `Published canonical local Game source and ${pairCount} SPS-DC pairs (12 starter rounds).`);
