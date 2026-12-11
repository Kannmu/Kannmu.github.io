import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseApple, parseGemini, parseHelp, readAmount } from './adapters.mjs';
import { geminiUrl } from './catalog.mjs';
import { mergeSnapshot, parseRates, shouldPublish } from './snapshot.mjs';
import { cohort, filterMarkets, median, platformCoverage, selectPlatform } from '../../../public/tools/ai-prices/view-model.js';

const now = '2026-11-29T14:00:00Z';
const source = geminiUrl('GB');
const quote = { plan: 'gemini-pro', market: 'GB', currency: 'GBP', amount: 19, cycle: 'month', channel: 'web' };
const group = { plan: 'gemini-pro', channel: 'web', cycle: 'month', currency: 'USD' };
const sourceResult = (...rows) => ({ id: 'fixture', url: source, rows });
const gbp = { GBP: { date: '2026-11-29', rate: 0.8 } };
const price = (amount, symbol = '') => `<span class="price"><span class="price-symbol">${symbol}</span><span class="price-amount">${amount}</span></span>`;
const card = (name, main, more = '', eyebrow = '') => `<div class="_card_xxx"><div class="_cardLogoText_aaa">Google AI ${name}<a><sup>1</sup></a></div><div class="_cardPricing_bbb"><div class="_cardPricingEyebrow_x">${eyebrow}</div><div class="_cardPricingTitle_x">${main}</div><div>${more}</div></div></div>`;
const gemini = (market, cards, flag = market) => `<link rel="canonical" href="${geminiUrl(market)}"><a href="#select-region"><img src="https://storage.googleapis.com/a/region-flags/svg/${flag}.svg"></a>${cards}`;
const apple = (url, rows) => `<link rel="canonical" href="${url}"><details><summary>In-App Purchases</summary><ul>${rows.map(([name, price]) => `<li><div class="text-pair"><span>${name}</span><span>${price}</span></div></li>`).join('')}</ul></details>`;

test('localized amounts keep decimal separators and reject unknown formats', () => {
  for (const [input, expected] of [['1.579.000', 1579000], ['2 999,99', 2999.99], ['¥1,299', 1299], ['R$ 779,9', 779.9], ['₹ 1,00,000', 100000], ['١٢٣٫٤٥', 123.45], ['£19.99–£29.99', null], ['0', null], ['12% off', null]]) {
    assert.equal(readAmount(input), expected, input);
  }
});

test('Gemini requires the selected region and separates regular, recurring tiers', () => {
  const html = gemini('GB', card('Plus', `${price('4.49', '£')} GBP/month`) +
    card('Pro', `${price('0', '£')} GBP/month`, price('18.99', '£'), 'first month') +
    card('Ultra', `${price('79.99', '£')} GBP/month`, `${price('79.99', '£')} GBP/month: 5x higher usage limits<br>${price('189.99', '£')} GBP/month: 20x higher usage limits`, 'Starting at:'));
  assert.deepEqual(parseGemini(html, source, 'GB').map(({ plan, amount }) => [plan, amount]), [
    ['gemini-plus', 4.49], ['gemini-ultra-5', 79.99], ['gemini-ultra-20', 189.99],
  ]);
  assert.throws(() => parseGemini(html, geminiUrl('US'), 'GB'), /market or canonical/);
  assert.throws(() => parseGemini(gemini('GB', '', 'US'), source, 'GB'), /market or canonical/);
  assert.deepEqual(parseGemini(gemini('GB', card('Pro', `${price('19.99', '$')} USD/month`)), source, 'GB'), []);
});

test('Gemini handles Google’s localized billing and Ultra labels', () => {
  const base = gemini('MX', card('Pro', `MXN ${price('395')} por mes`) + card('Ultra', '',
    `${price('1,999', 'MXN ')} / mes: Límites 5 veces más altos<br>${price('3,949', 'MXN ')} / mes: Límites 20 veces más altos`, 'A partir de:'));
  assert.deepEqual(parseGemini(base, geminiUrl('MX'), 'MX').map(({ amount }) => amount), [395, 1999, 3949]);
  const cz = gemini('CZ', card('Pro', `${price('549,99')} Kč měsíčně`));
  assert.equal(parseGemini(cz, geminiUrl('CZ'), 'CZ')[0]?.amount, 549.99);
});

