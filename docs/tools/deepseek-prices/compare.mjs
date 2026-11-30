export const DEFAULT_USAGE = Object.freeze({ input: 1, output: 0.25, cached: 0, currency: 'USD', mode: 'live', period: 'off-peak' });

export function quote(offer, usage) {
  const rates = usage.period === 'peak' && offer.schedule !== 'range' ? (offer.peakRates ?? offer.rates) : offer.rates;
  const cost = ({ input, output, cachedInput }) => {
    const cached = usage.input * usage.cached / 100;
    const fresh = usage.input - cached;
    if (cached > 0 && cachedInput == null) return null;
    return Number((fresh * input + cached * (cachedInput ?? 0) + usage.output * output).toFixed(12));
  };
  const low = cost(rates);
  const high = offer.schedule === 'range' ? cost(offer.peakRates) : low;
  return { rates, low, high };
}

export function rankApi(offers, usage = DEFAULT_USAGE) {
  return offers.filter(offer => offer.currency === usage.currency && offer.mode === usage.mode &&
      (!usage.source || offer.source === usage.source))
    .map(offer => ({ offer, ...quote(offer, usage) }))
    .sort((a, b) => (a.high ?? Infinity) - (b.high ?? Infinity) || a.offer.id.localeCompare(b.offer.id, 'en'));
}

export function planTotal(plan) {
  return plan.monthly * (plan.minSeats ?? 1);
}
