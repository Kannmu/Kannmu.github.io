import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { DEFAULT_USAGE, planTotal, quote, rankApi } from '../../../public/tools/deepseek-prices/compare.mjs';
import { collectOfficial, collectOpenRouter, MODEL_ID, OFFICIAL_URL, ROUTER_FEED, ROUTER_URL } from './api.mjs';
import { collectOpenCode, collectOpenDesign } from './plans.mjs';
import { collectZenMux } from './zenmux.mjs';
import { nativeApiCollectors } from './native-api.mjs';
import { extraApiCollectors } from './extra-api.mjs';
import { extraPlanCollectors } from './extra-plans.mjs';
import { arkCollector } from './ark.mjs';

const output = new URL('../../../src/data/site/deepseek_prices.json', import.meta.url);
const model = { id: MODEL_ID, name: 'DeepSeek V4.1 Flash 1017', released_on: '2026-10-17', release_url: 'https://api-docs.deepseek.com/news/news261017/' };
const collectors = [
  { id: 'deepseek', name: 'DeepSeek API', url: OFFICIAL_URL, collect: collectOfficial },
  { id: 'zenmux', name: 'ZenMux', url: 'https://zenmux.ai/deepseek/deepseek-v4.1-flash', evidence_url: 'https://zenmux.ai/api/v1/models', collect: collectZenMux },
  { id: 'openrouter', name: 'OpenRouter', url: ROUTER_URL, evidence_url: ROUTER_FEED, collect: collectOpenRouter },
  { id: 'opencode', name: 'OpenCode Go', url: 'https://opencode.ai/docs/console/go/', evidence_url: 'https://opencode.ai/inference/go/v1/models', collect: collectOpenCode },
  { id: 'open-design', name: 'OpenDesign Go', url: 'https://open-design.ai/pricing/', evidence_url: 'https://open-design.ai/model-credits/#allowances', collect: collectOpenDesign },
  ...nativeApiCollectors,
  ...extraApiCollectors,
  ...extraPlanCollectors,
  arkCollector,
];
const count = items => new Set(items.map(x => x.id)).size;
const slug = /^[a-z0-9][a-z0-9-]*$/;
const currencies = ['USD', 'CNY'];
const validNumber = n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1e9;
const validRates = r => r && validNumber(r.input) && validNumber(r.output) && (r.cachedInput === null || validNumber(r.cachedInput));
const validUrl = url => typeof url === 'string' && /^https:\/\/[a-z0-9.-]+(?:\/[^<>\s]*)?$/.test(url);
const validModelId = id => typeof id === 'string' && /^[@~a-z0-9][a-z0-9.\-/:]*$/i.test(id);
const validName = name => typeof name === 'string' && name.length <= 100 && !/[<>\u0000-\u001f]/.test(name);
const validTimestamp = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().replace('.000Z', 'Z') === value;
const validQuota = quota => quota && Number.isSafeInteger(quota.amount) && quota.amount > 0 &&
  ['credits', 'points', 'tokens', 'requests', 'afp'].includes(quota.unit);

