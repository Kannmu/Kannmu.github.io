import assert from 'node:assert/strict';
import test from 'node:test';
import { cloudflarePrices, deepInfraPrices } from './native-api.mjs';

const model = {
  model_name: 'deepseek-ai/DeepSeek-V4.1-Flash-1017',
  type: 'text-generation',
  pricing: { type: 'tokens', discount: 0.51, cents_per_input_token: 0.00002, cents_per_output_token: 0.00006,
    rate_per_input_token_cached: 0.03, rate_per_service_tier_flex: 0.8 },
};
const cloudflare = `# deepseek-v4.1-flash-1017

Model ID

\`@cf/deepseek-ai/deepseek-v4.1-flash-1017\` Copy

Paid access required

| Model Info | |
| --- | --- |
| Unit Pricing | $0.30 per M input tokens, $1.20 per M output tokens, $0.006 per M cached input tokens |
`;

test('DeepInfra converts US cents/token and applies the active discount and Flex multiplier once', () => {
  const { status, offers } = deepInfraPrices([model]);
  assert.equal(status, 'verified');
  assert.deepEqual(offers.map(row => row.rates), [
    { input: 0.098, output: 0.294, cachedInput: 0.00294 }, { input: 0.0784, output: 0.2352, cachedInput: 0.002352 },
  ]);
  assert.equal(offers[1].tier, 'flex');
  const expired = { ...model, pricing: { ...model.pricing, discount_ends_at: '2026-11-29T03:00:00Z' } };
  assert.equal(deepInfraPrices([expired], Date.parse('2026-11-30T03:00:00Z')).offers[0].rates.output, 0.6);
});

test('DeepInfra does not match a different release or price type', () => {
  assert.equal(deepInfraPrices([{ ...model, model_name: 'deepseek-ai/DeepSeek-V4.1-Flash' }]).status, 'not-listed');
  assert.throws(() => deepInfraPrices([model, model]), /Invalid DeepInfra model/);
  assert.throws(() => deepInfraPrices([{ ...model, pricing: { ...model.pricing, type: 'seconds' } }]), /pricing type/);
});

test('Cloudflare reads the exact Workers AI request ID and the published USD tariff', () => {
  const result = cloudflarePrices(cloudflare);
  assert.equal(result.status, 'verified');
  assert.equal(result.modelId, '@cf/deepseek-ai/deepseek-v4.1-flash-1017');
  assert.equal(result.offers[0].billing, 'paid-method');
  assert.deepEqual(result.offers[0].rates, { input: 0.3, output: 1.2, cachedInput: 0.006 });
  assert.equal(cloudflarePrices(cloudflare.replace('@cf/deepseek-ai/deepseek-v4.1-flash-1017', '@cf/deepseek-ai/deepseek-v4-flash-0731')).status, 'unverified');
  assert.throws(() => cloudflarePrices(cloudflare.replace('per M output', 'per K output')), /Invalid Cloudflare per-million/);
});
