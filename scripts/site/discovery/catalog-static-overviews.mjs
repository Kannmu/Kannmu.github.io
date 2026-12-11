import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import * as en from '../../../public/games/kannmu-dial/app/assets/en.mjs';
import * as zh from '../../../public/games/kannmu-dial/app/assets/zh.mjs';

const docs = new URL('../../../public/', import.meta.url);
const read = (file) => readFileSync(new URL(file, docs));
const json = (file) => JSON.parse(read(file));
const encode = (data) => `${JSON.stringify(data, null, 2)}\n`;
const tally = (values) => Object.fromEntries([...new Set(values)].sort().map((key) => [key, values.filter(value => value === key).length]));
const rank = (counts) => Object.entries(counts).sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1)).slice(0, 5);
const manifest = (snapshot_utc, data_schema_version, record_count, record_unit, aggregates, enums, top_items) =>
  ({ snapshot_utc, data_schema_version, record_count, record_unit, aggregates, enums, top_items });

function dialLocale({ meals, scenes }) {
  return {
    meal_buckets: Object.fromEntries(Object.entries(meals).map(([tags, text]) => [tags, text.split('|')])),
    scenes: scenes.map(([id, name, choices]) => choices ? { id, name, choices: choices.split('|') } : { id, name, uses_meal_buckets: true }),
  };
}

export function staticArtifacts() {
  const airport = json('tools/flight-planner/airports.json');
  const t = json('games/t-sim/data/index.json');
  const pair = json('games/undercover-pair-lab/pairs.json');
  const lexicon = ['words', 'phrases'].map((key) => {
    const path = `evidence-${key}.v1.json.gz`;
    const { rows, version } = JSON.parse(gunzipSync(read(`tools/reading-friction/${path}`)));
    return { kind: key, path, schema_version: version, record_count: Object.keys(rows).length };
  });
  const dial = {
    schema_version: 1,
    published_at: '2026-12-05T19:32:02Z',
    source: 'Kannmu Dial built-in en.mjs and zh.mjs option packs',
    locales: { en: dialLocale(en), 'zh-CN': dialLocale(zh) },
    meal_tags: { n: 'no heat', l: 'light', b: 'budget (USD 20 / CNY 30)', s: 'soup' },
  };
  const dialCounts = Object.fromEntries(Object.entries(dial.locales).map(([language, lib]) => [language, {
    scenes: lib.scenes.length,
    choices: Object.values(lib.meal_buckets).flat().length + lib.scenes.flatMap((scene) => scene.choices ?? []).length,
  }]));
  const symbols = t.symbols;
  const packed = symbols.flatMap((symbol) => symbol.days.map((row) => row.split('|')));
  if (packed.length !== t.scenarioCount) throw Error('T-Sim scenario count differs from the index rows');
  const dates = packed.map(([date]) => date).sort();
  const byCountry = tally(airport.airports.map((row) => row[5]));
  const tier = tally(airport.airports.map((row) => String(row[6])));
  const difficulty = tally(pair.pairs.map((row) => row.difficulty));
  const byCategory = tally(pair.pairs.map((row) => row.category));
  const rules = json('../src/data/site/reading_friction.json');
  const data = {
    'flight-planner': manifest(airport.published_at, airport.schema_version, airport.airports.length, 'scheduled-service airport',
      { by_country_or_territory: byCountry, by_tier: tier }, { country_or_territory: Object.keys(byCountry), tier: [1, 2, 3] }, rank(byCountry)),
    't-sim': manifest(t.generatedAt, t.v, packed.length, 'symbol-date-resolution scenario',
      { symbols: symbols.length, first_market_date: dates[0], last_market_date: dates.at(-1), by_pattern: tally(packed.map((row) => row[2])), by_resolution_code: tally(packed.map((row) => row[3])) },
      { kind: [...new Set(symbols.map((row) => row.kind))].sort(), board: [...new Set(symbols.map((row) => row.board))].sort(), resolution_code: ['1', '2'] },
      [...symbols].sort((a, b) => b.dayCount - a.dayCount).slice(0, 5).map(({ secid, name, dayCount }) => ({ secid, name, dayCount }))),
    'undercover-pair-lab': manifest('2026-11-30T14:36:49Z', pair.schema_version, pair.pairs.length, 'bilingual word pair',
      { pool_version: pair.version, by_difficulty: difficulty, by_category: byCategory },
      { difficulty: Object.keys(difficulty), category: Object.keys(byCategory), locale: ['en', 'zh-CN'] }, rank(byCategory)),
    'kannmu-dial': manifest(dial.published_at, dial.schema_version, Object.values(dialCounts).reduce((sum, locale) => sum + locale.choices, 0), 'built-in option in one locale',
      { by_locale: dialCounts }, { locale: Object.keys(dial.locales), scene: dial.locales.en.scenes.map(({ id }) => id) }, ['delivery', 'tea', 'movie', 'people']),
    'reading-friction': manifest('2026-12-01T07:12:47Z', rules.schema_version, rules.rules.length, 'local heuristic rule',
      { evidence: lexicon }, { evidence_kind: lexicon.map(({ kind }) => kind), rule_id: rules.rules.map(({ id }) => id) }, rules.rules.map(({ id, paper_measure }) => ({ id, paper_measure }))),
  };
  const games = Object.fromEntries(Object.entries(data).filter(([id]) => ['t-sim', 'undercover-pair-lab', 'kannmu-dial'].includes(id)));
  const tools = Object.fromEntries(Object.entries(data).filter(([id]) => !['t-sim', 'undercover-pair-lab', 'kannmu-dial'].includes(id)));
  return {
    '../src/data/site/tool_static_overviews.json': encode(tools),
    '../src/data/site/game_static_overviews.json': encode(games),
    'games/kannmu-dial/data.json': encode(dial),
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.length !== 3 || process.argv[2] !== '--write') {
    console.error('Usage: node scripts/site/discovery/catalog-static-overviews.mjs --write');
    process.exitCode = 2;
  } else {
    for (const [file, contents] of Object.entries(staticArtifacts())) writeFileSync(new URL(file, docs), contents);
  }
}
