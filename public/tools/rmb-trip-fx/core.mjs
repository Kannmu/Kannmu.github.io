export function parseAmount(raw, bounds) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text || text.length > 32 || !/^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/.test(text)) return null;
  if ((text.split('.')[1]?.length ?? 0) > bounds.decimal_places) return null;
  const value = Number(text);
  return value >= bounds.min && value <= bounds.max ? value : null;
}

export function readState(params, currencies, bounds) {
  const selected = currencies.find(row => row.code === params.get('currency')?.toUpperCase()) ?? currencies[0];
  const mode = params.get('mode') === 'from-cny' ? 'from-cny' : 'to-cny';
  return {
    currency: selected.code,
    mode,
    days: params.get('days') === '90' ? '90' : '30',
    amount: parseAmount(params.get('amount'), bounds) ?? (mode === 'from-cny' ? 1000 : selected.sample.meal.local),
  };
}

export function stateURL(base, state) {
  const url = new URL(base);
  for (const key of ['currency', 'mode', 'amount', 'days']) url.searchParams.set(key, state[key]);
  return url;
}

export function quote(row, amount, mode, days) {
  const toCny = mode === 'to-cny';
  const key = toCny ? 'cny_per_unit' : 'units_per_cny';
  const rate = row.rate[key];
  const min = amount * row.windows[days][`min_${key}`];
  const max = amount * row.windows[days][`max_${key}`];
  const current = amount * rate;
  return {
    current, min, max, rate,
    inputUnit: toCny ? row.code : 'CNY',
    outputUnit: toCny ? 'CNY' : row.code,
    gap: Math.max(0, toCny ? current - min : max - current),
    position: max === min ? 50 : Math.max(0, Math.min(100, 100 * (current - min) / (max - min))),
  };
}
