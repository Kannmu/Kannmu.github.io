import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { csvCell, defaults, estimate, outdated, rankModels, settings, updateQuery } from '../../../public/tools/ai-model-scout/ranking.mjs';

const model = (id, codingScore, rate, rating = null) => ({
  id, name: id, maker: 'Example vendor', codingScore,
  writing: rating === null ? null : { rating },
  price: rate === null ? null : { input: rate, output: rate * 2 },
});
const models = [model('best', 99, null, 1400), model('decent', 95, 3, 1450), model('bargain', 91, 0.5, 1300), model('outside', 90.9, 0.1), model('no-coding', null, 0.1, 1550)];
const rank = (view, extra = {}) => rankModels(models, { ...defaults, view, ...extra });
const ids = ({ rows }) => rows.map(({ model: row }) => row.id);

test('writing and coding order by different evidence; no pricing requirement', () => {
  assert.deepEqual(ids(rank('writing')), ['no-coding', 'decent', 'best', 'bargain']);
  assert.deepEqual(ids(rank('coding')), ['best', 'decent', 'bargain', 'outside']);
});

test('value ranks cheapest only inside the quality gap against the strongest model', () => {
  assert.equal(rank('value').cutoff, 91);
  assert.deepEqual(ids(rank('value')), ['bargain', 'decent']);
  assert.deepEqual(ids(rank('value', { gap: 4 })), ['decent']);
  assert.deepEqual(ids(rank('value', { gap: 15 })), ['outside', 'bargain', 'decent']);
  const searched = rank('value', { q: 'deCent' });
  assert.equal(searched.cutoff, 91);
  assert.equal(searched.eligible, 2);
  assert.equal(searched.rows[0].rank, 2);
});

test('different workloads can reverse which model is cheapest; undisclosed rates stay null', () => {
  assert.equal(estimate({ input: 2, output: 15 }, 10, 2), 5);
  assert.equal(estimate(null, 10, 2), null);
  assert.equal(estimate({ input: 0.5, output: undefined }, 10, 2), null);
  const options = [model('low-prompt', 94, 1), model('low-completion', 95, 1)];
  options[0].price = { input: 1, output: 10 };
  options[1].price = { input: 5, output: 1 };
  assert.deepEqual(ids(rankModels(options, { ...defaults, view: 'value', input: 100, output: 1 })), ['low-prompt', 'low-completion']);
  assert.deepEqual(ids(rankModels(options, { ...defaults, view: 'value', input: 1, output: 100 })), ['low-completion', 'low-prompt']);
});

test('shareable filters round-trip and clamp invalid URL options', () => {
  const params = new URLSearchParams('view=other&in=99999&out=-1&gap=30&q=%20Gemini%20');
  assert.deepEqual(settings(params), { ...defaults, q: 'Gemini', input: 1000, output: 1 });
  const custom = { ...defaults, q: '中文', view: 'value', output: 12, gap: 4 };
  assert.deepEqual(settings(updateQuery(new URLSearchParams(), custom)), custom);
  assert.equal(updateQuery(new URLSearchParams('view=coding&in=6&utm_source=example'), defaults).toString(), 'utm_source=example');
});

test('CSV safely quotes model labels and neutralizes spreadsheet expressions', () => {
  assert.equal(csvCell('A, "B"'), '"A, ""B"""');
  assert.equal(csvCell('=example()'), '"\'=example()"');
  assert.equal(csvCell(null), '""');
});

test('freshness checks distinguish published benchmarks from prices', () => {
  const now = Date.parse('2026-11-29T00:00:00Z');
  assert.equal(outdated({ pricing: '2026-11-28', writing: '2026-11-16' }, now), false);
  assert.equal(outdated({ pricing: '2026-11-21', writing: '2026-11-27' }, now), true);
  assert.equal(outdated({ pricing: '2026-11-28', webdev: '2026-11-14' }, now), true);
});

test('initial server-rendered leaders agree with browser rankings for the shipped snapshot', () => {
  const snapshot = JSON.parse(readFileSync(new URL('../../../src/data/site/ai_model_scout.json', import.meta.url), 'utf8'));
  assert.equal(snapshot.version, 1);
  assert.ok(snapshot.models.length >= 100);
  for (const view of ['writing', 'coding', 'value']) {
    const { rows } = rankModels(snapshot.models, { ...defaults, view });
    assert.ok(rows.length, `Expected real ${view} results`);
    assert.equal(rows[0].model.id, snapshot.leaders[view], `Incorrect ${view} leader`);
  }
  for (const result of snapshot.models) {
    const cost = estimate(result.price, defaults.input, defaults.output);
    if (cost === null) assert.equal(result.defaultCost, null);
    else assert.ok(Math.abs(cost - result.defaultCost) < 0.00001, result.id);
  }
});
