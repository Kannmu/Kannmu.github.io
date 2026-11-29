import { documentedHistory, fxSource, markets, maxFxAgeDays, maxQuoteAgeDays, providers } from './catalog.mjs';

const day = 86_400_000;
const byId = (a, b) => a.localeCompare(b, 'en');
const allowedPlans = new Set(providers.flatMap((provider) => provider.plans.map((plan) => plan.id)));
const allowedMarkets = new Set(markets.map((market) => market.code));
const positive = (value) => Number.isFinite(value) && value > 0 && value < 1e9;
const list = (value) => Array.isArray(value) && value.length > 0 && value.every(positive);
const dateStamp = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value));
const validUrl = (value) => typeof value === 'string' && /^https:\/\//.test(value);
const isPeriod = (cycle) => ['month', 'year', 'listed'].includes(cycle);
const isChannel = (channel) => ['web', 'ios'].includes(channel);
const fresh = (date, now, days) => {
  const age = Date.parse(now) - Date.parse(date);
  return age >= 0 && age <= day * days;
};

export const quoteKey = ({ plan, channel, cycle, market }) => [plan, channel, cycle, market ?? 'ref'].join(':');

export function validateQuote(row) {
  return allowedPlans.has(row.plan) && (allowedMarkets.has(row.market) || row.market === null) &&
    typeof row.currency === 'string' && /^[A-Z]{3}$/.test(row.currency) && isChannel(row.channel) && isPeriod(row.cycle) &&
    (row.cycle === 'listed' ? row.channel === 'ios' && row.market !== null && list(row.amounts) &&
      (row.amounts.length === 1 ? row.amount === row.amounts[0] : row.amount === null) : positive(row.amount));
}

export function parseRates(data, now) {
  if (!Array.isArray(data)) throw new Error('Unexpected exchange-rate response');
  return Object.fromEntries(data.filter(({ base, quote, date, rate }) => base === 'USD' &&
    /^[A-Z]{3}$/.test(quote) && quote !== 'USD' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    fresh(date, now, maxFxAgeDays) && positive(rate)).map(({ quote, date, rate }) => [quote, { date, rate }]));
}

export function mergeSnapshot(previous, results, rates, checkedAt) {
  const fx = Object.fromEntries(Object.entries({ ...previous?.fx.rates, ...rates }).sort(([a], [b]) => byId(a, b)));
  const quotes = new Map((previous?.quotes ?? []).map((quote) => [quoteKey(quote), { ...quote, status: 'last-known' }]));
  const history = [...(previous?.history ?? [])];
  for (const event of documentedHistory) {
    if (!history.some((row) => row.event === event.event && row.date === event.date && quoteKey(row) === quoteKey(event))) history.push(event);
  }
  history.sort((a, b) => a.date.localeCompare(b.date));
  const recorded = new Map(history.map((event) => [quoteKey(event), event]));
  for (const { rows = [], url, id } of results) {
    for (const row of rows) {
      if (!validateQuote(row) || !validUrl(url)) throw new Error(`Invalid validated offer from ${id}`);
      const key = quoteKey(row);
      if (quotes.get(key)?.status === 'observed') throw new Error(`Duplicate quote: ${key}`);
      quotes.set(key, { ...row, status: 'observed', seenAt: checkedAt, source: url });
      const last = recorded.get(key);
      // Keep observation dates, not a fabricated daily series or FX movements.
      const changed = row.amount !== last?.amount || row.currency !== last?.currency ||
        JSON.stringify(row.amounts) !== JSON.stringify(last?.amounts);
      if (changed || last?.event === 'announcement') {
        const event = { ...row, date: checkedAt.slice(0, 10), source: url, event: 'observation' };
        history.push(event);
        recorded.set(key, event);
      }
    }
  }

  const current = [...quotes.values()].map((quote) => {
    const rate = fx[quote.currency];
    const comparable = quote.cycle !== 'listed' && (quote.currency === 'USD' || fresh(rate?.date, checkedAt, maxFxAgeDays));
    const usd = comparable ? Math.round(quote.amount / (rate?.rate ?? 1) * 1e6) / 1e6 : null;
    return { ...quote, usd, rankable: quote.status === 'observed' && quote.market !== null && usd !== null && fresh(quote.seenAt, checkedAt, maxQuoteAgeDays) };
  }).sort((a, b) => byId(`${a.plan}:${a.channel}:${a.cycle}`, `${b.plan}:${b.channel}:${b.cycle}`) ||
    Number(b.rankable) - Number(a.rankable) || (a.usd ?? Infinity) - (b.usd ?? Infinity) || byId(a.market ?? '', b.market ?? ''));

  return validateSnapshot({
    schema: 1, checkedAt, limits: { quoteDays: maxQuoteAgeDays, fxDays: maxFxAgeDays },
    providers, markets, fx: { source: fxSource, rates: fx }, quotes: current, history,
    coverage: { attempted: results.length, succeeded: results.filter((entry) => entry.rows?.length).length },
  });
}

export function validateSnapshot(data) {
  if (data.schema !== 1 || !dateStamp(data.checkedAt) || !data.fx?.rates || !Array.isArray(data.quotes) ||
      !Array.isArray(data.history) || !data.coverage || data.providers?.length !== providers.length || data.markets?.length !== markets.length) {
    throw new Error('Invalid subscription snapshot schema');
  }
  const ids = new Set();
  for (const row of data.quotes) {
    const key = quoteKey(row);
    if (!validateQuote(row) || !validUrl(row.source) || !dateStamp(row.seenAt) ||
        !['observed', 'last-known'].includes(row.status) || ids.has(key)) throw new Error(`Invalid snapshot quote: ${key}`);
    ids.add(key);
  }
  for (const point of data.history) {
    if (!validateQuote(point) || !validUrl(point.source) || !dateStamp(point.date) ||
        !['announcement', 'observation'].includes(point.event)) throw new Error(`Invalid history: ${quoteKey(point)}`);
  }
  return data;
}

export function shouldPublish(previous, next) {
  if (!previous || previous.checkedAt.slice(0, 10) !== next.checkedAt.slice(0, 10)) return true;
  const quoteDigest = (data) => data.quotes.map((row) => [quoteKey(row), row.currency, row.amount,
    row.amounts, row.status, row.source, row.rankable]).sort(([a], [b]) => byId(a, b));
  return JSON.stringify(quoteDigest(previous)) !== JSON.stringify(quoteDigest(next)) ||
    JSON.stringify(previous.fx.rates) !== JSON.stringify(next.fx.rates) ||
    JSON.stringify(previous.providers) !== JSON.stringify(next.providers) ||
    previous.history.length !== next.history.length;
}

export function snapshotText(data) {
  const compact = (items) => `[\n${items.map((item) => `    ${JSON.stringify(item)}`).join(',\n')}\n  ]`;
  return `{\n${Object.entries(data).map(([key, value]) => `  ${JSON.stringify(key)}: ${Array.isArray(value)
    ? compact(value) : JSON.stringify(value)}`).join(',\n')}\n}\n`;
}
