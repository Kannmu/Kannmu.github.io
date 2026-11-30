import { load } from 'cheerio';

export const planSources = Object.freeze({
  openCodeModels: 'https://opencode.ai/inference/go/v1/models',
  openCodePricing: 'https://opencode.ai/console/go',
  openCodeDocs: 'https://opencode.ai/docs/console/go.md',
  openDesignCredits: 'https://open-design.ai/model-credits/',
  openDesignPricing: 'https://open-design.ai/pricing/',
  openDesignModel: 'https://go.open-design.ai/models/deepseek-v4-1-flash/',
});

const modelId = 'deepseek-v4.1-flash';
const checkpoint = 'deepseek/deepseek-v4.1-flash-1017';
const modelName = 'DeepSeek V4.1 Flash';
const openCodeTiers = [['go', 'Go'], ['go-plus', 'Go Plus'], ['go-teams', 'Go Teams']];
const openDesignTiers = [['go', 'Go'], ['plus', 'Go Plus'], ['pro', 'Go Pro'], ['max', 'Go Max']];
const tidy = (text) => text.replace(/\s+/g, ' ').trim();
const result = (status, plans = []) => ({ status, ...(status === 'verified' ? { modelId } : {}), offers: [], plans });
const validAmount = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0;

function requireSource(condition, source, detail) {
  if (!condition) throw new Error(`${source}: ${detail}`);
}

function parseJson(text, source) {
  try { return JSON.parse(text); } catch { throw new Error(`${source}: invalid JSON`); }
}

function jsonLd($, source) {
  return $('script[type="application/ld+json"]').toArray().flatMap((script) => parseJson($(script).text(), source));
}

