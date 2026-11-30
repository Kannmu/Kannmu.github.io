import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collectOpenCode, collectOpenDesign, planSources } from './plans.mjs';

const alias = 'deepseek-v4.1-flash';
const canonical = 'deepseek/deepseek-v4.1-flash-1017';
const modelName = 'DeepSeek V4.1 Flash';
const note = `${modelName} has been upgraded to the October 17, 2026 update (1017).`;
const opencode = [['Go', 10], ['Go Plus', 40], ['Go Teams', 20]];
const opendesign = [['go', 'Go', 10, 8, 84, 55, 18, 120], ['plus', 'Go Plus', 20, 16, 168, 74, null, 160],
  ['pro', 'Go Pro', 100, 80, 840, 90, null, 360], ['max', 'Go Max', 200, 160, 1680, 150, null, 600]];

const json = (value, attr = 'type="application/ld+json"') => `<script ${attr}>${JSON.stringify(value)}</script>`;
const product = (brand, tiers, spec) => json({ '@type': 'Product', name: `${brand} Go`, offers: tiers.map(([name, fee]) => ({
  '@type': 'Offer', name: `${brand} ${name}`, price: String(fee), priceCurrency: 'USD', ...(spec ? {
    priceSpecification: { '@type': 'UnitPriceSpecification', price: String(fee), priceCurrency: 'USD',
      referenceQuantity: { value: 1, unitCode: 'MON' }, unitText: name === 'Go Teams' ? 'per member per month' : 'per month' },
  } : {}),
})) });
const codeRow = (id = alias, canonicalId = canonical, usage = { go: 100, 'go-plus': 200, 'go-teams': 105 }) => ({
  object: 'model', id, canonical_id: canonicalId, go: { monthly_usage: usage },
});
const catalog = (...data) => JSON.stringify({ object: 'list', data });
const codeDocs = '| **Go Teams** | **$20/member/month**, 2-member minimum | Each member has their own allowance |';
const multiplierRow = (name) => `<tr><th scope="row">${name}</th><td>0.5</td></tr>`;
const designCredits = (proof = note, name = modelName) => `<section id="allowances">
  <table class="allowance-table"><thead><tr><th>Plan</th></tr><tr><th>Monthly maximum</th>
  <th>Maximum credits per 7-day window</th><th>Maximum credits per 5-hour window</th></tr></thead>
  <tbody>${opendesign.map(([, label, fee, , , week, five]) => `<tr><th scope="row">${label}</th><td>$${fee}</td>
    <td>$1100</td><td>$0</td><td aria-hidden="true"></td><td>$1100</td><td>$${week}</td>
    <td>${five === null ? 'No limit window' : `$${five}`}</td></tr>`).join('')}</tbody></table>
  <div data-model-multipliers><table><tbody>${multiplierRow(`${name} Eco`)}${name ? multiplierRow(name) : ''}</tbody></table></div>
  <p class="rule-note">${proof}</p></section>`;
const designModel = (id = alias) => json({ '@type': 'SoftwareApplication', name: modelName, alternateName: id,
  provider: { name: 'OpenDesign Go' }, brand: { name: 'DeepSeek' }, offers: { price: '0.066', priceCurrency: 'USD' } });
const designUsageRow = (category, delta = 0) => `<div role="row" data-usage-model="deepseek-v4-1-flash:${category}">
  <span role="cell">${modelName}</span><span aria-hidden="true"></span><span role="cell"><span data-usage-value="go">145,600</span></span>
  <span role="cell">${opendesign.map(([tier, , , , , , , amount]) => `<span data-usage-value="${tier}">$${amount + delta}</span>`).join('')}</span></div>`;
const designPricing = (extra = '') => product('OpenDesign', opendesign.map(([, name, fee]) => [name, fee])) + json(
  opendesign.map(([tier, , priceUsd, introPriceUsd, yearly]) => ({ tier, monthly: { priceUsd, introPriceUsd }, yearly: { priceUsd: yearly } })),
  'type="application/json" data-pricing-analytics-tiers',
) + designUsageRow('regular') + designUsageRow('valley', 100) + extra;

