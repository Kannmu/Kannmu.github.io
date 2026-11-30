import { load } from 'cheerio';

export const MODEL_ID = 'deepseek-v4.1-flash-1017';
export const ROUTER_ID = `deepseek/${MODEL_ID}`;
export const OFFICIAL_URL = 'https://api-docs.deepseek.com/quick_start/pricing/';
export const OFFICIAL_CN_URL = 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing/';
export const ROUTER_URL = `https://openrouter.ai/${ROUTER_ID}`;
export const ROUTER_FEED = `https://openrouter.ai/api/v1/models/${ROUTER_ID}/endpoints`;
export const ROUTER_BATCH_FEED = `https://openrouter.ai/api/v1/models/${ROUTER_ID}:batch/endpoints`;

const officialLabels = {
  USD: { model: 'MODEL', version: 'MODEL VERSION', price: 'PRICING', hit: '1M INPUT TOKENS (CACHE HIT)', miss: '1M INPUT TOKENS (CACHE MISS)', out: '1M OUTPUT TOKENS', low: 'OFF-PEAK', high: 'PEAK', rate: /^\$([0-9]+(?:\.[0-9]+)?)$/ },
  CNY: { model: '模型', version: '模型版本', price: '价格', hit: '百万tokens输入 (缓存命中)', miss: '百万tokens输入 (缓存未命中)', out: '百万tokens输出', low: '空闲时段', high: '高峰时段', rate: /^([0-9]+(?:\.[0-9]+)?)\s*元$/ },
};

function tableRows($, table) {
  const result = [];
  const rows = $(table).find('tr');
  if (rows.length > 40) throw new Error('Unexpected size of DeepSeek model table');
  rows.each((i, row) => {
    result[i] ??= [];
    let col = 0;
    $(row).children('td,th').each((_, cell) => {
      while (result[i][col] !== undefined) col += 1;
      const span = key => Number($(cell).attr(key) ?? 1);
      const width = span('colspan');
      const height = span('rowspan');
      if (!Number.isInteger(width) || width < 1 || col + width > 16 || !Number.isInteger(height) || height < 1 || i + height > rows.length) {
        throw new Error('Unexpected spans in DeepSeek model table');
      }
      const value = $(cell).clone();
      value.find('sup').remove();
      value.find('br').replaceWith(' ');
      const text = value.text().normalize('NFKC').replace(/\s+/g, ' ').trim();
      for (let r = i; r < i + height; r += 1) {
        result[r] ??= [];
        for (let c = col; c < col + width; c += 1) result[r][c] = text;
      }
      col += width;
    });
  });
  return result;
}

export function officialPrice(html, currency) {
  const labels = officialLabels[currency];
  const $ = load(html);
  const matches = $('table').toArray().filter(table => $(table).find('tr').toArray().some(row =>
    $(row).children('td,th').first().text().trim() === labels.version));
  if (matches.length !== 1) throw new Error(`DeepSeek ${currency} model table not found`);
  const rows = tableRows($, matches[0]);
  const version = rows.find(row => row[0] === labels.version);
  const column = version.findIndex(cell => cell.toLowerCase() === MODEL_ID);
  if (column < 0) return null;
  const modelId = rows.find(row => row[0] === labels.model)?.[column];
  if (!/^deepseek-[a-z0-9.-]+$/.test(modelId ?? '')) throw new Error('Missing DeepSeek request model ID');
  const getPrice = (metric, period) => {
    const keyed = rows.filter(row => row[0] === labels.price && row[1] === metric && row[2] === period);
    const number = keyed.length === 1 && keyed[0][column]?.match(labels.rate)?.[1];
    if (!number || !Number.isFinite(Number(number))) throw new Error(`Missing DeepSeek ${currency} ${metric} / ${period}`);
    return Number(number);
  };
  const getRates = period => ({ input: getPrice(labels.miss, period), output: getPrice(labels.out, period), cachedInput: getPrice(labels.hit, period) });
  return { modelId, rates: getRates(labels.low), peakRates: getRates(labels.high) };
}

export async function collectOfficial(fetchText) {
  const settled = await Promise.allSettled([['USD', OFFICIAL_URL], ['CNY', OFFICIAL_CN_URL]].map(async ([currency, sourceUrl]) => {
    const quote = officialPrice(await fetchText(sourceUrl), currency);
    if (!quote) return null;
    const { modelId, ...rates } = quote;
    return { id: `deepseek-${currency.toLowerCase()}`, name: '', sourceUrl, modelId, currency, mode: 'live', schedule: 'china-holidays', ...rates };
  }));
  const offers = settled.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : []);
  if (!offers.length && settled.some(result => result.status === 'rejected')) {
    throw new Error(settled.find(result => result.status === 'rejected').reason.message);
  }
  return { status: offers.length ? 'verified' : 'not-listed', ...(offers.length && { modelId: offers[0].modelId }), offers, plans: [] };
}

