import assert from 'node:assert/strict';
import test from 'node:test';
import { collectAlibabaTokenPlan, collectTencentTokenPlan, collectHuaweiTokenPlan, extraPlanCollectors, extraPlanSources } from './extra-plans.mjs';

const target = 'deepseek-v4.1-flash-1017';
const name = 'DeepSeek-V4.1-Flash-1017';
const fetchOne = (source, body) => async (url) => { assert.equal(url, source); return body; };
const assertEmpty = (answer, status) => assert.deepEqual(answer, { status, offers: [], plans: [] });
const table = (headers, rows) => `<table><tr>${headers.map((x) => `<th>${x}</th>`).join('')}</tr>${rows.map((row) =>
  `<tr>${row.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</table>`;

const aliTiers = ['Lite', 'Essential', 'Standard', 'Pro'];
const newUser = (price) => `<br><a href="#tpp01-h-new-user-promo">Limited-time new-user price</a> <strong>\\$${price}/month</strong>`;
function alibabaFixture({ model = target, deadline = '23:59:59 on November 30, 2026 (UTC+8)' } = {}) {
  const pricing = table(['', ...aliTiers.map((x) => `${x} plan`)], [
    ['Pricing', '<strong>\\$6/month</strong>' + newUser(3), '<strong>\\$10/month</strong>' + newUser(5),
      '<strong>\\$18/month</strong>', '<strong>\\$43/month</strong>'],
    ['Monthly quota', '20,000 Credits', '45,000 Credits', '80,000 Credits', '200,000 Credits'],
  ]);
  const catalog = table(['Model ID', 'Capability'], [[model, 'Text generation'], ['deepseek-v4-pro', 'Text generation']]);
  return `# Overview\nToken Plan Personal Edition is an AI large model subscription service.\n`
    + `it is currently available only in the <strong>Singapore</strong> region.\n## Plans and pricing\n${pricing}\n`
    + `The limited-time new-user price is available until ${deadline}.\n## Supported models\n<Tab title="DeepSeek">${catalog}</Tab>\n`
    + `## Important information\nThis plan is intended for interactive use only within coding tools.\n${target}`;
}

const c = {
  general: '\u901a\u7528 Token Plan \u5957\u9910', hy: 'Hy Token Plan \u5957\u9910', available: '\u53ef\u7528\u6a21\u578b',
  support: '\u56db\u4e2a\u6863\u4f4d\u5957\u9910\u5747\u652f\u6301\u4ee5\u4e0b\u6a21\u578b',
  plan: '\u5957\u9910', limits: '\u7528\u91cf\u9650\u5236', price: '\u4ef7\u683c', context: '\u9002\u7528\u573a\u666f',
  note: '\u8bf4\u660e', model: '\u6a21\u578b\u540d\u79f0', each: '\u6bcf\u8ba2\u9605\u6708',
  points: '\u79ef\u5206', cnyMonthly: '\u5143/\u6708', interactive: '\u7981\u6b62\u4ee5 API \u8c03\u7528\u7684\u5f62\u5f0f\u7528\u4e8e\u81ea\u52a8\u5316\u811a\u672c',
};
const tiers = ['Lite', 'Standard', 'Pro', 'Max'];
function tencentFixture({ alias = target, model = name, scope = c.support, feeUnit = c.cnyMonthly } = {}) {
  function planGroup(heading, modelName, id, monthly, points) {
    return `## ${heading}\n${table([c.plan, c.limits, c.price, c.context], tiers.map((tier, i) => [
      `Plan <br>\uff08${tier}\uff09`, `${c.each}<br>${points[i]} ${c.points}`, `${monthly[i]}${feeUnit}`, '-',
    ]))}\n### ${c.available}\n${scope}.\n${table(['Model Name', 'Model ID', c.note], [[modelName, `- ${id}`, '-']])}\n`;
  }
  // Deliberately put the exact model in the wrong plan too, to prove it is ignored there.
  return planGroup(c.general, model, alias, [39, 99, 299, 599], [780, 1980, 5980, 11980])
    + planGroup(c.hy, name, target, [28, 78, 238, 468], [560, 1560, 4760, 9360])
    + `## Terms\n${c.interactive}`;
}

function huaweiFixture(models = tiers.map(() => name)) {
  const quota = ['5000\u4e07', '1.3\u4ebf', '3.8\u4ebf', '8.8\u4ebf'];
  const fees = [59, 149, 399, 799];
  return `# MaaS Token Plan\u8ba1\u8d39\n| ${[c.model, c.plan, c.context, c.limits, c.price].join(' | ')} |\n|:---|:---|:---|:---|:---|\n`
    + tiers.map((tier, i) => `| GLM-5.3 ${models[i]} | ${tier} | - | ${c.each}\uff1a${quota[i]} Tokens\u3002 | \u00a5${fees[i]}/\u6708 |`).join('\n');
}
const rates = (answer) => answer.plans.map((plan) => [plan.name, plan.monthly, plan.currency, plan.monthlyQuota.amount, plan.monthlyQuota.unit]);

