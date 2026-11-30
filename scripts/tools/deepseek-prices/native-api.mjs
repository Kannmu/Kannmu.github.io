const deepInfraId = 'deepseek-ai/DeepSeek-V4.1-Flash-1017';
const deepInfraFeed = 'https://api.deepinfra.com/models/list';
const cloudflareId = '@cf/deepseek-ai/deepseek-v4.1-flash-1017';
const cloudflareModelUrl = 'https://developers.cloudflare.com/workers-ai/models/deepseek-v4.1-flash-1017/';
const empty = status => ({ status, offers: [], plans: [] });
const result = (modelId, offers) => ({ status: 'verified', modelId, offers, plans: [] });
const finiteRate = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const roundRate = value => Number(value.toFixed(12));

export function deepInfraPrices(catalog, now = Date.now()) {
  if (!Array.isArray(catalog) || !catalog.length || catalog.some(row => typeof row?.model_name !== 'string')) {
    throw new Error('Invalid DeepInfra catalog');
  }
  const models = catalog.filter(row => row.model_name === deepInfraId);
  if (!models.length) return empty('not-listed');
  const [{ type, pricing, private: privateModel, deprecated }] = models;
  if (models.length !== 1 || type !== 'text-generation' || pricing?.type !== 'tokens') throw new Error('Invalid DeepInfra model or pricing type');
  if (privateModel || deprecated) return empty('not-listed');
  const {
    cents_per_input_token: input, cents_per_output_token: output, rate_per_input_token_cached: cache,
    rate_per_service_tier_flex: flex, rate_per_input_token_cache_write: write,
    discount = 0, discount_ends_at: discountEnd,
  } = pricing;
  const expires = discountEnd == null ? Infinity : Date.parse(discountEnd);
  if (!finiteRate(input) || !finiteRate(output) || !finiteRate(discount) || discount >= 1 || Number.isNaN(expires) ||
    (cache != null && (!finiteRate(cache) || cache > 1)) || (flex != null && (!finiteRate(flex) || flex <= 0 || flex > 1)) ||
    (write != null && write !== 0)) throw new Error('Invalid DeepInfra token tariff');
  // The feed uses US cents per token. Cache and Flex are multipliers, and the current discount is applied once.
  const amount = 10_000 * (now < expires ? 1 - discount : 1);
  const offer = (key, name, multiplier) => ({
    id: `deepinfra-${key}`, name, modelId: deepInfraId, currency: 'USD', mode: 'live', ...(key !== 'standard' && { tier: key }),
    rates: { input: roundRate(input * amount * multiplier), output: roundRate(output * amount * multiplier),
      cachedInput: cache == null ? null : roundRate(input * amount * multiplier * cache) },
  });
  return result(deepInfraId, [offer('standard', '', 1), ...(flex == null ? [] : [offer('flex', 'Flex', flex)])]);
}

export function cloudflarePrices(markdown) {
  const heading = /^# (.+)$/m.exec(markdown)?.[1]?.trim();
  if (!heading) throw new Error('Missing Cloudflare model heading');
  if (heading !== 'deepseek-v4.1-flash-1017') return empty('not-listed');
  const id = /^Model ID\s+`([^`]+)`/m.exec(markdown)?.[1];
  if (id !== cloudflareId) return empty('unverified');
  const rows = [...markdown.matchAll(/^\|\s*Unit Pricing\s*\|\s*([^|]+)\|\s*$/gm)];
  if (rows.length !== 1) throw new Error('Missing or ambiguous Cloudflare unit price');
  const rates = new Map();
  for (const field of rows[0][1].trim().split(/\s*,\s*/)) {
    const rate = /^\$(\d+(?:\.\d+)?)\s+per M (input|output|cached input) tokens$/.exec(field);
    if (!rate || !finiteRate(Number(rate[1])) || rates.has(rate[2])) throw new Error('Invalid Cloudflare per-million token tariff');
    rates.set(rate[2], Number(rate[1]));
  }
  if (!rates.has('input') || !rates.has('output')) throw new Error('Incomplete Cloudflare token tariff');
  return result(cloudflareId, [{ id: 'cloudflare-workers-live', name: '', modelId: cloudflareId, currency: 'USD', mode: 'live',
    ...(/^(?:\*\*)?Paid access required\b/m.test(markdown) && { billing: 'paid-method' }),
    rates: { input: rates.get('input'), output: rates.get('output'), cachedInput: rates.get('cached input') ?? null } }]);
}

export const nativeApiCollectors = [
  { id: 'deepinfra', name: 'DeepInfra', url: `https://deepinfra.com/${deepInfraId}`, evidence_url: deepInfraFeed,
    collect: async fetchText => deepInfraPrices(JSON.parse(await fetchText(deepInfraFeed))) },
  { id: 'cloudflare-workers', name: 'Cloudflare Workers AI', url: cloudflareModelUrl, evidence_url: `${cloudflareModelUrl}index.md`,
    collect: async fetchText => {
      try { return cloudflarePrices(await fetchText(`${cloudflareModelUrl}index.md`)); }
      catch (error) { if (error.status === 404) return empty('not-listed'); throw error; }
    } },
];
