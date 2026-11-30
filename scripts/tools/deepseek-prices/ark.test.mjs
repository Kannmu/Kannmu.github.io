import assert from 'node:assert/strict';
import test from 'node:test';
import { arkIntro, arkPlans } from './ark.mjs';

const marketing = '<h1>方舟 Agent Plan</h1><p>最新支持 GLM-5.4、DeepSeek-V4.1-Flash-1017、Kimi-K3.1-pro</p>';
const details = `<table>
<tr><td>分类</td><td>领域</td><td>模型名称</td><td>长度限制</td><td>输入模态</td><td>Small</td><td>Medium</td><td>Large</td><td>Max</td></tr>
<tr><td></td><td>文本生成（进阶）</td><td>deepseek-v4.1-flash</td><td>1024K</td><td>文本</td><td>●</td><td>●</td><td>●</td><td>●</td></tr>
</table>
<table><tr><td>套餐</td><td>Small</td><td>Medium</td><td>Large</td><td>Max</td></tr>
<tr><td>价格</td><td>40 元/月</td><td>200 元/月</td><td>500 元/月</td><td>1000 元/月</td></tr>
<tr><td>月额度（AFP）</td><td>20,000</td><td>100,000</td><td>250,000</td><td>500,000</td></tr></table>`;
const offer = `<table>
<tr><td>Small</td><td>40元</td><td>9.9元</td><td rowspan="2">2026年6月8日至2027年3月31日，首两个月套餐可享。</td></tr>
<tr><td>Medium</td><td>200元</td><td>49.9元</td></tr></table>`;

test('Ark requires 1017 evidence and a supported tier, and reads the monthly price and AFP separately', () => {
  const { status, modelId, plans } = arkPlans(marketing, details);
  assert.equal(status, 'verified');
  assert.equal(modelId, 'deepseek-v4.1-flash');
  assert.deepEqual(plans.map(plan => plan.monthly), [40, 200, 500, 1000]);
  assert.deepEqual(plans[0].monthlyQuota, { amount: 20000, unit: 'afp' });
  assert.equal(arkPlans(marketing.replace('-1017', ''), details).status, 'unverified');
  assert.equal(arkPlans(marketing, details.replace('deepseek-v4.1-flash', 'deepseek-v4.1-flash-economy')).status, 'not-listed');
  assert.equal(arkPlans(marketing, details.replace('<td>●</td>', '<td>—</td>')).plans[0].name, 'Medium');
});

test('Ark promo prices apply to the documented months only during the campaign', () => {
  const { plans } = arkPlans(marketing, details);
  const active = arkIntro(offer, plans, Date.parse('2026-11-30T08:00:00Z'));
  assert.deepEqual(active.map(row => row.introMonthly), [9.9, 49.9, undefined, undefined]);
  assert.equal(active[0].introMonths, 2);
  assert.equal(active[0].introEndsOn, '2027-03-31');
  assert.deepEqual(arkIntro(offer, plans, Date.parse('2027-03-31T16:00:00Z')), plans);
});
