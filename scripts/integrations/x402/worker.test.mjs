import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  decodePaymentRequiredHeader, decodePaymentResponseHeader, encodePaymentSignatureHeader,
} from '@x402/core/http';
import { PaymentRequiredV2Schema } from '@x402/core/schemas';
import catalog from '../../../src/data/site/agent_catalog.json' with { type: 'json' };
import worker from './worker.mjs';

const endpoint = 'https://kannmu.com/agent/catalog';
const get = signature => worker.fetch(new Request(endpoint, {
  headers: signature ? { 'PAYMENT-SIGNATURE': signature } : {},
}));
const required = response => PaymentRequiredV2Schema.parse(
  decodePaymentRequiredHeader(response.headers.get('PAYMENT-REQUIRED')),
);

async function assertChallenge(response, error) {
  assert.equal(response.status, 402);
  const challenge = decodePaymentRequiredHeader(response.headers.get('PAYMENT-REQUIRED'));
  assert.equal(challenge.error, error);
  const [accepted] = challenge.accepts;
  assert.equal(Object.hasOwn(accepted, 'maxAmountRequired'), false);
  assert.deepEqual(await response.json(), {
    x402Version: 2, error, resource: challenge.resource,
    accepts: [{ ...accepted, maxAmountRequired: accepted.amount }],
  });
}

async function examplePayment() {
  const { resource, accepts: [accepted] } = required(await get());
  return { x402Version: 2, resource, accepted, payload: {
    signature: '0x' + '11'.repeat(64) + '1b',
    authorization: { from: '0x' + '12'.repeat(20), to: accepted.payTo, value: accepted.amount,
      validAfter: '0', validBefore: String(Math.floor(Date.now() / 1000) + 60), nonce: '0x' + '34'.repeat(32) },
  } };
}

test('the only production route is inside /agent/ and unpaid requests are never cached', async () => {
  const config = JSON.parse(readFileSync(new URL('wrangler.jsonc', import.meta.url)));
  assert.deepEqual(config.routes, [{ pattern: 'https://kannmu.com/agent/*', zone_name: 'kannmu.com' }]);
  assert.equal(config.workers_dev, false);
  const response = await get();
  await assertChallenge(response, 'PAYMENT-SIGNATURE required for GET');
  assert.equal(response.headers.has('PAYMENT-RESPONSE'), false);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(response.headers.get('cloudflare-cdn-cache-control'), 'no-store');
  const challenge = required(response);
  assert.equal(challenge.resource.url, endpoint);
  assert.match(catalog.amountMicroUSDC, /^[1-9]\d*$/);
  assert.deepEqual(challenge.accepts, [{
    scheme: 'exact', network: 'eip155:8453', amount: catalog.amountMicroUSDC,
    asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    payTo: '0xfa730a688df6a37db9f066c78b3add14513eb7d1', maxTimeoutSeconds: 60,
    extra: { name: 'USD Coin', version: '2', assetTransferMethod: 'eip3009' },
  }]);
});

test('malformed payments and mismatched offers never reach the facilitator', async t => {
  const upstream = t.mock.method(globalThis, 'fetch', () => { throw new Error('unexpected'); });
  const payment = await examplePayment();
  payment.accepted.amount = '0';
  for (const signature of ['invalid', encodePaymentSignatureHeader(payment)]) {
    const response = await get(signature);
    assert.equal(response.status, 402);
    required(response);
  }
  assert.equal(upstream.mock.callCount(), 0);
});

test('prepare the index before settlement and only release it with a confirmed transaction', async t => {
  const payment = await examplePayment();
  const signature = encodePaymentSignatureHeader(payment);
  const transaction = '0x' + '56'.repeat(32);
  const rejection = { success: false, transaction: '', network: payment.accepted.network,
    errorReason: 'insufficient_funds' };
  const payer = payment.payload.authorization.from;
  let verified = false, available = false, settlement = 'timeout', settlements = 0;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const path = new URL(url).pathname;
    if (path === '/verify') return Response.json({ isValid: verified });
    if (path === '/settle') {
      settlements++;
      assert.deepEqual(JSON.parse(init.body).paymentRequirements, payment.accepted);
      if (settlement === 'timeout') throw new Error('timeout');
      if (settlement !== 'confirmed') {
        return Response.json({ ...rejection, payer }, { status: settlement === 'receipt' ? 200 : 400 });
      }
      return Response.json({ success: true, network: 'base', transaction });
    }
    if (!available) return new Response(null, { status: 500 });
    const kind = path.split('/')[1];
    return Response.json({ [kind]: [{ id: kind, name: kind, url, updated_at: kind === 'gyms' ? '2026' : '2025' }] });
  });
  assert.equal((await get(signature)).status, 402);
  verified = true;
  assert.equal((await get(signature)).status, 503);
  assert.equal(settlements, 0);
  available = true;
  const uncertain = await get(signature);
  assert.equal(uncertain.status, 503);
  assert.equal(uncertain.headers.has('PAYMENT-REQUIRED'), false);
  for (const mode of ['receipt', 'SettleError']) {
    settlement = mode;
    const rejected = await get(signature);
    await assertChallenge(rejected, 'Settlement rejected');
    assert.deepEqual(decodePaymentResponseHeader(rejected.headers.get('PAYMENT-RESPONSE')),
      mode === 'receipt' ? { ...rejection, payer } : rejection);
  }
  settlement = 'confirmed';
  const paid = await get(signature);
  assert.equal(paid.status, 200);
  assert.equal(paid.headers.get('cache-control'), 'private, no-store');
  const receipt = decodePaymentResponseHeader(paid.headers.get('PAYMENT-RESPONSE'));
  assert.equal(receipt.transaction, transaction);
  assert.equal(receipt.network, 'eip155:8453');
  const index = await paid.json();
  assert.equal(index.count, 3);
  assert.equal(index.items[0].kind, 'gyms');
  assert.equal((await get()).status, 402);
});