function validateResult(result) {
  const { status, modelId, offers, plans } = result;
  if (!Array.isArray(offers) || !Array.isArray(plans) || !['verified', 'not-listed', 'unverified'].includes(status) ||
    (status === 'verified') !== Boolean(offers.length || plans.length) ||
    (modelId != null && !validModelId(modelId)) || (status === 'verified' && !modelId) || count(offers) !== offers.length || count(plans) !== plans.length) throw new Error('Unexpected collector result');
  for (const quote of offers) {
    if (!slug.test(quote.id ?? '') || !validName(quote.name) || !currencies.includes(quote.currency) ||
      !['live', 'batch'].includes(quote.mode) || !validRates(quote.rates) ||
      (quote.sourceUrl != null && !validUrl(quote.sourceUrl)) || (quote.modelId != null && !validModelId(quote.modelId)) ||
      (quote.route != null && !validModelId(quote.route)) || (quote.tier != null && !validName(quote.tier)) ||
      (quote.quantization != null && !validName(quote.quantization)) ||
      (quote.billing != null && quote.billing !== 'paid-method') ||
      (quote.schedule ? !['china-holidays', 'utc-weekdays', 'range'].includes(quote.schedule) || !validRates(quote.peakRates) : quote.peakRates != null)) {
      throw new Error(`Invalid API quote: ${quote.id}`);
    }
    if (quote.schedule === 'range' && ['input', 'output', 'cachedInput'].some(k =>
      (quote.rates[k] == null) !== (quote.peakRates[k] == null) || quote.rates[k] > quote.peakRates[k])) throw new Error(`Reversed API range: ${quote.id}`);
  }
  for (const plan of plans) {
    if (!slug.test(plan.id ?? '') || !validName(plan.name) || !plan.name || !validNumber(plan.monthly) ||
      (plan.currency != null && !currencies.includes(plan.currency)) || (plan.region != null && !validName(plan.region)) ||
      (plan.access != null && plan.access !== 'interactive-tools') ||
      (plan.monthlyQuota != null && !validQuota(plan.monthlyQuota)) ||
      (plan.introEndsAt != null && (!validTimestamp(plan.introEndsAt) || plan.introMonthly == null)) ||
      (plan.introEndsOn != null && (!validTimestamp(`${plan.introEndsOn}T00:00:00Z`) || plan.introMonthly == null || plan.introEndsAt != null)) ||
      (plan.introMonths != null && (!Number.isInteger(plan.introMonths) || plan.introMonths < 1 || plan.introMonths > 36 || plan.introMonthly == null)) ||
      (plan.perSeat !== undefined && plan.perSeat !== true) ||
      (plan.minSeats !== undefined && (!plan.perSeat || !Number.isInteger(plan.minSeats) || plan.minSeats < 1 || plan.minSeats > 1000)) ||
      ['introMonthly', 'yearly', 'monthlyUsage', 'weeklyCredits', 'fiveHourCredits'].some(key => plan[key] !== undefined && !validNumber(plan[key]))) {
      throw new Error(`Invalid subscription plan: ${plan.id}`);
    }
  }
}

