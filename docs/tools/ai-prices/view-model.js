const day = 86_400_000;
const recent = (date, now, maxDays) => {
  const elapsed = now - Date.parse(date);
  return elapsed >= -300_000 && elapsed <= maxDays * day;
};
const isCurrent = (data, row, now) => row.status === 'observed' && recent(row.seenAt, now, data.limits.quoteDays);
const countMarkets = (rows) => new Set(rows.map((row) => row.market).filter(Boolean)).size;

export function platformCoverage(data, plan, now = Date.now()) {
  const offers = data.quotes.filter((row) => row.plan === plan);
  return ['web', 'ios'].flatMap((channel) => {
    const rows = offers.filter((row) => row.channel === channel);
    if (channel !== 'web' && !rows.length) return [];
    return [{
      channel,
      marketCount: countMarkets(rows.filter((row) => isCurrent(data, row, now))),
      knownCount: countMarkets(rows),
      hasReference: rows.some((row) => row.market === null),
    }];
  });
}

export function selectPlatform(coverage, preferred) {
  if (coverage.some((entry) => entry.channel === preferred)) return preferred;
  // Keep Web on ties, but use the broader last-known view if all prices have aged out.
  const best = coverage.reduce((chosen, entry) => {
    if (entry.marketCount !== chosen.marketCount) return entry.marketCount > chosen.marketCount ? entry : chosen;
    if (!entry.marketCount && entry.knownCount > chosen.knownCount) return entry;
    return chosen;
  });
  return best.channel;
}

export function rate(data, currency, now = Date.now()) {
  if (currency === 'USD') return 1;
  const entry = data.fx.rates[currency];
  return entry && recent(entry.date, now, data.limits.fxDays) ? entry.rate : null;
}

export function cohort(data, { plan, channel, cycle, currency = 'USD' }, now = Date.now()) {
  const displayRate = rate(data, currency, now);
  const rows = data.quotes.filter((row) => row.plan === plan && row.channel === channel && row.cycle === cycle).map((row) => {
    const localRate = rate(data, row.currency, now);
    const current = isCurrent(data, row, now);
    const usd = cycle === 'listed' || !localRate ? null : row.amount / localRate;
    return { ...row, current, usd, converted: usd !== null && displayRate ? usd * displayRate : null, rank: null };
  });
  const ranked = rows.filter((row) => row.current && row.market && row.usd !== null)
    .sort((a, b) => a.usd - b.usd || a.market.localeCompare(b.market));
  let previous = null;
  ranked.forEach((row, index) => {
    const cents = Math.round(row.usd * 100);
    row.rank = cents === previous ? ranked[index - 1].rank : index + 1;
    previous = cents;
  });
  return { rows, ranked, reference: rows.find((row) => row.market === null) };
}

export function filterMarkets(data, group, { query = '', includeUnpriced = false, sort = 'asc' }, lang) {
  const needle = query.trim().toLocaleLowerCase();
  const known = new Map(group.rows.filter((row) => row.market).map((row) => [row.market, row]));
  const result = data.markets.filter(({ code, en, zh }) =>
    (known.has(code) || includeUnpriced || needle) && (!needle || [code, en, zh].some((text) => text.toLocaleLowerCase().includes(needle))))
    .map((market) => ({ market, row: known.get(market.code) }));
  const collator = new Intl.Collator(lang === 'zh' ? 'zh-CN' : 'en');
  const byName = (a, b) => collator.compare(a.market[lang], b.market[lang]);
  return result.sort((a, b) => {
    if (sort === 'name') return byName(a, b);
    const first = a.row?.rank;
    const second = b.row?.rank;
    if (first && second) return (sort === 'desc' ? second - first : first - second) || byName(a, b);
    return Number(Boolean(second)) - Number(Boolean(first)) || Number(Boolean(b.row)) - Number(Boolean(a.row)) || byName(a, b);
  });
}

export function median(ranked) {
  if (!ranked.length || ranked[0].converted === null) return null;
  const middle = Math.floor(ranked.length / 2);
  return (ranked[middle].converted + ranked[Math.floor((ranked.length - 1) / 2)].converted) / 2;
}
