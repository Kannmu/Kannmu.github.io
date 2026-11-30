import { load } from 'cheerio';

const landing = 'https://www.volcengine.com/activity/agentplan';
const overview = 'https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh';
const promo = 'https://docs.volcengine.com/docs/ark/agent-plan-personal-universal-promotion?lang=zh';
const alias = 'deepseek-v4.1-flash';
const tiers = ['Small', 'Medium', 'Large', 'Max'];
const clean = text => text.replace(/[\s\u200b]+/g, ' ').trim();
const empty = status => ({ status, offers: [], plans: [] });
const one = (rows, test) => {
  const matches = rows.filter(test);
  if (matches.length !== 1) throw new Error('Missing or ambiguous Ark plan row');
  return matches[0];
};

function tables(html) {
  const $ = load(html);
  return $('table').toArray().map(table => $(table).find('tr').toArray().map(row =>
    $(row).children('td,th').toArray().map(cell => clean($(cell).text()))));
}

function matchesTiers(row, offset) {
  return tiers.every((tier, i) => row[offset + i] === tier);
}

function amount(text, match) {
  const value = text?.match(match)?.[1]?.replaceAll(',', '');
  if (!value || !Number.isFinite(Number(value)) || Number(value) <= 0) throw new Error('Invalid Ark CNY price or quota');
  return Number(value);
}

export function arkPlans(marketing, details) {
  const $ = load(marketing);
  $('script,style,template').remove();
  const body = clean($('body').text());
  if (!body.includes('方舟 Agent Plan')) throw new Error('Missing Ark Agent Plan identity');
  if (!/最新支持[^。]{0,150}\bDeepSeek-V4\.1-Flash-1017\b/i.test(body)) return empty('unverified');
  const detailTables = tables(details);
  const modelTables = detailTables.filter(table => table.some(row => row[2] === '模型名称' && matchesTiers(row, 5)));
  if (!modelTables.length) throw new Error('Missing Ark model access table');
  const matched = modelTables.flatMap(table => table.filter(row => row[2] === alias));
  if (!matched.length) return empty('not-listed');
  const model = one(matched, () => true);
  const priceTable = one(detailTables, table => table.some(row => row[0] === '套餐' && matchesTiers(row, 1)) && table.some(row => row[0] === '价格'));
  const prices = one(priceTable, row => row[0] === '价格');
  const quotas = one(priceTable, row => row[0] === '月额度（AFP）');
  const plans = tiers.flatMap((name, i) => model[i + 5] === '●' ? [{
    id: `volcengine-agent-plan-${name.toLowerCase()}`, name, currency: 'CNY', monthly: amount(prices[i + 1], /^(\d+(?:\.\d+)?)\s*元\s*\/\s*月$/),
    monthlyQuota: { amount: amount(quotas[i + 1], /^([\d,]+)$/), unit: 'afp' },
  }] : []);
  return plans.length ? { status: 'verified', modelId: alias, offers: [], plans } : empty('not-listed');
}

const chinaDay = (year, month, day) => `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;

export function arkIntro(markdownHtml, plans, now = Date.now()) {
  const promos = tables(markdownHtml).flatMap(table => table.filter(row => tiers.includes(row[0]) && row[1]?.endsWith('元') && row[2]?.endsWith('元')));
  const small = promos.find(row => row[0] === 'Small');
  // The terms cell spans the Small and Medium rows.
  const dates = small?.[3]?.match(/(\d{4})年(\d{1,2})月(\d{1,2})日至(\d{4})年(\d{1,2})月(\d{1,2})日，首两个月套餐可享/);
  if (!dates) return plans;
  const start = chinaDay(...dates.slice(1, 4));
  const end = chinaDay(...dates.slice(4, 7));
  if (!(now >= Date.parse(`${start}T00:00:00+08:00`) && now <= Date.parse(`${end}T23:59:59+08:00`))) return plans;
  return plans.map(plan => {
    const matches = promos.filter(row => row[0] === plan.name);
    if (matches.length !== 1 || Number(matches[0][1].slice(0, -1)) !== plan.monthly) return plan;
    const intro = Number(matches[0][2].slice(0, -1));
    if (!Number.isFinite(intro) || intro <= 0 || intro >= plan.monthly) return plan;
    return { ...plan, introMonthly: intro, introMonths: 2, introEndsOn: end };
  });
}

export const arkCollector = { id: 'volcengine-agent-plan', name: 'Volcengine Ark Agent Plan', url: landing, evidence_url: overview,
  collect: async fetchText => {
    const [marketing, details] = await Promise.all([fetchText(landing), fetchText(overview)]);
    const result = arkPlans(marketing, details);
    if (result.status !== 'verified') return result;
    // A temporary campaign doc failure must not hide verified recurring prices.
    const terms = await fetchText(promo).catch(() => '');
    return { ...result, plans: arkIntro(terms, result.plans) };
  },
};