function ratePerMillion(raw) {
  if (typeof raw !== 'string' || !/^\d+(?:\.\d+)?(?:e-\d+)?$/i.test(raw)) throw new Error('Invalid OpenRouter token price');
  const value = Number(raw) * 1_000_000;
  if (!Number.isFinite(value)) throw new Error('Nonfinite OpenRouter token price');
  return Number(value.toFixed(9));
}

function routerRates(pricing) {
  return {
    input: ratePerMillion(pricing.prompt), output: ratePerMillion(pricing.completion),
    cachedInput: pricing.input_cache_read == null ? null : ratePerMillion(pricing.input_cache_read),
  };
}

const weekdays = 'friday monday thursday tuesday wednesday';
const weekends = 'saturday sunday';

function routerTariff(pricing) {
  const base = routerRates(pricing);
  if (pricing.overrides == null) return { rates: base };
  if (!Array.isArray(pricing.overrides)) return null;
  if (!pricing.overrides.length) return { rates: base };

  // Treat only the documented weekday grid as peak/off-peak. Do not flatten other conditional prices.
  const slots = new Map();
  for (const rule of pricing.overrides) {
    const days = Array.isArray(rule.utc_days) ? [...rule.utc_days].sort().join(' ') : '';
    if (Object.keys(rule).some(key => !['utc_days', 'utc_start', 'utc_end', 'prompt', 'completion', 'input_cache_read'].includes(key))) return null;
    const start = rule.utc_start ?? 0;
    const end = rule.utc_end ?? 0;
    slots.set(`${days}|${start}|${end}`, JSON.stringify(routerRates({ ...pricing, ...rule })));
  }
  const at = (days, start, end) => slots.get(`${days}|${start}|${end}`);
  const low = at(weekends, 0, 0);
  const high = JSON.stringify(base);
  if (slots.size !== 6 || !low || [[0, 100], [400, 600], [1000, 0]].some(([start, end]) => at(weekdays, start, end) !== low) ||
    [[100, 400], [600, 1000]].some(([start, end]) => at(weekdays, start, end) !== high)) return null;
  return { rates: JSON.parse(low), peakRates: base, schedule: 'utc-weekdays' };
}

export function openRouterPrices(json, mode) {
  const modelId = mode === 'batch' ? `${ROUTER_ID}:batch` : ROUTER_ID;
  const model = json?.data;
  if (model?.id !== modelId || !Array.isArray(model.endpoints)) throw new Error(`OpenRouter ${mode} catalog does not match ${modelId}`);
  return model.endpoints.flatMap(endpoint => {
    const { pricing, tag, provider_name: name, service_tier: tier, quantization, status } = endpoint;
    if (status !== 0 || endpoint.model_id !== modelId) return [];
    if (typeof name !== 'string' || !name.trim() || !/^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(tag ?? '') || !pricing) throw new Error('Invalid OpenRouter routing record');
    // The token values are already the quoted costs; discount is informational.
    // Exclude non-token fee, cache write and unrecognized volume tiers from this comparison.
    const known = ['prompt', 'completion', 'input_cache_read', 'discount', 'overrides'];
    if (Object.keys(pricing).some(key => !known.includes(key) && pricing[key] != null && pricing[key] !== '' && !(typeof pricing[key] !== 'object' && Number(pricing[key]) === 0))) return [];
    const tariff = routerTariff(pricing);
    if (!tariff) return [];
    return [{ id: `openrouter-${mode}-${tag.replaceAll('/', '--')}`, name, route: tag, modelId, currency: 'USD', mode,
      ...(tier && { tier }), ...(quantization && quantization !== 'unknown' && { quantization }), ...tariff }];
  });
}

export async function collectOpenRouter(fetchText) {
  const [live, batch] = await Promise.all([['live', ROUTER_FEED], ['batch', ROUTER_BATCH_FEED]].map(async ([mode, url]) => {
    try { return openRouterPrices(JSON.parse(await fetchText(url)), mode); }
    catch (error) { if (error.status === 404) return []; throw error; }
  }));
  const offers = [...live, ...batch];
  return { status: offers.length ? 'verified' : 'not-listed', modelId: ROUTER_ID, offers, plans: [] };
}
