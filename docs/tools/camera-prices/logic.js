export const MARKETS = ['us-sold', 'cn-sold', 'cn-ask', 'cn-archive'];
export const MIN_SAMPLES = 20;
const DAY = 86_400_000;
const freshness = { soldcomps: 45, retro: 110, film: 110, xianyu: 14 };

export function normalize(text) {
  return String(text ?? '').normalize('NFKC').toLowerCase().replace(/α/g, 'a').replace(/[^\p{L}\p{N}]/gu, '');
}

export function modelMatch(model, input) {
  const query = normalize(input);
  if (!query) return 1;
  const names = [model.name, model.id, ...(model.aliases || [])].map(normalize);
  if (names.includes(query)) return 4;
  const all = names.flatMap((name) => [name, normalize(model.brand) + name, normalize(model.zh) + name]);
  if (all.includes(query)) return 4;
  if (all.some((word) => word.startsWith(query))) return 3;
  if (all.some((word) => word.includes(query)) || [model.brand, model.zh].some((brand) => normalize(brand).includes(query))) return 2;
  const terms = input.trim().split(/\s+/).map(normalize).filter(Boolean);
  return terms.length > 1 && terms.every((term) => all.some((word) => word.includes(term))) ? 1 : 0;
}

export function priceStatus(row, market, now = Date.now()) {
  if (market === 'cn-archive') return 'archived';
  if (!row) return 'missing';
  const comparableDay = Date.parse(row.end || row.date);
  const cutoff = freshness[row.source];
  if (!Number.isFinite(comparableDay) || !cutoff || comparableDay > now + DAY || now - comparableDay > cutoff * DAY) return 'stale';
  if (row.count < MIN_SAMPLES) return 'small';
  if (row.scope === 'mixed' || row.scope === 'variant') return 'mixed';
  return 'fresh';
}

export function quoteResult(input, row, market, now = Date.now()) {
  const status = priceStatus(row, market, now);
  if (status !== 'fresh') return { status };
  if (!input.trim()) return { status: 'empty' };
  const price = Number(input);
  if (!/^\d+(?:\.\d{1,2})?$/.test(input) || !Number.isFinite(price) || price <= 0 || price > 10_000_000) return { status: 'invalid' };
  const position = price < row.low ? 'below' : price > row.high ? 'above' : 'within';
  return { status: position, delta: row.median ? (price - row.median) / row.median : null };
}

export function observations(data, id, market) {
  if (market === 'cn-archive') return data.archive.series[id] || [];
  return data.models[id]?.[market] || [];
}

export function historyFor(rows, days, now = Date.now()) {
  if (!rows.length) return [];
  const latest = rows.at(-1);
  // Never connect different publishers or item configurations as one trend.
  return rows.filter((row) => row.source === latest.source && row.scope === latest.scope && (!days || now - Date.parse(row.date) <= days * DAY));
}

export function currencyFor(market) {
  return market === 'us-sold' ? 'USD' : 'CNY';
}
