import assert from 'node:assert/strict';
import test from 'node:test';
import { extraApiCollectors } from './extra-api.mjs';

const modelId = 'deepseek-ai/DeepSeek-V4.1-Flash-1017';
const label = 'DeepSeek V4.1 Flash 1017';
const fireworksModelId = 'accounts/fireworks/models/deepseek-v4p1-flash-1017';
const fireworksConsole = 'https://app.fireworks.ai/models/fireworks/deepseek-v4p1-flash-1017';
const [together, fireworks, sail] = extraApiCollectors;
const resolve = (source, markdown, html) => source.collect(async url => {
  if (url === source.evidence_url) {
    if (markdown instanceof Error) throw markdown;
    return markdown;
  }
  assert.equal(url, source.url);
  assert.equal(typeof html, 'string');
  return html;
});

const togetherDoc = `## Chat models

| Organization | Model name | API model string | Context length | Input pricing (per 1M tokens) | Cached input pricing (per 1M tokens) | Output pricing (per 1M tokens) | Quantization |
| :- | :- | :- | :- | :- | :- | :- | :- |
| DeepSeek | DeepSeek V4.1 Flash | deepseek-ai/DeepSeek-V4.1-Flash | 1000000 | $0.10 | - | $0.20 | FP8 |
| DeepSeek | ${label} | ${modelId} | 1000000 | \\$0.30 | \\$0.006 | \\$1.20 | FP8 |
| DeepSeek | ${label} Fast | ${modelId}-fast | 1000000 | $0.60 | $0.012 | $2.40 | FP8 |

## US-only inference`;
const togetherPage = `<h1>${label}</h1><p data-copy-target>${modelId}</p>
<li class="models-d-content_box-item"><div class="opacity-70"><div>Input price</div></div>
<p>$0.30&nbsp;/ 1M tokens</p><p>$0.006 (cached)/1M</p></li>
<li class="models-d-content_box-item"><div class="opacity-70"><div>Output price</div></div><p>$1.20&nbsp;/ 1M tokens</p></li>`;

const fireworksDoc = `## Text and vision models

Prices are **input / cached input / output** (USD per 1M tokens).

| Model | Standard | Priority |
| - | - | - |
| [${label}](${fireworksConsole}) | $0.30 / $0.006 / $1.20 | $0.375 / $0.0075 / $1.50 |
| [${label} Flex](${fireworksConsole}) | $0.15 / $0.003 / $0.60 | \u2014 |
| [${label} Ultra-fast](${fireworksConsole}) | $1.20 / $0.024 / $4.80 | \u2014 |
| [${label} (US)](${fireworksConsole}) | $0.45 / $0.009 / $1.80 | $0.5625 / $0.01125 / $2.25 |

## Embeddings`;

const sailRow = (modelCell, tier, input, cache, output) => `<tr>${modelCell}<td>${tier}</td><td>${input}</td><td>${cache}</td><td>${output}</td></tr>`;
const sailDoc = `## Core models

USD

per 1M tokens

<table>
<thead><tr><th>Model</th><th>[Tier](https://docs.sailresearch.com/service-tiers.md)</th><th>Input</th><th>Cached</th><th>Output</th></tr></thead>
<tbody>${sailRow('<td rowspan="3">DeepSeek ' + label + ' `' + modelId + '`</td>', 'Default (ASAP)', '0.09', '0.006', '0.30')}
${sailRow('', 'Balanced', '0.07', '0.005', '0.22')}
${sailRow('', 'Flex', '0.05', '0.004', '0.15')}</tbody>
</table>

## Flex-only models`;

function assertRates(quote, input, output, cachedInput) {
  assert.equal(quote.currency, 'USD');
  assert.equal(quote.mode, 'live');
  assert.deepEqual(quote.rates, { input, output, cachedInput });
}

test('Together uses the exact API model column and keeps the separate Fast model', async () => {
  const result = await resolve(together, togetherDoc);
  assert.equal(result.status, 'verified');
  assert.equal(result.modelId, modelId);
  assert.deepEqual(result.plans, []);
  const [standard, fast] = result.offers;
  assertRates(standard, 0.30, 1.20, 0.006);
  assertRates(fast, 0.60, 2.40, 0.012);
  assert.equal(fast.modelId, `${modelId}-fast`);
  assert.equal(fast.name, 'Fast');
  assert.equal(standard.quantization, 'fp8');
  assert.equal((await resolve(together, togetherDoc.replaceAll(modelId, 'deepseek-ai/DeepSeek-V4.1-Flash-1130'))).status, 'not-listed');
  await assert.rejects(resolve(together, togetherDoc.replace('Cached input pricing (per 1M tokens)', 'Cached input pricing (per 1K tokens)')), /table headings/);
});

test('Together can verify the standard price card when the docs are blocked', async () => {
  const blocked = Object.assign(new Error('HTTP 403'), { status: 403 });
  const result = await resolve(together, blocked, togetherPage);
  assert.equal(result.status, 'verified');
  assert.equal(result.offers.length, 1);
  assertRates(result.offers[0], 0.30, 1.20, 0.006);
  assert.equal((await resolve(together, blocked, togetherPage.replace(modelId, 'deepseek-ai/DeepSeek-V4.1-Flash'))).status, 'unverified');
  await assert.rejects(resolve(together, blocked, togetherPage.replaceAll('1M tokens', '1K tokens')), /token rate/);
});

test('Fireworks uses the exact linked model identity and independently priced service tiers', async () => {
  const result = await resolve(fireworks, fireworksDoc);
  assert.equal(result.status, 'verified');
  assert.equal(result.modelId, fireworksModelId);
  const [standard, priority, flex, ultrafast] = result.offers;
  assertRates(standard, 0.30, 1.20, 0.006);
  assertRates(priority, 0.375, 1.50, 0.0075);
  assertRates(flex, 0.15, 0.60, 0.003);
  assertRates(ultrafast, 1.20, 4.80, 0.024);
  assert.equal(flex.name, 'Flex');
  assert.equal(flex.modelId, 'accounts/fireworks/routers/deepseek-v4p1-flash-1017-flex');
  assert.equal(result.offers.length, 4);
  assert.equal((await resolve(fireworks, fireworksDoc.replaceAll(fireworksConsole, 'https://app.fireworks.ai/models/fireworks/deepseek-v4p1-flash'))).status, 'unverified');
});

test('Sail reports ASAP only and never rates a queued or adjacent model as live', async () => {
  const result = await resolve(sail, sailDoc);
  assert.equal(result.status, 'verified');
  assert.equal(result.modelId, modelId);
  assert.equal(result.offers.length, 1);
  assert.equal(result.offers[0].tier, 'asap');
  assertRates(result.offers[0], 0.09, 0.30, 0.006);
  assert.equal((await resolve(sail, sailDoc.replace(modelId, 'deepseek-ai/DeepSeek-V4.1-Flash'))).status, 'not-listed');
  await assert.rejects(resolve(sail, sailDoc.replace('rowspan="3"', 'rowspan="2"')), /tier grouping/);
  await assert.rejects(resolve(sail, sailDoc.replace('per 1M tokens', 'per 1K tokens')), /pricing units/);
});
