import {
  HTTPFacilitatorClient, decodePaymentSignatureHeader,
  encodePaymentRequiredHeader, encodePaymentResponseHeader,
} from '@x402/core/http';
import { PaymentPayloadV2Schema } from '@x402/core/schemas';
import { SettleError, VerifyError } from '@x402/core/types';
import catalog from '../../../src/data/site/agent_catalog.json' with { type: 'json' };

const origin = 'https://kannmu.com';
const resource = {
  url: origin + catalog.path,
  description: 'Unified Kannmu tools, games and gyms index, newest updates first',
  mimeType: 'application/json',
};
const offer = {
  scheme: 'exact', network: 'eip155:8453', amount: catalog.amountMicroUSDC,
  asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  payTo: catalog.payTo, maxTimeoutSeconds: 60,
  extra: { name: 'USD Coin', version: '2', assetTransferMethod: 'eip3009' },
};
const facilitator = new HTTPFacilitatorClient({ url: 'https://v2.facilitator.mogami.tech', timeoutMs: 30000 });
const headers = {
  'Cache-Control': 'private, no-store',
  'Cloudflare-CDN-Cache-Control': 'no-store',
  'CDN-Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Expose-Headers': 'PAYMENT-REQUIRED, PAYMENT-RESPONSE',
};

function challenge(error, failure) {
  const required = { x402Version: 2, error, resource, accepts: [offer] };
  const body = { ...required, accepts: [{ ...offer, maxAmountRequired: offer.amount }] };
  return Response.json(body, { status: 402, headers: {
    ...headers, 'PAYMENT-REQUIRED': encodePaymentRequiredHeader(required),
    ...(failure && { 'PAYMENT-RESPONSE': encodePaymentResponseHeader(failure) }),
  } });
}

function readPayment(header) {
  if (header.length > 16384) return null;
  const payment = PaymentPayloadV2Schema.parse(decodePaymentSignatureHeader(header));
  const { accepted, payload } = payment;
  const auth = payload.authorization;
  if ((payment.resource && payment.resource.url !== resource.url) ||
      accepted.scheme !== offer.scheme || accepted.network !== offer.network ||
      accepted.amount !== offer.amount || accepted.maxTimeoutSeconds !== offer.maxTimeoutSeconds ||
      accepted.payTo.toLowerCase() !== offer.payTo || accepted.asset.toLowerCase() !== offer.asset.toLowerCase() ||
      accepted.extra?.assetTransferMethod !== offer.extra.assetTransferMethod ||
      (accepted.extra.paymentFlow ?? 'authorization') !== 'authorization' ||
      !/^0x[0-9a-f]+$/i.test(payload.signature) || auth?.value !== offer.amount ||
      auth.to.toLowerCase() !== offer.payTo || !/^0x[0-9a-f]{40}$/i.test(auth.from) ||
      !/^0x[0-9a-f]{64}$/i.test(auth.nonce) || !/^\d+$/.test(auth.validAfter) ||
      !/^\d+$/.test(auth.validBefore)) return null;
  // Never let buyer-supplied metadata define settlement terms.
  return { x402Version: 2, accepted: offer, resource, payload: { signature: payload.signature, authorization: auth } };
}

async function buildIndex() {
  const sources = ['tools', 'games', 'gyms'];
  const lists = await Promise.all(sources.map(async kind => {
    // Fixed Pages URLs: no Worker recursion, forwarded payment headers or user-selected upstreams.
    const response = await fetch(`https://kannmu-github-io.pages.dev/${kind}/catalog.json`, {
      redirect: 'error', signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('Catalog unavailable');
    const data = (await response.json())[kind];
    if (!Array.isArray(data) || !data.length) throw new Error('Empty catalog');
    return data.map(({ id, updated_at, name, url, localized_urls, summary, resources }) => {
      if (!id || !url || !name || !updated_at) throw new Error('Incomplete record');
      return { kind, id, updated_at, name, url, localized_urls, summary, resources };
    });
  }));
  const items = lists.flat().sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  return JSON.stringify({ sources: sources.map(kind => `${origin}/${kind}/catalog.json`), count: items.length, items });
}

async function serve(request) {
  const url = new URL(request.url);
  if (url.pathname !== catalog.path) return Response.json({ error: 'Not found' }, { status: 404, headers });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
    ...headers, 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Allow-Headers': 'PAYMENT-SIGNATURE',
  } });
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD, OPTIONS' } });
  }
  const signature = request.headers.get('PAYMENT-SIGNATURE');
  if (!signature || request.method === 'HEAD') return challenge('PAYMENT-SIGNATURE required for GET');
  let payment;
  try { payment = readPayment(signature); } catch { return challenge('Invalid payment payload'); }
  if (!payment) return challenge('Payment does not match offer');

  let settling = false;
  try {
    const verified = await facilitator.verify(payment, offer);
    if (!verified.isValid) return challenge('Invalid payment');
    // Prepare the complete response before charging. Never release it on verification alone.
    const body = await buildIndex();
    settling = true;
    const receipt = await facilitator.settle(payment, offer);
    // The facilitator also uses the Base alias in settlement responses.
    if (receipt.network === 'base') receipt.network = offer.network;
    if (!receipt.success && !receipt.transaction && receipt.errorReason !== 'settlement_pending') {
      return challenge('Settlement rejected', receipt);
    }
    if (!receipt.success || receipt.network !== offer.network || !/^0x[\da-f]{64}$/i.test(receipt.transaction) ||
        (receipt.amount != null && receipt.amount !== offer.amount)) throw new Error('Unconfirmed settlement');
    return new Response(body, { headers: {
      ...headers, 'Content-Type': resource.mimeType, 'PAYMENT-RESPONSE': encodePaymentResponseHeader(receipt),
    } });
  } catch (error) {
    if (error instanceof VerifyError && error.statusCode < 500) return challenge('Invalid payment');
    if (error instanceof SettleError && error.statusCode < 500 && !error.transaction &&
        error.errorReason !== 'settlement_pending') {
      return challenge('Settlement rejected', { success: false, transaction: '', network: offer.network,
        errorReason: error.errorReason || 'settlement_failed' });
    }
    // An interrupted settle may have gone on-chain. Don't invite an automatic second charge.
    return Response.json({ error: settling ? 'Settlement uncertain. Check payment before retrying.' : 'Service unavailable' },
      { status: 503, headers });
  }
}

export default { fetch: serve };
