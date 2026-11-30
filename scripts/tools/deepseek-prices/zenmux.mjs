import { load } from 'cheerio';

const MODEL_ID = 'deepseek/deepseek-v4.1-flash';
const MODEL_NAME = 'DeepSeek: DeepSeek V4.1 Flash 1017';
const RELEASE_DATE = '2026-10-17';
const CATALOG_URL = 'https://zenmux.ai/api/v1/models';
const MODEL_URL = `https://zenmux.ai/${MODEL_ID}`;
const empty = (status, modelId) => ({ status, ...(modelId && { modelId }), offers: [], plans: [] });
const clean = text => text.normalize('NFKC').replace(/\s+/g, ' ').trim();
// Use the CSS-module names, never their generated build hashes.
const part = name => `[class*="ModelDetailPage_${name}__"]`;

function one(elements, label) {
  if (elements.length !== 1) throw new Error(`Unexpected ZenMux ${label}`);
  return elements;
}

function price(cell, { dollar = false, nullable = false } = {}) {
  const value = clean(one(cell.children('strong'), 'active price').text());
  if (clean(one(cell.children('em,small'), 'price unit').text()) !== '/ M tokens') {
    throw new Error('Unexpected ZenMux price unit');
  }
  if (nullable && /^[-\u2013\u2014]$/.test(value)) return [null, null];
  const match = value.match(/^(\$)?\s*(\d+(?:\.\d+)?)(?:\s*[-\u2013\u2014]\s*\$?\s*(\d+(?:\.\d+)?))?$/);
  if (!match || (dollar && !match[1])) throw new Error('Invalid ZenMux token rate');
  const low = Number(match[2]);
  const high = Number(match[3] ?? match[2]);
  if (!Number.isFinite(high) || low > high) throw new Error('Invalid ZenMux token rate range');
  return [low, high];
}

function offersFromPage(html) {
  const $ = load(html);
  const heading = one($(part('heroHeading')), 'model heading');
  const title = one(heading.children('h1'), 'model title').clone();
  title.find(part('heroTags')).remove();
  const slug = clean(one(heading.find(part('slugAlias')).children('span').first(), 'model slug').text());
  const published = $(part('factItem')).filter((_, item) =>
    $(item).children(part('factLabel')).first().text().trim() === 'Publish time');
  const release = clean(one(one(published, 'publication date').children(part('factValue')), 'publication value').text());
  if (clean(title.text()) !== MODEL_NAME || slug !== MODEL_ID || release !== RELEASE_DATE) return [];

  const table = one($(part('providerTable')), 'provider table');
  const columns = one(table.children(part('providerHead')), 'provider column labels').children().toArray()
    .map(cell => clean($(cell).text()));
  if (columns.slice(0, 5).join('|') !== 'Provider|Cache Hit Rate|Input|Output|Cache read') {
    throw new Error('Unexpected ZenMux provider columns');
  }
  const rows = table.children(part('providerRow')).toArray();
  if (!rows.length) throw new Error('Missing ZenMux provider rows');
  const routes = new Set();
  return rows.map(row => {
    const node = $(row);
    const link = one(node.find(`a${part('providerTitle')}`), 'provider link');
    const route = link.attr('href')?.match(/^\/provider\/([a-z0-9]+(?:-[a-z0-9]+)*)$/)?.[1];
    const slugLine = one(node.find(part('providerSlugLine')), 'provider slug');
    const name = clean(link.text());
    if (!route || !name || clean(slugLine.children('span').first().text()) !== route || routes.has(route)) {
      throw new Error('Invalid or duplicate ZenMux provider route');
    }
    routes.add(route);
    const io = node.children(part('priceCell'));
    if (io.length !== 2) throw new Error('Unexpected ZenMux input/output pricing cells');
    const cache = one(node.children(part('cachePriceCell')), 'cache pricing cell');
    const read = cache.children(part('cachePriceRow')).filter((_, row) => clean($(row).children('em').text()) === 'Read:');
    // Prices inside <del> are pre-discount; the current discounted rates are already rendered in <strong>.
    const [input, highInput] = price(io.eq(0), { dollar: true });
    const [output, highOutput] = price(io.eq(1), { dollar: true });
    const [cachedInput, highCache] = price(one(one(read, 'read price row').children(part('cachePriceValue')), 'read price cell'), { nullable: true });
    const rates = { input, output, cachedInput };
    const range = input !== highInput || output !== highOutput || cachedInput !== highCache;
    return {
      id: `zenmux-${route}`, name, route, modelId: MODEL_ID, currency: 'USD', mode: 'live', rates,
      ...(range && { schedule: 'range', peakRates: { input: highInput, output: highOutput, cachedInput: highCache } }),
    };
  });
}

export async function collectZenMux(fetchText) {
  const { data } = JSON.parse(await fetchText(CATALOG_URL)) ?? {};
  if (!Array.isArray(data) || !data.length || data.some(item => typeof item?.id !== 'string' || !item.id)) {
    throw new Error('Unexpected ZenMux catalog');
  }
  const models = data.filter(item => item.id === MODEL_ID);
  if (!models.length) return empty('not-listed');
  if (models.length !== 1 || typeof models[0].display_name !== 'string' || typeof models[0].publish_time !== 'string') {
    throw new Error('Unexpected ZenMux target record');
  }
  // The request ID can roll forward. Recheck the dated checkpoint in both publisher sources every time.
  if (models[0].display_name !== MODEL_NAME || models[0].publish_time !== RELEASE_DATE) return empty('unverified', MODEL_ID);
  const offers = offersFromPage(await fetchText(MODEL_URL));
  return offers.length ? { status: 'verified', modelId: MODEL_ID, offers, plans: [] } : empty('unverified', MODEL_ID);
}
