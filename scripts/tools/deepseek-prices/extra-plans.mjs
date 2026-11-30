import { load } from 'cheerio';

const MODEL_ID = 'deepseek-v4.1-flash-1017';
const MODEL_NAME = 'DeepSeek-V4.1-Flash-1017';
const TIER_NAMES = ['Lite', 'Standard', 'Pro', 'Max'];

export const extraPlanSources = Object.freeze({
  alibaba: 'https://www.alibabacloud.com/help/en/model-studio/token-plan-personal-overview.md',
  tencent: 'https://qcloudimg.tencent-cloud.cn/markdown/1823/130060/zh.md',
  huawei: 'https://support.huaweicloud.com/price-maas/price-maas-0035.md',
});

const compact = (text) => text.replace(/\s+/g, ' ').trim();
const empty = (status) => ({ status, offers: [], plans: [] });
const verified = (modelId, plans) => ({ status: 'verified', modelId, offers: [], plans });

function requireSource(confirmed, source, detail) {
  if (!confirmed) throw new Error(`${source}: ${detail}`);
}

function section(text, heading, source) {
  const lines = text.replace(/\r/g, '').split('\n');
  const headings = lines.map((line, i) => heading.test(line) ? i : -1).filter((i) => i >= 0);
  requireSource(headings.length === 1, source, `missing or duplicate ${heading.source} section`);
  const start = headings[0];
  const end = lines.findIndex((line, i) => i > start && /^#{1,2} /.test(line));
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n');
}

function htmlTables(text) {
  const $ = load(text);
  return $('table').toArray().map((table) => $(table).find('tr').toArray().map((row) => $(row).children('td, th')));
}

function oneTable(tables, headers, source) {
  const matching = tables.filter(([first]) => first?.length === headers.length
    && headers.every((header, i) => compact(first.eq(i).text()) === header));
  requireSource(matching.length === 1 && matching[0].length > 1, source, 'missing or ambiguous plan table');
  return matching[0].slice(1);
}

function amount(text, pattern, source) {
  const matched = pattern.exec(compact(text));
  const number = matched ? Number(matched[1].replaceAll(',', '')) : NaN;
  requireSource(Number.isFinite(number) && number > 0, source, 'invalid monthly amount');
  return number;
}

const usdMonth = (text, source) => amount(text, /^\\?\$(\d+(?:\.\d+)?)\/month$/, source);
const cnyMonth = (text, source) => amount(text, /^(?:\u00a5(\d+(?:\.\d+)?)\/\u6708)$/, source);
const tierId = (provider, name) => `${provider}-${name.toLowerCase()}`;
const zh = {
  tencent: '\u901a\u7528 Token Plan \u5957\u9910',
  support: '\u56db\u4e2a\u6863\u4f4d\u5957\u9910\u5747\u652f\u6301\u4ee5\u4e0b\u6a21\u578b',
  available: '\u53ef\u7528\u6a21\u578b',
  plan: '\u5957\u9910',
  limits: '\u7528\u91cf\u9650\u5236',
  price: '\u4ef7\u683c',
  context: '\u9002\u7528\u573a\u666f',
  note: '\u8bf4\u660e',
  model: '\u6a21\u578b\u540d\u79f0',
};

export async function collectAlibabaTokenPlan(fetchText, now = Date.now()) {
  const source = extraPlanSources.alibaba;
  const text = await fetchText(source);
  requireSource(text.includes('Token Plan Personal Edition is an AI large model subscription service')
    && /available only in the\s+<strong>Singapore<\/strong>/i.test(text), source, 'unexpected product or region');
  const models = section(text, /^## Supported models\b/, source);
  const deepseekTabs = [...models.matchAll(/<Tab title="DeepSeek">([\s\S]*?)<\/Tab>/g)];
  requireSource(deepseekTabs.length === 1, source, 'missing or ambiguous plan model section');
  const modelRows = oneTable(htmlTables(deepseekTabs[0][1]), ['Model ID', 'Capability'], source);
  const known = modelRows.filter((row) => compact(row.first().text()) === MODEL_ID);
  if (!known.length) {
    return empty(modelRows.some((row) => /^deepseek-v4\.1-flash(?:$|-)/.test(compact(row.first().text()))) ? 'unverified' : 'not-listed');
  }
  requireSource(known.length === 1, source, 'duplicate exact model entries');

  const pricing = section(text, /^## Plans and pricing\b/, source);
  const names = ['Lite', 'Essential', 'Standard', 'Pro'];
  const prices = oneTable(htmlTables(pricing), ['', ...names.map((name) => `${name} plan`)], source);
  const row = prices.filter((cells) => compact(cells.first().text()) === 'Pricing');
  const quotas = prices.filter((cells) => compact(cells.first().text()) === 'Monthly quota');
  requireSource(row.length === 1 && row[0].length === names.length + 1
    && quotas.length === 1 && quotas[0].length === names.length + 1, source, 'invalid pricing or quota row');
  const intro = /limited-time new-user price is available until (\d\d:\d\d:\d\d) on ([A-Z][a-z]+ \d{1,2}, \d{4}) \(UTC\+8\)/.exec(pricing);
  const endMs = intro ? Date.parse(`${intro[2]} ${intro[1]} GMT+0800`) : NaN;

  return verified(MODEL_ID, names.map((name, i) => {
    const cell = row[0].eq(i + 1);
    const fees = cell.find('strong');
    requireSource(fees.length === 1 || (fees.length === 2
      && cell.find('a[href="#tpp01-h-new-user-promo"]').text() === 'Limited-time new-user price'), source, `unrecognized fees for ${name}`);
    const monthly = usdMonth(fees.first().text(), source);
    const introMonthly = fees.length === 2 ? usdMonth(fees.last().text(), source) : null;
    requireSource(introMonthly === null || introMonthly < monthly, source, `invalid new-user fee for ${name}`);
    const monthlyQuota = { amount: amount(quotas[0].eq(i + 1).text(), /^([\d,]+) Credits$/, source), unit: 'credits' };
    const access = text.includes('This plan is intended for interactive use only') ? 'interactive-tools' : undefined;
    return { id: tierId('alibaba-token-plan', name), name, currency: 'USD', monthly, scope: 'personal', region: 'Singapore', monthlyQuota,
      ...(access ? { access } : {}),
      ...(introMonthly !== null && now <= endMs ? { introMonthly, introEndsAt: new Date(endMs).toISOString().replace('.000Z', 'Z') } : {}) };
  }));
}

export async function collectTencentTokenPlan(fetchText) {
  const source = extraPlanSources.tencent;
  const text = await fetchText(source);
  const general = section(text, new RegExp(`^## ${zh.tencent}\\s*$`), source);
  const marker = `### ${zh.available}`;
  const index = general.indexOf(marker);
  requireSource(index >= 0 && general.indexOf(marker, index + 1) < 0, source, 'missing or duplicate General Token Plan model section');
  const modelSection = general.slice(index);
  if (!modelSection.includes(zh.support)) return empty('unverified');
  const models = oneTable(htmlTables(modelSection), ['Model Name', 'Model ID', zh.note], source);
  const exact = models.filter((row) => compact(row.first().text()) === MODEL_NAME);
  if (exact.length === 0) return empty(models.some((row) => /^DeepSeek-V4\.1-Flash/.test(compact(row.first().text()))) ? 'unverified' : 'not-listed');
  requireSource(exact.length === 1 && exact[0].length === 3, source, 'ambiguous exact model row');
  if (compact(exact[0].eq(1).text()) !== `- ${MODEL_ID}`) return empty('unverified');

  const plans = oneTable(htmlTables(general.slice(0, index)), [zh.plan, zh.limits, zh.price, zh.context], source);
  return verified(MODEL_ID, TIER_NAMES.map((name) => {
    const matching = plans.filter((row) => compact(row.first().text()).endsWith(`\uff08${name}\uff09`));
    requireSource(matching.length === 1 && matching[0].length === 4, source, `missing price for ${name}`);
    const monthly = amount(matching[0].eq(2).text(), /^(\d+(?:\.\d+)?)\s*\u5143\/\u6708$/, source);
    const monthlyQuota = {
      amount: amount(matching[0].eq(1).text(), /^\u6bcf\u8ba2\u9605\u6708\s*([\d,]+)\s+\u79ef\u5206$/, source), unit: 'points',
    };
    const access = text.includes('\u7981\u6b62\u4ee5 API \u8c03\u7528\u7684\u5f62\u5f0f\u7528\u4e8e\u81ea\u52a8\u5316\u811a\u672c') ? 'interactive-tools' : undefined;
    return { id: tierId('tencent-general-token-plan', name), name, currency: 'CNY', monthly, scope: 'personal', monthlyQuota,
      ...(access ? { access } : {}) };
  }));
}

export async function collectHuaweiTokenPlan(fetchText) {
  const source = extraPlanSources.huawei;
  const text = await fetchText(source);
  requireSource(/^# MaaS Token Plan\u8ba1\u8d39\s*$/m.test(text), source, 'unexpected Huawei pricing product');
  const rows = text.replace(/\r/g, '').split('\n').filter((line) => /^\|.*\|\s*$/.test(line))
    .map((line) => line.trim().slice(1, -1).split('|').map(compact));
  const header = [zh.model, zh.plan, zh.context, zh.limits, zh.price];
  const first = rows.findIndex((row) => row.length === header.length && row.every((value, i) => value === header[i]));
  requireSource(first >= 0, source, 'missing Huawei personal plan price table');
  const plans = rows.slice(first + 2, first + 2 + TIER_NAMES.length);
  requireSource(plans.length === TIER_NAMES.length && plans.every((row) => row.length === header.length)
    && TIER_NAMES.every((name) => plans.filter((row) => row[1] === name).length === 1), source, 'invalid Huawei plan tiers');
  const matching = plans.filter((row) => row[0].split(/\s+/).includes(MODEL_NAME));
  if (!matching.length) return empty(plans.some((row) => row[0].includes('DeepSeek-V4.1-Flash')) ? 'unverified' : 'not-listed');
  return verified(MODEL_NAME, matching.map((row) => {
    const quotaText = /^\u6bcf\u8ba2\u9605\u6708\uff1a(\d+(?:\.\d+)?)([\u4e07\u4ebf]) Tokens\u3002$/.exec(row[3]);
    requireSource(quotaText, source, `invalid token quota for ${row[1]}`);
    const digits = quotaText[1].replace('.', '');
    const fractionLength = quotaText[1].split('.')[1]?.length ?? 0;
    const count = Number(digits) * 10 ** ((quotaText[2] === '\u4e07' ? 4 : 8) - fractionLength);
    requireSource(Number.isSafeInteger(count) && count > 0, source, `invalid token quota for ${row[1]}`);
    return { id: tierId('huawei-maas-token-plan', row[1]), name: row[1], currency: 'CNY', monthly: cnyMonth(row[4], source),
      scope: 'personal', monthlyQuota: { amount: count, unit: 'tokens' } };
  }));
}

export const extraPlanCollectors = Object.freeze([
  { id: 'alibaba-token-plan', name: 'Alibaba Cloud Token Plan',
    url: 'https://www.alibabacloud.com/help/en/model-studio/token-plan-personal-overview',
    evidence_url: extraPlanSources.alibaba, collect: collectAlibabaTokenPlan },
  { id: 'tencent-general-token-plan', name: 'Tencent Cloud General Token Plan',
    url: 'https://cloud.tencent.com/document/product/1823/130060#95731ac3-c172-4f17-9637-bcc148cb8a21',
    evidence_url: extraPlanSources.tencent, collect: collectTencentTokenPlan },
  { id: 'huawei-maas-token-plan', name: 'Huawei Cloud MaaS Token Plan',
    url: 'https://support.huaweicloud.com/Token-plan-maas/tokenplan-maas-0001.html',
    evidence_url: extraPlanSources.huawei, collect: collectHuaweiTokenPlan },
]);
