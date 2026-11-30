import { load } from 'cheerio';

const MODEL_ID = 'deepseek-ai/DeepSeek-V4.1-Flash-1017';
const MODEL_NAME = 'DeepSeek V4.1 Flash 1017';
const TOGETHER_DOC = 'https://docs.together.ai/docs/serverless/models';
const TOGETHER_MODEL_URL = 'https://www.together.ai/models/deepseek-v4-1-flash-1017';
const SAIL_DOC = 'https://docs.sailresearch.com/inference-pricing';
const FIREWORKS_DOC = 'https://docs.fireworks.ai/serverless/pricing';
const FIREWORKS_MODEL_SLUG = 'deepseek-v4p1-flash-1017';
const FIREWORKS_MODEL_ID = `accounts/fireworks/models/${FIREWORKS_MODEL_SLUG}`;
const FIREWORKS_MODEL_URL = `https://fireworks.ai/models/deepseek-ai/${FIREWORKS_MODEL_SLUG}`;
const FIREWORKS_MODEL_DOC = `https://app.fireworks.ai/models/fireworks/${FIREWORKS_MODEL_SLUG}`;
const clean = text => text.replace(/\s+/g, ' ').trim();

function section(document, title) {
  const lines = document.split(/\r?\n/);
  const start = lines.findIndex(line => line.trim() === `## ${title}`);
  if (start < 0) throw new Error(`Missing ${title} pricing section`);
  const end = lines.findIndex((line, i) => i > start && /^##\s/.test(line));
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n');
}

function markdownRows(text, columns) {
  const rows = text.split(/\r?\n/).map(line => line.trim()).filter(line => /^\|.+\|$/.test(line))
    .map(line => line.slice(1, -1).split('|').map(value => value.trim()));
  const header = rows.findIndex(row => columns.every((column, i) => row[i] === column));
  if (header < 0 || !rows[header + 1]?.every(cell => /^:?-+:?$/.test(cell))) {
    throw new Error('Unexpected pricing table headings');
  }
  return rows.slice(header + 2).filter(row => row.length > 0);
}

function tokenRate(text, dollar, nullable = false) {
  if (nullable && /^(?:-|\u2014)$/.test(text ?? '')) return null;
  const match = text?.match(dollar ? /^\\?\$(\d+(?:\.\d+)?)$/ : /^(\d+(?:\.\d+)?)$/);
  const value = Number(match?.[1]);
  if (!Number.isFinite(value) || (!nullable && value === 0)) throw new Error('Invalid published token rate');
  return value;
}

function rates([input, cache, output], dollar) {
  return { input: tokenRate(input, dollar), output: tokenRate(output, dollar), cachedInput: tokenRate(cache, dollar, true) };
}

const tierNames = { fast: 'Fast', flex: 'Flex', priority: 'Priority', 'ultra-fast': 'Ultra-fast' };

function offer(id, modelId, rates, tier, quantization) {
  return { id, name: tierNames[tier] ?? '', modelId, currency: 'USD', mode: 'live', rates,
    ...(tier && { tier }), ...(quantization && { quantization }) };
}

function result(offers, status = 'not-listed') {
  return { status: offers.length ? 'verified' : status, ...(offers.length && { modelId: offers[0].modelId }), offers, plans: [] };
}

function togetherModelPage(html) {
  const $ = load(html);
  if ($('h1').length !== 1) throw new Error('Unexpected Together model page');
  if (clean($('h1').text()) !== MODEL_NAME || !$('[data-copy-target]').toArray().some(node => clean($(node).text()) === MODEL_ID)) {
    return result([], 'unverified');
  }
  const priceCell = title => {
    const found = $('.models-d-content_box-item').filter((_, node) => clean($(node).find('.opacity-70').first().text()) === title);
    if (found.length !== 1) throw new Error('Unexpected Together model price field');
    return found.find('p').toArray().map(node => clean($(node).text()));
  };
  const [input, cache] = priceCell('Input price');
  const [output] = priceCell('Output price');
  const perMillion = value => value?.match(/^(\$\d+(?:\.\d+)?)\s*\/\s*1M tokens$/)?.[1];
  const cached = cache?.match(/^(\$\d+(?:\.\d+)?)\s*\(cached\)\s*\/\s*1M(?: tokens)?$/)?.[1];
  return result([offer('together-standard', MODEL_ID, rates([perMillion(input), cached, perMillion(output)], true))]);
}

async function collectTogether(fetchText) {
  let markdown;
  try {
    markdown = await fetchText(`${TOGETHER_DOC}.md`);
  } catch (error) {
    if (error.status !== 403 && error.status !== 429) throw error;
    return togetherModelPage(await fetchText(TOGETHER_MODEL_URL));
  }
  const rows = markdownRows(section(markdown, 'Chat models'), [
    'Organization', 'Model name', 'API model string', 'Context length', 'Input pricing (per 1M tokens)',
    'Cached input pricing (per 1M tokens)', 'Output pricing (per 1M tokens)', 'Quantization',
  ]);
  const offers = [];
  for (const [id, modelId, name, tier] of [
    ['together-standard', MODEL_ID, MODEL_NAME],
    ['together-fast', `${MODEL_ID}-fast`, `${MODEL_NAME} Fast`, 'fast'],
  ]) {
    const matched = rows.filter(row => row[2]?.replace(/^`([^`]+)`$/, '$1') === modelId);
    if (!matched.length) continue;
    if (matched.length !== 1) throw new Error('Duplicate Together model record');
    const [organization, title, , , input, cache, output, quantization] = matched[0];
    if (organization !== 'DeepSeek' || title !== name) return result([], 'unverified');
    if (!/^(?:-|[a-z0-9-]+)$/i.test(quantization ?? '')) throw new Error('Invalid Together quantization');
    offers.push(offer(id, modelId, rates([input, cache, output], true), tier, quantization === '-' ? undefined : quantization.toLowerCase()));
  }
  return result(offers);
}

async function collectFireworks(fetchText) {
  const text = section(await fetchText(`${FIREWORKS_DOC}.md`), 'Text and vision models');
  if (!text.includes('**input / cached input / output** (USD per 1M tokens)')) throw new Error('Unexpected Fireworks pricing units');
  const rows = markdownRows(text, ['Model', 'Standard', 'Priority']);
  const variants = [
    [MODEL_NAME, 'fireworks-standard', FIREWORKS_MODEL_ID],
    [`${MODEL_NAME} Flex`, 'fireworks-flex', `accounts/fireworks/routers/${FIREWORKS_MODEL_SLUG}-flex`, 'flex'],
    [`${MODEL_NAME} Ultra-fast`, 'fireworks-ultrafast', `accounts/fireworks/routers/${FIREWORKS_MODEL_SLUG}-ultrafast`, 'ultra-fast'],
  ];
  const offers = [];
  for (const [name, id, modelId, tier] of variants) {
    const named = rows.filter(row => row[0]?.startsWith(`[${name}](`));
    if (!named.length) continue;
    if (named.length !== 1 || named[0].length !== 3) throw new Error('Invalid Fireworks model record');
    const [link, standard, priority] = named[0];
    if (link !== `[${name}](${FIREWORKS_MODEL_DOC})`) return result([], 'unverified');
    const parse = text => {
      const parts = text.split('/').map(clean);
      if (parts.length !== 3) throw new Error('Unexpected Fireworks token rate triplet');
      return rates(parts, true);
    };
    offers.push(offer(id, modelId, parse(standard), tier));
    if (!tier && !/^(?:-|\u2014)$/.test(priority)) offers.push(offer('fireworks-priority', modelId, parse(priority), 'priority'));
  }
  return result(offers);
}

async function collectSail(fetchText) {
  const text = section(await fetchText(`${SAIL_DOC}.md`), 'Core models');
  if (!/^\s*USD\s+per 1M tokens\s+<table>/.test(text)) throw new Error('Unexpected Sail Research pricing units');
  const $ = load(text);
  const table = $('table');
  const columns = table.children('thead').find('th').toArray().map(cell => clean($(cell).text()));
  if (table.length !== 1 || columns.length !== 5 || columns[0] !== 'Model' || columns.slice(2).join('|') !== 'Input|Cached|Output') {
    throw new Error('Unexpected Sail Research price table');
  }
  const bodies = table.children('tbody').toArray().filter(body => {
    const model = $(body).children('tr').first().children('td').first();
    return [...model.text().matchAll(/`([^`]+)`/g)].some(match => match[1] === MODEL_ID);
  });
  if (!bodies.length) return result([]);
  if (bodies.length !== 1) throw new Error('Duplicate Sail Research model record');
  const rows = $(bodies[0]).children('tr');
  const first = rows.first().children('td').first();
  if (Number(first.attr('rowspan')) !== rows.length) throw new Error('Unexpected Sail Research tier grouping');
  if (!clean(first.text()).startsWith(`DeepSeek ${MODEL_NAME} \`${MODEL_ID}\``)) return result([], 'unverified');
  const tiers = new Map([['Default (ASAP)', 'asap'], ['Balanced', 'balanced'], ['Flex', 'flex']]);
  const seen = new Set();
  const offers = rows.toArray().flatMap((row, index) => {
    const cells = $(row).children('td').toArray().slice(index ? 0 : 1).map(cell => clean($(cell).text()));
    const [label, input, cache, output] = cells;
    const tier = tiers.get(label);
    if (cells.length !== 4 || !tier || seen.has(tier)) throw new Error('Unexpected Sail Research price tier');
    seen.add(tier);
    // Balanced and Flex may queue the first request for minutes or longer.
    if (tier !== 'asap') return [];
    return [offer('sail-research-asap', MODEL_ID, rates([input, cache, output], false), tier)];
  });
  return result(offers, 'unverified');
}

export const extraApiCollectors = [
  { id: 'together', name: 'Together AI', url: 'https://www.together.ai/models/deepseek-v4-1-flash-1017', evidence_url: `${TOGETHER_DOC}.md`, collect: collectTogether },
  { id: 'fireworks', name: 'Fireworks AI', url: FIREWORKS_MODEL_URL, evidence_url: `${FIREWORKS_DOC}.md`, collect: collectFireworks },
  { id: 'sail-research', name: 'Sail Research', url: SAIL_DOC, evidence_url: `${SAIL_DOC}.md`, collect: collectSail },
];
