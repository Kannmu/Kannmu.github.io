import assert from 'node:assert/strict';
import test from 'node:test';
import { collectZenMux } from './zenmux.mjs';

const id = 'deepseek/deepseek-v4.1-flash';
const title = 'DeepSeek: DeepSeek V4.1 Flash 1017';
const day = '2026-10-17';
const catalogUrl = 'https://zenmux.ai/api/v1/models';
const modelUrl = `https://zenmux.ai/${id}`;
const model = { id, display_name: title, publish_time: day };
const older = { id: 'deepseek/deepseek-v4-flash', display_name: 'DeepSeek: DeepSeek V4 Flash 0731', publish_time: '2026-07-31' };
const cls = part => `ModelDetailPage_${part}__testhash`;
const rate = (text, preDiscount, unit = '/ M tokens', tag = 'em') =>
  `<del>${preDiscount}</del><strong>${text}</strong><${tag}>${unit}</${tag}>`;
const row = (slug, name, input, output, cached, unit) => `<div class="${cls('providerRow')}">
  <a class="${cls('providerTitle')}" href="/provider/${slug}">${name}</a>
  <div class="${cls('providerSlugLine')}"><span>${slug}</span><span>Copy</span></div>
  <span class="${cls('priceCell')}">${rate(input, '$0.15-0.3', unit)}</span>
  <span class="${cls('priceCell')}">${rate(output, '$0.6-1.2')}</span>
  <span class="${cls('cachePriceCell')}">
    <span class="${cls('cachePriceRow')}"><em>Write:</em><span class="${cls('cachePriceValue')}">${rate('-', '-', undefined, 'small')}</span></span>
    <span class="${cls('cachePriceRow')}"><em>Read:</em><span class="${cls('cachePriceValue')}">${rate(cached, '0.003-0.006', undefined, 'small')}</span></span>
  </span>
</div>`;
const render = (rows, modelTitle = title, published = day) => `<!doctype html>
<div class="${cls('heroHeading')}">
  <h1>${modelTitle}<span class="${cls('heroTags')}">Active 50% OFF</span></h1>
  <div class="${cls('slugAlias')}"><span>${id}</span><span>Copy</span></div>
</div>
<div class="${cls('factItem')}"><span class="${cls('factLabel')}">Publish time</span><span class="${cls('factValue')}">${published}</span></div>
<div class="${cls('providerTable')}">
  <div class="${cls('providerHead')}"><span>Provider</span><span>Cache Hit Rate</span><button>Input</button><button>Output</button><span>Cache read</span><span>Context</span></div>
  ${rows}
</div>`;
const deepseek = row('deepseek', 'DeepSeek', '$<!-- -->0.075-0.15', '$0.3-0.6', '0.0015-0.003');
const run = (models, html = render(deepseek)) => collectZenMux(async url => {
  if (url === catalogUrl) return JSON.stringify({ data: models });
  assert.equal(url, modelUrl);
  assert.ok(html, 'unexpected fetch of the model page');
  return html;
});

test('uses coherent published provider rates, not list prices or status badge', async () => {
  const alibaba = row('alibaba', 'Alibaba Cloud', '$0.075-0.15', '$0.3-0.6', '0.0075-0.015');
  const result = await run([older, model], render(deepseek + alibaba));
  assert.equal(result.status, 'verified');
  assert.equal(result.modelId, id);
  assert.deepEqual(result.plans, []);
  assert.deepEqual(result.offers, [
    { id: 'zenmux-deepseek', name: 'DeepSeek', route: 'deepseek', modelId: id, currency: 'USD', mode: 'live',
      rates: { input: 0.075, output: 0.3, cachedInput: 0.0015 }, schedule: 'range',
      peakRates: { input: 0.15, output: 0.6, cachedInput: 0.003 } },
    { id: 'zenmux-alibaba', name: 'Alibaba Cloud', route: 'alibaba', modelId: id, currency: 'USD', mode: 'live',
      rates: { input: 0.075, output: 0.3, cachedInput: 0.0075 }, schedule: 'range',
      peakRates: { input: 0.15, output: 0.6, cachedInput: 0.015 } },
  ]);
});

test('keeps fixed prices fixed and does not turn absent cache reads into free reads', async () => {
  const { offers: [offer] } = await run([model], render(row('baidu', 'Baidu', '$0.15', '$0.6', '-')));
  assert.deepEqual(offer.rates, { input: 0.15, output: 0.6, cachedInput: null });
  assert.equal(offer.schedule, undefined);
  assert.equal(offer.peakRates, undefined);
});

test('does not match V4 0731, a rolling alias without exact evidence, or a stale detail page', async () => {
  assert.deepEqual(await run([older], ''), { status: 'not-listed', offers: [], plans: [] });
  const unverified = { status: 'unverified', modelId: id, offers: [], plans: [] };
  assert.deepEqual(await run([{ ...model, display_name: 'DeepSeek: DeepSeek V4.1 Flash' }], ''), unverified);
  assert.deepEqual(await run([{ ...model, publish_time: '2026-11-30' }], ''), unverified);
  assert.deepEqual(await run([model], render(deepseek, title, '2026-11-30')), unverified);
  assert.deepEqual(await run([model], render(deepseek, 'DeepSeek: DeepSeek V4.1 Flash 1130')), unverified);
});

test('throws rather than silently accepting schema, price-unit or provider changes', async () => {
  await assert.rejects(run([], ''), /Unexpected ZenMux catalog/);
  await assert.rejects(run([model, model], ''), /Unexpected ZenMux target record/);
  await assert.rejects(run([model], '<h1>Bad upstream page</h1>'), /Unexpected ZenMux model heading/);
  await assert.rejects(run([model], render(deepseek + deepseek)), /duplicate ZenMux provider route/);
  await assert.rejects(run([model], render(row('deepseek', 'DeepSeek', '$0.075', '$0.3', '0.0015', '/ tokens'))), /Unexpected ZenMux price unit/);
  await assert.rejects(run([model], render(row('deepseek', 'DeepSeek', '$0.15-0.075', '$0.3', '0.0015'))), /Invalid ZenMux token rate range/);
});
