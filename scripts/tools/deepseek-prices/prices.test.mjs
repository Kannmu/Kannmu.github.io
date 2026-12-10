import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_USAGE, planTotal, quote, rankApi } from '../../../public/tools/deepseek-prices/compare.mjs';
import { officialPrice, openRouterPrices, ROUTER_ID } from './api.mjs';
import { collectSnapshot } from './refresh.mjs';

const official = `<table>
  <tr><td colspan="3">MODEL</td><td>deepseek-v4-pro</td><td>deepseek-flash<sup>(1)</sup></td></tr>
  <tr><td colspan="3">MODEL VERSION</td><td>DeepSeek-V4-Pro-0813</td><td>DeepSeek-V4.1-Flash-1017</td></tr>
  <tr><td rowspan="6">PRICING<sup>(2)</sup></td><td rowspan="2">1M INPUT TOKENS<br>(CACHE HIT)</td><td>OFF-PEAK</td><td>$0.022</td><td>$0.003</td></tr>
  <tr><td>PEAK</td><td>$0.044</td><td>$0.006</td></tr>
  <tr><td rowspan="2">1M INPUT TOKENS<br>(CACHE MISS)</td><td>OFF-PEAK</td><td>$0.66</td><td>$0.15</td></tr>
  <tr><td>PEAK</td><td>$1.32</td><td>$0.30</td></tr>
  <tr><td rowspan="2">1M OUTPUT TOKENS</td><td>OFF-PEAK</td><td>$1.98</td><td>$0.6</td></tr>
  <tr><td>PEAK</td><td>$3.96</td><td>$1.2</td></tr>
</table>`;

const standard = { prompt: '0.00000004', completion: '0.0000001', input_cache_read: '0.000000007', discount: 0.5 };
const endpoint = (patch = {}) => ({ tag: 'sail/fp4/us', status: 0, provider_name: 'Sail', model_id: ROUTER_ID, pricing: standard, ...patch });
const router = (...endpoints) => ({ data: { id: ROUTER_ID, endpoints } });
const offer = (patch = {}) => ({ id: 'sail', mode: 'live', name: 'Sail', source: 'router', currency: 'USD', rates: { input: 0.04, output: 0.1, cachedInput: 0.007 }, ...patch });

test('aligns the official prices to the exact version column and does not follow an updated alias', () => {
  assert.deepEqual(officialPrice(official, 'USD'), {
    modelId: 'deepseek-flash', rates: { input: 0.15, output: 0.6, cachedInput: 0.003 },
    peakRates: { input: 0.3, output: 1.2, cachedInput: 0.006 },
  });
  assert.equal(officialPrice(official.replace('Flash-1017', 'Flash-1201'), 'USD'), null);
  assert.throws(() => officialPrice(official.replace('$0.15', 'unknown'), 'USD'), /Missing DeepSeek USD/);
});

test('uses one OpenRouter route at a time, normalizes per-token prices, and excludes unavailable or noncomparable routes', () => {
  const result = openRouterPrices(router(endpoint(), endpoint({ status: -5 }), endpoint({ model_id: 'deepseek/deepseek-v4.1-flash' }),
    endpoint({ pricing: { ...standard, request: '0.03' } }), endpoint({ pricing: { ...standard, overrides: { tier: 2 } } })), 'live');
  assert.equal(result.length, 1);
  assert.deepEqual(result[0].rates, { input: 0.04, output: 0.1, cachedInput: 0.007 });
  assert.equal(result[0].route, 'sail/fp4/us');
  assert.throws(() => openRouterPrices(router(endpoint()), 'batch'), /does not match/);
});

test('separates OpenRouter peak and off-peak only for the documented full weekday grid', () => {
  const utc_days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
  const peak = { prompt: '0.0000003', completion: '0.0000012', input_cache_read: '0.000000006' };
  const off = { prompt: '0.00000015', completion: '0.0000006', input_cache_read: '0.000000003' };
  const overrides = [{ utc_days: ['saturday', 'sunday'], ...off },
    ...[[0, 100], [100, 400], [400, 600], [600, 1000], [1000, 0]].map(([utc_start, utc_end], i) => ({
      utc_start, utc_end, utc_days, ...(i % 2 ? peak : off),
    }))];
  const [row] = openRouterPrices(router(endpoint({ pricing: { ...peak, overrides } })), 'live');
  assert.equal(row.schedule, 'utc-weekdays');
  assert.equal(row.rates.input, 0.15);
  assert.equal(row.peakRates.output, 1.2);
  assert.deepEqual(openRouterPrices(router(endpoint({ pricing: { ...peak, overrides: overrides.slice(1) } })), 'live'), []);
});