function parseUsd(text, source) {
  const match = /^\$((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)$/.exec(tidy(text));
  const amount = match && Number(match[1].replaceAll(',', ''));
  requireSource(validAmount(amount), source, 'missing or invalid USD amount');
  return amount;
}

function regularOffers($, productName, plans, source) {
  const products = jsonLd($, source).filter((item) => item?.['@type'] === 'Product' && item.name === productName);
  requireSource(products.length === 1 && Array.isArray(products[0].offers), source, 'missing subscription offers');
  return plans.map(([tier, plan]) => {
    const name = plan === 'Go' ? productName : `${productName} ${plan.slice(3)}`;
    const offers = products[0].offers.filter((offer) => offer?.['@type'] === 'Offer' && offer.name === name);
    const offer = offers[0];
    requireSource(offers.length === 1 && offer.priceCurrency === 'USD' && /^\d+(?:\.\d+)?$/.test(offer.price)
      && validAmount(Number(offer.price)), source, `missing or invalid subscription fee for ${tier}`);
    return offer;
  });
}

export async function collectOpenCode(fetchText) {
  const { openCodeModels, openCodePricing, openCodeDocs } = planSources;
  const catalog = parseJson(await fetchText(openCodeModels), openCodeModels);
  requireSource(catalog?.object === 'list' && Array.isArray(catalog.data)
    && catalog.data.every((entry) => entry?.object === 'model' && typeof entry.id === 'string' && entry.id.length > 0)
    && new Set(catalog.data.map(({ id }) => id)).size === catalog.data.length, openCodeModels, 'invalid Go catalog');
  const model = catalog.data.find(({ id }) => id === modelId);
  const exactRows = catalog.data.filter(({ canonical_id }) => canonical_id === checkpoint);
  if (!model) return result(exactRows.length ? 'unverified' : 'not-listed');
  if (model.canonical_id !== checkpoint || exactRows.length !== 1) return result('unverified');
  const usage = model.go?.monthly_usage;
  requireSource(usage && openCodeTiers.every(([tier]) => validAmount(usage[tier])), openCodeModels, 'invalid Go monthly allowances');

  const [pricing, docs] = await Promise.all([fetchText(openCodePricing), fetchText(openCodeDocs)]);
  const offers = regularOffers(load(pricing), 'OpenCode Go', openCodeTiers, openCodePricing);
  const teams = /^\|\s*\*\*Go Teams\*\*\s*\|\s*\*\*\$(\d+(?:\.\d+)?)\/member\/month\*\*,\s*(\d+)-member minimum\s*\|/gm;
  const minimum = [...docs.matchAll(teams)];
  requireSource(minimum.length === 1 && Number(minimum[0][1]) === Number(offers[2].price)
    && Number(minimum[0][2]) >= 1 && Number.isSafeInteger(Number(minimum[0][2])), openCodeDocs, 'missing or conflicting Teams minimum');

  return result('verified', openCodeTiers.map(([tier, name], index) => {
    const { price, priceSpecification: spec } = offers[index];
    const perSeat = tier === 'go-teams';
    requireSource(spec?.['@type'] === 'UnitPriceSpecification' && spec.priceCurrency === 'USD'
      && Number(spec.price) === Number(price) && spec.referenceQuantity?.value === 1
      && spec.referenceQuantity.unitCode === 'MON' && spec.unitText === (perSeat ? 'per member per month' : 'per month'),
    openCodePricing, `invalid billing interval for ${name}`);
    return {
      id: `opencode-${tier}`, name, monthly: Number(price), monthlyUsage: usage[tier],
      ...(perSeat ? { perSeat: true, minSeats: Number(minimum[0][2]) } : {}),
    };
  }));
}

function creditWindows($, source) {
  const table = $('#allowances table.allowance-table');
  const headers = table.find('thead tr').last().children('th').map((_, cell) => tidy($(cell).text())).get();
  requireSource(table.length === 1 && headers.join('|') === 'Monthly maximum|Maximum credits per 7-day window|Maximum credits per 5-hour window',
    source, 'invalid Coding Plan limit headers');
  return openDesignTiers.map(([, name]) => {
    const rows = table.find('tbody tr').filter((_, row) => tidy($(row).children('th[scope="row"]').text()) === name);
    const cells = rows.children('td');
    requireSource(rows.length === 1 && cells.length === 7 && cells.eq(3).attr('aria-hidden') === 'true',
      source, `invalid allowance row for ${name}`);
    const fiveHourText = tidy(cells.eq(6).text());
    return {
      monthly: parseUsd(cells.eq(0).text(), source),
      weeklyCredits: parseUsd(cells.eq(5).text(), source),
      ...(fiveHourText === 'No limit window' ? {} : { fiveHourCredits: parseUsd(fiveHourText, source) }),
    };
  });
}

export async function collectOpenDesign(fetchText) {
  const { openDesignCredits, openDesignPricing, openDesignModel } = planSources;
  const $credits = load(await fetchText(openDesignCredits));
  const multipliers = $credits('#allowances [data-model-multipliers]');
  const modelRows = multipliers.find('tbody th[scope="row"]');
  requireSource(multipliers.length === 1 && modelRows.length > 0, openDesignCredits, 'invalid Coding Plan model table');
  const matchingRows = modelRows.filter((_, cell) => tidy($credits(cell).text()) === modelName);
  if (matchingRows.length === 0) return result('not-listed');
  requireSource(matchingRows.length === 1, openDesignCredits, 'duplicate base model rows');
  const revisionNotes = $credits('#allowances p.rule-note').map((_, note) => tidy($credits(note).text())).get()
    .filter((text) => /^DeepSeek V4\.1 Flash has been upgraded\b/.test(text));
  if (revisionNotes.length !== 1 || revisionNotes[0] !== `${modelName} has been upgraded to the October 17, 2026 update (1017).`) {
    return result('unverified');
  }

  const [pricing, detail] = await Promise.all([fetchText(openDesignPricing), fetchText(openDesignModel)]);
  const $model = load(detail);
  const descriptions = jsonLd($model, openDesignModel).filter((entry) => entry?.['@type'] === 'SoftwareApplication'
    && entry.provider?.name === 'OpenDesign Go' && entry.brand?.name === 'DeepSeek');
  requireSource(descriptions.length === 1 && typeof descriptions[0].alternateName === 'string',
    openDesignModel, 'missing OpenDesign model metadata');
  if (descriptions[0].name !== modelName || descriptions[0].alternateName !== modelId) return result('unverified');

  const $pricing = load(pricing);
  const offers = regularOffers($pricing, 'OpenDesign Go', openDesignTiers, openDesignPricing);
  const analytics = $pricing('script[type="application/json"][data-pricing-analytics-tiers]');
  requireSource(analytics.length === 1, openDesignPricing, 'missing tier pricing metadata');
  const tierPrices = parseJson(analytics.text(), openDesignPricing);
  requireSource(Array.isArray(tierPrices), openDesignPricing, 'invalid tier pricing metadata');
  const windows = creditWindows($credits, openDesignCredits);
  const usageRows = $pricing('[role="row"][data-usage-model="deepseek-v4-1-flash:regular"]');
  requireSource(usageRows.length > 0, openDesignPricing, 'missing regular exact-model allowance');

  // The model detail's token rates are not explicitly tied to the Free pay-as-you-go balance.
  return result('verified', openDesignTiers.map(([tier, name], index) => {
    const prices = tierPrices.filter((item) => item?.tier === tier);
    const { monthly: monthlyPrice, yearly: annualPrice } = prices[0] ?? {};
    const monthly = Number(offers[index].price);
    requireSource(prices.length === 1 && monthlyPrice?.priceUsd === monthly && windows[index].monthly === monthly,
      openDesignPricing, `conflicting regular fee for ${name}`);
    const intro = monthlyPrice.introPriceUsd;
    const yearly = annualPrice?.priceUsd;
    requireSource((intro == null || (validAmount(intro) && intro <= monthly)) && (yearly == null || validAmount(yearly)),
      openDesignPricing, `invalid intro or annual fee for ${name}`);
    const amounts = usageRows.map((_, row) => {
      const model = $pricing(row).children('[role="cell"]').first();
      const amount = $pricing(row).children('[role="cell"]').last().children(`[data-usage-value="${tier}"]`);
      requireSource(tidy(model.text()) === modelName && amount.length === 1, openDesignPricing, `invalid model usage for ${name}`);
      return parseUsd(amount.text(), openDesignPricing);
    }).get();
    requireSource(amounts.every((amount) => amount === amounts[0]), openDesignPricing, `conflicting model allowances for ${name}`);
    return {
      id: `open-design-go${tier === 'go' ? '' : `-${tier}`}`, name, ...windows[index], monthlyUsage: amounts[0],
      ...(intro == null ? {} : { introMonthly: intro }), ...(yearly == null ? {} : { yearly }),
    };
  }));
}