test('Apple validates the app and storefront and keeps unlabelled prices separate', () => {
  const url = 'https://apps.apple.com/gb/app/chatgpt/id6448311069';
  const html = apple(url, [['ChatGPT Plus', '£200.00'], ['ChatGPT Go', '£6.99'], ['ChatGPT Plus', '£19.99'], ['ChatGPT Pro 100', '£88.90'], ['100 Credits', '£4.00']]);
  const rows = parseApple(html, `${url}?l=en`, 'GB', 'codex');
  assert.deepEqual(rows.map((row) => [row.plan, row.cycle, row.amount, row.amounts]), [
    ['codex-plus', 'listed', null, [19.99, 200]], ['chatgpt-go', 'listed', 6.99, [6.99]], ['codex-pro-100', 'listed', 88.9, [88.9]],
  ]);
  assert.throws(() => parseApple(html, url.replace('/gb/', '/us/'), 'GB', 'codex'), /storefront/);
  const claude = 'https://apps.apple.com/gb/app/claude-by-anthropic/id6473753684';
  assert.deepEqual(parseApple(apple(claude, [['Claude Pro - Annual', '£199.99'], ['Claude Pro - Monthly', '£20.00']]), claude, 'GB', 'claude').map(({ cycle, amount }) => [cycle, amount]), [['year', 199.99], ['month', 20]]);
});

test('Indonesian App Store abbreviations expand to full rupiah prices', () => {
  const url = 'https://apps.apple.com/id/app/claude-by-anthropic/id6473753684';
  const html = apple(url, [['Claude Pro - Monthly', 'Rp 349ribu'], ['Claude Max - Monthly', 'Rp 1,999juta']]);
  assert.deepEqual(parseApple(html, url, 'ID', 'claude').map(({ amount }) => amount), [349000, 1999000]);
});

test('official reference adapters do not label generic USD prices as country quotes', () => {
  const body = '<main><table><tr><th>Plan</th><th>Monthly price (USD)</th></tr><tr><td>Pro 100</td><td>$100</td></tr><tr><td>Pro 500</td><td>$500</td></tr></table></main>';
  assert.deepEqual(parseHelp(body, 'codex-pro').map(({ market, plan, amount }) => [market, plan, amount]), [[null, 'codex-pro-100', 100], [null, 'codex-pro-500', 500]]);
  assert.equal(parseHelp('<main>Pro plan is available for $20 per month (US), excluding tax</main>', 'claude-pro')[0].market, 'US');
});

test('official ChatGPT Go pricing cards only provide a USD reference', () => {
  const go = (price, interval = '/month', url = 'https://chatgpt.com/plans/go/') =>
    `<PricingCard name="Go" price="${price}" interval="${interval}" ctaHref="${url}">Details</PricingCard>`;
  assert.deepEqual(parseHelp(go('$8') + go('$80', '/year') + go('$7', '/month', 'https://chatgpt.com/plans/plus/'), 'chatgpt-go'), [
    { plan: 'chatgpt-go', market: null, currency: 'USD', amount: 8, cycle: 'month', channel: 'web' },
  ]);
  assert.deepEqual(parseHelp(go('$8') + go('$9') + go('₹399'), 'chatgpt-go'), []);
});

test('unverified rows survive but do not rank; FX changes do not create price events', () => {
  const first = mergeSnapshot(null, [sourceResult(quote)], gbp, now);
  const next = mergeSnapshot(first, [sourceResult(quote)], { GBP: { date: '2026-11-30', rate: 0.81 } }, '2026-11-30T14:00:00Z');
  assert.equal(next.history.length, first.history.length);
  const failed = mergeSnapshot(next, [sourceResult()], {}, '2026-12-01T14:00:00Z');
  assert.equal(failed.quotes[0].amount, 19);
  assert.equal(failed.quotes[0].status, 'last-known');
  assert.equal(failed.quotes[0].rankable, false);
  const changed = mergeSnapshot(failed, [sourceResult({ ...quote, amount: 20 })], {}, '2026-12-02T14:00:00Z');
  assert.equal(changed.history.length, first.history.length + 1);
});