export async function fetchText(url) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'Kannmu-DeepSeek-Prices/1.0 (+https://kannmu.com/tools/deepseek-prices/)', 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(14_000) });
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} for ${url}`), { status: res.status });
      const length = Number(res.headers.get('content-length'));
      if (length > 5_000_000) throw new Error(`Response size limit at ${url}`);
      const content = await res.text();
      if (!content || content.length > 5_000_000) throw new Error(`Unexpected response size at ${url}`);
      return content;
    } catch (error) {
      if (attempt || (error.status != null && error.status < 500 && error.status !== 429)) throw error;
      await delay(1200);
    }
  }
}

function withComparison(api, plans) {
  const api_offers = api.map(offer => {
    const { low, high } = quote(offer, DEFAULT_USAGE);
    return { ...offer, default_low: low, default_high: high };
  }).sort((a, b) => (a.default_high ?? Infinity) - (b.default_high ?? Infinity) || a.id.localeCompare(b.id, 'en'));
  const rankedPlans = plans.map(plan => ({ ...plan, currency: plan.currency ?? 'USD', monthly_total: planTotal(plan) }))
    .sort((a, b) => currencies.indexOf(a.currency) - currencies.indexOf(b.currency) || a.monthly_total - b.monthly_total || a.id.localeCompare(b.id, 'en'));
  const first = rankApi(api_offers)[0];
  return {
    api_offers, plans: rankedPlans,
    default_winner_id: first?.high != null ? first.offer.id : null,
  };
}

export async function collectSnapshot({ previous, now = new Date(), get = fetchText, sources = collectors, warn = console.warn } = {}) {
  const records = await Promise.all(sources.map(async ({ collect, ...meta }) => {
    try {
      const result = await collect(get);
      validateResult(result);
      const { status, modelId, offers, plans } = result;
      return { source: { ...meta, status, ...(modelId && { model_id: modelId }) }, offers, plans };
    } catch (error) {
      warn(`${meta.name}: ${String(error.message).replace(/[\r\n]+/g, ' ').slice(0, 300)}`);
      return { source: { ...meta, status: 'source-error' }, offers: [], plans: [] };
    }
  }));
  if (records.every(({ source }) => source.status === 'source-error')) throw new Error('All pricing sources failed; retained the published snapshot');
  const unpack = (record, key) => record[key].map(row => ({ ...row, source: record.source.id, publisher: record.source.name, sourceUrl: row.sourceUrl ?? record.source.url }));
  const payload = { schema_version: 1, model, default_usage: DEFAULT_USAGE, sources: records.map(r => r.source),
    ...withComparison(records.flatMap(r => unpack(r, 'offers')), records.flatMap(r => unpack(r, 'plans'))) };
  const { updated_at, ...previousPayload } = previous ?? {};
  return { ...payload, updated_at: JSON.stringify(payload) === JSON.stringify(previousPayload) ? updated_at : now.toISOString().replace(/\.\d{3}Z$/, 'Z') };
}

export function checkSnapshot(snapshot) {
  if (snapshot?.schema_version !== 1 || JSON.stringify(snapshot.model) !== JSON.stringify(model) ||
    JSON.stringify(snapshot.default_usage) !== JSON.stringify(DEFAULT_USAGE) ||
    !validTimestamp(snapshot.updated_at) ||
    !Array.isArray(snapshot.sources) || snapshot.sources.length !== collectors.length || !Array.isArray(snapshot.api_offers) || !Array.isArray(snapshot.plans) ||
    count(snapshot.api_offers) !== snapshot.api_offers.length || count(snapshot.plans) !== snapshot.plans.length) throw new Error('Invalid pricing snapshot');
  const sources = new Set(snapshot.sources.map(source => source.id));
  for (const row of [...snapshot.api_offers, ...snapshot.plans]) {
    if (!sources.has(row.source) || !validUrl(row.sourceUrl)) throw new Error(`Unknown origin for ${row.id}`);
  }
  for (const [i, { collect, ...meta }] of collectors.entries()) {
    const { status, model_id, ...saved } = snapshot.sources[i];
    if (JSON.stringify(meta) !== JSON.stringify(saved)) throw new Error(`Unexpected source: ${meta.id}`);
    const result = { status: status === 'source-error' ? 'unverified' : status, modelId: model_id,
      offers: snapshot.api_offers.filter(row => row.source === meta.id), plans: snapshot.plans.filter(row => row.source === meta.id) };
    validateResult(result);
    if ([...result.offers, ...result.plans].some(row => row.publisher !== meta.name)) throw new Error(`Unexpected publisher: ${meta.id}`);
  }
  const expected = withComparison(snapshot.api_offers, snapshot.plans);
  for (const key of ['api_offers', 'plans', 'default_winner_id']) {
    if (JSON.stringify(snapshot[key]) !== JSON.stringify(expected[key])) throw new Error(`Incorrect comparison data: ${key}`);
  }
}

async function main(args) {
  if (args.length && !(args.length === 1 && args[0] === '--check')) throw new Error('Usage: node scripts/tools/deepseek-prices/refresh.mjs [--check]');
  let previous;
  try { previous = JSON.parse(await readFile(output, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT' || args.length) throw error; }
  if (args.length) {
    checkSnapshot(previous);
    console.log(`Validated ${previous.api_offers.length} API routes and ${previous.plans.length} subscription plans.`);
    return;
  }
  const snapshot = await collectSnapshot({ previous });
  checkSnapshot(snapshot);
  if (JSON.stringify(snapshot) === JSON.stringify(previous)) { console.log('DeepSeek price snapshot unchanged.'); return; }
  const temporary = new URL(`deepseek_prices.${process.pid}.tmp`, output);
  try {
    await writeFile(temporary, `${JSON.stringify(snapshot, null, 2)}\n`, { flag: 'wx' });
    await rename(temporary, output);
  } finally { await rm(temporary, { force: true }); }
  console.log(`Updated ${snapshot.api_offers.length} API routes and ${snapshot.plans.length} subscription plans.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
}