function fetchFixture(overrides = {}) {
  const fixtures = {
    openCodeModels: catalog(codeRow()), openCodeDocs: codeDocs, openCodePricing: product('OpenCode', opencode, true),
    openDesignCredits: designCredits(), openDesignModel: designModel(), openDesignPricing: designPricing(), ...overrides,
  };
  return async (url) => {
    const key = Object.keys(planSources).find((key) => planSources[key] === url);
    assert.ok(key, `unexpected fetch: ${url}`);
    return fixtures[key];
  };
}

const empty = (status) => ({ status, offers: [], plans: [] });

test('OpenCode requires the exact canonical ID and separates seat billing from usage', async () => {
  const response = await collectOpenCode(fetchFixture());
  assert.equal(response.status, 'verified');
  assert.equal(response.modelId, alias);
  assert.deepEqual(response.plans, [
    { id: 'opencode-go', name: 'Go', monthly: 10, monthlyUsage: 100 },
    { id: 'opencode-go-plus', name: 'Go Plus', monthly: 40, monthlyUsage: 200 },
    { id: 'opencode-go-teams', name: 'Go Teams', monthly: 20, monthlyUsage: 105, perSeat: true, minSeats: 2 },
  ]);
});

test('OpenCode fails closed for renamed, revised, or removed aliases', async () => {
  for (const [content, status] of [
    [catalog(codeRow('new-alias')), 'unverified'], [catalog(codeRow(alias, 'deepseek/new-checkpoint')), 'unverified'],
    [catalog({ object: 'model', id: alias }), 'unverified'], [catalog(), 'not-listed'],
  ]) {
    assert.deepEqual(await collectOpenCode(fetchFixture({ openCodeModels: content })), empty(status));
  }
});

test('OpenCode rejects malformed evidence and conflicting billing', async () => {
  await assert.rejects(collectOpenCode(fetchFixture({ openCodeModels: '{' })), /invalid JSON/);
  await assert.rejects(collectOpenCode(fetchFixture({ openCodeModels: catalog(codeRow(alias, canonical, { go: 100 })) })), /monthly allowances/);
  await assert.rejects(collectOpenCode(fetchFixture({ openCodeDocs: codeDocs.replace('$20', '$50') })), /Teams minimum/);
});

test('OpenDesign joins exact revision proof, alias, fees and standard usage without claiming a pay-as-you-go rate', async () => {
  const response = await collectOpenDesign(fetchFixture({ openDesignPricing: designPricing(designUsageRow('regular')) }));
  assert.equal(response.status, 'verified');
  assert.equal(response.modelId, alias);
  assert.deepEqual(response.offers, []);
  assert.deepEqual(response.plans, opendesign.map(([tier, name, monthly, introMonthly, yearly, weeklyCredits, fiveHourCredits, monthlyUsage]) => ({
    id: tier === 'go' ? 'open-design-go' : `open-design-go-${tier}`, name, monthly, introMonthly, yearly, monthlyUsage, weeklyCredits,
    ...(fiveHourCredits === null ? {} : { fiveHourCredits }),
  })));
});

test('OpenDesign never borrows evidence from Eco, a different checkpoint, or a different alias', async () => {
  assert.deepEqual(await collectOpenDesign(fetchFixture({ openDesignCredits: designCredits(note, '') })), empty('not-listed'));
  assert.deepEqual(await collectOpenDesign(fetchFixture({ openDesignCredits: designCredits(note.replace('(1017)', '(1020)')) })), empty('unverified'));
  assert.deepEqual(await collectOpenDesign(fetchFixture({ openDesignCredits: designCredits(note.replace('Flash', 'Flash Eco')) })), empty('unverified'));
  assert.deepEqual(await collectOpenDesign(fetchFixture({ openDesignModel: designModel(`${alias}-eco`) })), empty('unverified'));
});

test('OpenDesign rejects schema drift, conflicts, and fallback HTML', async () => {
  await assert.rejects(collectOpenDesign(fetchFixture({ openDesignCredits: '<h1>OpenDesign Go</h1>' })), /model table/);
  await assert.rejects(collectOpenDesign(fetchFixture({ openDesignPricing: designPricing(designUsageRow('regular', 1)) })), /conflicting model allowances/);
  await assert.rejects(collectOpenDesign(fetchFixture({ openDesignPricing: designPricing().replace('"priceUsd":10,', '"priceUsd":11,') })), /conflicting regular fee/);
});