test('cohort keeps periods and platforms separate, handles ties, and ages out ranks', () => {
  const data = mergeSnapshot(null, [sourceResult(quote, { ...quote, market: 'US', currency: 'USD', amount: 23.75 },
    { ...quote, market: null, currency: 'USD', amount: 1 }, { ...quote, cycle: 'year', amount: 1 }, { ...quote, channel: 'ios', amount: 1 })], gbp, now);
  const view = cohort(data, group, Date.parse(now));
  assert.equal(view.reference.amount, 1);
  assert.deepEqual(view.ranked.map((row) => row.rank), [1, 1]);
  assert.equal(median(view.ranked), 23.75);
  assert.equal(cohort(data, group, Date.parse('2026-12-03T14:00:00Z')).ranked.length, 0);
  assert.equal(filterMarkets(data, view, { query: '日本' }, 'en')[0]?.market.code, 'JP');
  assert.equal(filterMarkets(data, view, { query: '日本' }, 'en')[0]?.row, undefined);
});

test('platform coverage counts distinct fresh markets and honors explicitly shared platforms', () => {
  const plan = 'claude-pro';
  const offer = { ...quote, plan };
  const ref = { ...offer, cycle: 'year', market: null, currency: 'USD', amount: 200 };
  const gb = { ...offer, channel: 'ios', cycle: 'month' };
  const us = { ...gb, market: 'US', currency: 'USD' };
  const data = mergeSnapshot(null, [sourceResult(offer, ref, gb, { ...gb, cycle: 'year' }, us)], gbp, now);
  const coverage = platformCoverage(data, plan, Date.parse(now));
  assert.deepEqual(coverage, [
    { channel: 'web', marketCount: 1, knownCount: 1, hasReference: true },
    { channel: 'ios', marketCount: 2, knownCount: 2, hasReference: false },
  ]);
  assert.equal(selectPlatform(coverage), 'ios');
  assert.equal(selectPlatform(coverage, 'web'), 'web');
  assert.equal(selectPlatform(platformCoverage(data, 'chatgpt-go', Date.parse(now)), 'ios'), 'web');
  const aged = platformCoverage(data, plan, Date.parse('2026-12-03T14:00:00Z'));
  assert.deepEqual(aged.map(({ marketCount }) => marketCount), [0, 0]);
  assert.equal(selectPlatform(aged), 'ios');
});

test('ChatGPT App Store listings count as coverage but cannot be ranked or converted', () => {
  const listing = { ...quote, plan: 'codex-plus', channel: 'ios', cycle: 'listed', amount: null, amounts: [19.99, 200] };
  const data = mergeSnapshot(null, [sourceResult(listing)], gbp, now);
  assert.equal(platformCoverage(data, listing.plan, Date.parse(now))[1].marketCount, 1);
  const view = cohort(data, listing, Date.parse(now));
  assert.deepEqual(view.ranked, []);
  assert.equal(view.rows[0].converted, null);
});

test('same-day checks leave unchanged data alone, with a daily verification snapshot', () => {
  const first = mergeSnapshot(null, [sourceResult(quote)], gbp, now);
  const same = mergeSnapshot(first, [sourceResult(quote)], gbp, '2026-11-29T20:00:00Z');
  assert.equal(shouldPublish(first, same), false);
  assert.equal(shouldPublish(first, mergeSnapshot(first, [sourceResult()], gbp, '2026-11-29T20:00:00Z')), true);
  assert.equal(shouldPublish(first, mergeSnapshot(first, [sourceResult(quote)], gbp, '2026-11-30T02:00:00Z')), true);
});

test('FX parser rejects old, future, non-USD and invalid quotes', () => {
  const row = { base: 'USD', quote: 'GBP', date: '2026-11-29', rate: 0.8 };
  assert.deepEqual(parseRates([row, { ...row, quote: 'EUR', date: '2026-11-06' },
    { ...row, quote: 'INR', date: '2026-11-30' }, { ...row, quote: 'JPY', rate: -1 }, { ...row, base: 'EUR', quote: 'CAD' }], now), gbp);
});