test('Alibaba uses the exact catalog row and separates the time-limited offer from regular monthly fees', async () => {
  const page = fetchOne(extraPlanSources.alibaba, alibabaFixture());
  const active = await collectAlibabaTokenPlan(page, Date.parse('2026-11-30T15:59:59Z'));
  assert.equal(active.status, 'verified');
  assert.equal(active.modelId, target);
  assert.deepEqual(rates(active), [['Lite', 6, 'USD', 20000, 'credits'], ['Essential', 10, 'USD', 45000, 'credits'],
    ['Standard', 18, 'USD', 80000, 'credits'], ['Pro', 43, 'USD', 200000, 'credits']]);
  assert.equal(active.plans[0].region, 'Singapore');
  assert.equal(active.plans[0].scope, 'personal');
  assert.equal(active.plans[0].access, 'interactive-tools');
  assert.deepEqual(active.plans.map(({ introMonthly }) => introMonthly), [3, 5, undefined, undefined]);
  assert.equal(active.plans[0].introEndsAt, '2026-11-30T15:59:59Z');
  const expired = await collectAlibabaTokenPlan(page, Date.parse('2026-11-30T16:00:00Z'));
  assert.ok(expired.plans.every((plan) => !('introMonthly' in plan) && !('introEndsAt' in plan)));
});

test('Alibaba does not infer a revision from a generic alias, promotion prose, or missing section', async () => {
  assertEmpty(await collectAlibabaTokenPlan(fetchOne(extraPlanSources.alibaba, alibabaFixture({ model: 'deepseek-v4.1-flash' }))), 'unverified');
  assertEmpty(await collectAlibabaTokenPlan(fetchOne(extraPlanSources.alibaba, alibabaFixture({ model: 'deepseek-v4-flash-0731' }))), 'not-listed');
  await assert.rejects(collectAlibabaTokenPlan(fetchOne(extraPlanSources.alibaba, alibabaFixture().replace('## Supported models', '## Models'))), /missing or duplicate/);
});

test('Tencent validates all-tier inclusion in the General Plan and ignores Hy pricing', async () => {
  const response = await collectTencentTokenPlan(fetchOne(extraPlanSources.tencent, tencentFixture()));
  assert.equal(response.status, 'verified');
  assert.equal(response.modelId, target);
  assert.deepEqual(rates(response), [['Lite', 39, 'CNY', 780, 'points'], ['Standard', 99, 'CNY', 1980, 'points'],
    ['Pro', 299, 'CNY', 5980, 'points'], ['Max', 599, 'CNY', 11980, 'points']]);
  assert.ok(response.plans.every(({ access, scope }) => access === 'interactive-tools' && scope === 'personal'));
});

test('Tencent fails closed on unpinned aliases, missing tier scope, and nonmonthly prices', async () => {
  assertEmpty(await collectTencentTokenPlan(fetchOne(extraPlanSources.tencent, tencentFixture({ alias: 'deepseek-v4.1-flash' }))), 'unverified');
  assertEmpty(await collectTencentTokenPlan(fetchOne(extraPlanSources.tencent, tencentFixture({ model: 'DeepSeek-V4-Flash' }))), 'not-listed');
  assertEmpty(await collectTencentTokenPlan(fetchOne(extraPlanSources.tencent, tencentFixture({ scope: '' }))), 'unverified');
  await assert.rejects(collectTencentTokenPlan(fetchOne(extraPlanSources.tencent, tencentFixture({ feeUnit: '\u5143/\u5e74' }))), /invalid monthly amount/);
});

test('Huawei parses positive exact per-tier entitlements and keeps tokens separate from monthly fees', async () => {
  const response = await collectHuaweiTokenPlan(fetchOne(extraPlanSources.huawei, huaweiFixture()));
  assert.equal(response.status, 'verified');
  assert.deepEqual(rates(response), [['Lite', 59, 'CNY', 50e6, 'tokens'], ['Standard', 149, 'CNY', 130e6, 'tokens'],
    ['Pro', 399, 'CNY', 380e6, 'tokens'], ['Max', 799, 'CNY', 880e6, 'tokens']]);
  const partial = await collectHuaweiTokenPlan(fetchOne(extraPlanSources.huawei, huaweiFixture([name, 'DeepSeek-V4.1-Flash', name, name])));
  assert.deepEqual(partial.plans.map(({ name }) => name), ['Lite', 'Pro', 'Max']);
  assertEmpty(await collectHuaweiTokenPlan(fetchOne(extraPlanSources.huawei, huaweiFixture(tiers.map(() => 'DeepSeek-V4.1-Flash')))), 'unverified');
});

test('collector metadata is unique and source URLs use HTTPS', () => {
  assert.equal(new Set(extraPlanCollectors.map(({ id }) => id)).size, 3);
  assert.ok(extraPlanCollectors.every(({ url, evidence_url, collect }) =>
    new URL(url).protocol === 'https:' && new URL(evidence_url).protocol === 'https:' && typeof collect === 'function'));
});