test('recalculates coherent costs, keeps currencies and batch separate, and sorts ranges conservatively', () => {
  assert.equal(quote(offer(), { ...DEFAULT_USAGE, cached: 50 }).low, 0.0485);
  const official = offer({ ...officialPrice(officialFixture(), 'USD'), id: 'official', schedule: 'china-holidays' });
  assert.equal(quote(official, { ...DEFAULT_USAGE, period: 'peak' }).high, 0.6);
  const variable = offer({ id: 'range', rates: { input: 0.01, output: 0.1, cachedInput: 0.005 }, schedule: 'range', peakRates: { input: 0.1, output: 0.2, cachedInput: 0.01 } });
  const lacksCache = offer({ id: 'missing-cache', rates: { input: 0.001, output: 0.001, cachedInput: null } });
  const api = [official, variable, lacksCache, offer(), offer({ id: 'cny', currency: 'CNY' }), offer({ id: 'batch', mode: 'batch' })];
  assert.deepEqual(rankApi(api, { ...DEFAULT_USAGE, cached: 50 }).map(row => row.offer.id), ['sail', 'range', 'official', 'missing-cache']);
  assert.equal(quote(variable, DEFAULT_USAGE).high, 0.15);
  assert.equal(rankApi(api, { ...DEFAULT_USAGE, mode: 'batch' })[0].offer.id, 'batch');
  assert.equal(rankApi(api, { ...DEFAULT_USAGE, currency: 'CNY' })[0].offer.id, 'cny');
  assert.equal(planTotal({ monthly: 20, perSeat: true, minSeats: 2 }), 40);
});

const officialFixture = () => official;

test('publishes only verified sources and preserves the same timestamp for identical prices', async () => {
  const verified = { id: 'router', name: 'Router', url: 'https://example.com', collect: async () => ({ status: 'verified', modelId: ROUTER_ID, offers: [offer()], plans: [] }) };
  const bad = { id: 'bad', name: 'Unavailable', url: 'https://example.org', collect: async () => { throw new Error('timeout'); } };
  const props = { sources: [verified, bad], warn: () => {} };
  const initial = await collectSnapshot({ ...props, now: new Date('2026-11-29T00:00:00Z') });
  assert.equal(initial.sources[1].status, 'source-error');
  assert.equal(initial.api_offers.length, 1);
  const next = await collectSnapshot({ ...props, previous: initial, now: new Date('2026-11-30T00:00:00Z') });
  assert.deepEqual(next, initial);
  await assert.rejects(collectSnapshot({ ...props, sources: [bad] }), /All pricing sources failed/);
});

test('publishes plan prices in currency groups without converting shared quotas', async () => {
  const rows = [
    { id: 'cny-pro', name: 'CNY Pro', currency: 'CNY', monthly: 39, monthlyQuota: { amount: 780, unit: 'points' } },
    { id: 'usd-old', name: 'USD Old', monthly: 10 },
    { id: 'cny-lite', name: 'CNY Lite', currency: 'CNY', monthly: 4, introMonthly: 1, introMonths: 2, introEndsOn: '2027-03-31' },
    { id: 'usd-new', name: 'USD New', currency: 'USD', monthly: 6, introMonthly: 3, introEndsAt: '2026-11-30T15:59:59Z' },
  ];
  const sources = [{ id: 'public-plan', name: 'Plan', url: 'https://example.com', collect: async () => ({ status: 'verified', modelId: ROUTER_ID, offers: [], plans: rows }) }];
  const { plans } = await collectSnapshot({ sources, now: new Date('2026-11-30T03:00:00Z') });
  assert.deepEqual(plans.map(({ currency, monthly_total }) => [currency, monthly_total]), [['USD', 6], ['USD', 10], ['CNY', 4], ['CNY', 39]]);
  assert.deepEqual(plans[3].monthlyQuota, { amount: 780, unit: 'points' });
  assert.equal(plans[2].introEndsOn, '2027-03-31');
});
