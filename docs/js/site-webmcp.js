import { buildArticleSearch, findArticles, searchTerms, searchText } from './article-search.mjs';

const MAX_QUERY_LENGTH = 120;
const MAX_RESULTS = 5;
const MAX_RESPONSE_LENGTH = 1500;
const inputSchema = {
  type: 'object',
  properties: {
    query: { type: 'string', minLength: 1, maxLength: MAX_QUERY_LENGTH, description: 'Name, title, or keywords in English or Simplified Chinese.' },
    language: { type: 'string', enum: ['en', 'zh-CN'], description: 'Preferred result language. Defaults to the current page language.' },
    limit: { type: 'integer', minimum: 1, maximum: MAX_RESULTS, description: 'Maximum number of results. Defaults to 3.' },
  },
  required: ['query'],
  additionalProperties: false,
};

function readInput(input, page) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some((key) => !Object.hasOwn(inputSchema.properties, key))) {
    throw new TypeError('Provide a query and optionally a language and limit.');
  }
  const { query, language, limit = 3 } = input;
  if (typeof query !== 'string' || !query.trim() || query.length > MAX_QUERY_LENGTH) {
    throw new TypeError(`Query must contain 1-${MAX_QUERY_LENGTH} characters.`);
  }
  if (language !== undefined && language !== 'en' && language !== 'zh-CN') {
    throw new TypeError('Language must be en or zh-CN.');
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_RESULTS) {
    throw new TypeError(`Limit must be an integer from 1 to ${MAX_RESULTS}.`);
  }
  // Older tool pages can switch language via the URL before updating <html lang>.
  const requested = new URL(page.location.href).searchParams.get('lang')?.toLowerCase();
  const pageLang = ['en', 'zh', 'zh-cn'].includes(requested) ? requested : page.document.documentElement.lang.toLowerCase();
  const currentLanguage = pageLang === 'zh' || pageLang === 'zh-cn' ? 'zh-CN' : 'en';
  return { query: query.trim(), language: language ?? currentLanguage, limit };
}

function safeLink(value, base, origins) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value, base);
    return /^https?:$/.test(url.protocol) && origins.has(url.origin) && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

async function readPublicIndex(page, url, signal, label) {
  try {
    const response = await page.fetch(url, { credentials: 'omit', mode: 'same-origin', redirect: 'error', signal });
    if (!response.ok) throw new Error('HTTP error');
    return await response.json();
  } catch {
    signal.throwIfAborted();
    throw new Error(`The public ${label} is temporarily unavailable. Try again.`);
  }
}

function toolMatches(data, query, language, link) {
  if (!Array.isArray(data?.tools)) throw new Error('The public tool catalog is unavailable. Try again.');
  const terms = searchTerms(query);
  const phrase = searchText(query);
  const groups = new Map();
  for (const group of data.groups ?? []) {
    groups.set(group.id, Object.values(group.name ?? {}).join(' '));
    for (const subgroup of group.subgroups ?? []) {
      groups.set(subgroup.id, Object.values(subgroup.name ?? {}).join(' '));
    }
  }
  const results = [];
  for (const entry of data.tools) {
    if (!entry || typeof entry.name !== 'string' || typeof entry.id !== 'string') continue;
    const name = searchText(entry.name);
    const id = searchText(entry.id);
    const summary = entry.summary ?? {};
    const text = searchText([id, name, entry.group, entry.subgroup, groups.get(entry.group),
      groups.get(entry.subgroup), summary.en, summary['zh-CN']].join(' '));
    if (!terms.every((term) => text.includes(term))) continue;
    const localized = link(entry.localized_urls?.[language]);
    const url = localized ?? link(entry.url);
    if (!url) continue;
    const resources = {};
    for (const kind of ['context', 'data', 'csv']) {
      const resource = link(entry.resources?.[kind]);
      if (resource) resources[kind] = resource.href;
    }
    results.push({
      result: { id: entry.id, title: entry.name, url: url.href, language: localized ? language : 'en',
        ...(Object.keys(resources).length ? { resources } : {}) },
      score: name === phrase || id === phrase ? 2 : name.includes(phrase) || id.includes(phrase) ? 1 : 0,
    });
  }
  return results.sort((a, b) => b.score - a.score).map(({ result }) => result);
}

function articleMatches(data, query, language, link) {
  if (!Array.isArray(data)) throw new Error('The public article index is unavailable. Try again.');
  const entries = data.filter((entry) => typeof entry?.title === 'string' &&
    (!entry.type || entry.type === 'article') && link(entry.url));
  return findArticles(buildArticleSearch(entries), query, language).map((entry) => {
    const url = link(entry.url);
    if (entry.has_translation && entry.lang === 'en') url.searchParams.set('lang', 'en');
    return { title: entry.title, url: url.href, language: entry.lang === 'zh-CN' ? 'zh-CN' : 'en',
      ...(entry.summary === true ? { summary: true } : {}) };
  });
}

export function installWebMCP(context, { root, canonical, catalog }, page = window) {
  const base = new URL(root, page.location.href);
  const origins = new Set([base.origin, new URL(canonical, base).origin]);
  const link = (value) => safeLink(value, base, origins);
  const tools = [
    {
      name: 'kannmu_find_tools', directory: 'tools/', index: new URL(catalog, base), label: 'tool catalog',
      description: 'Find public Kannmu browser tools by name, category, or keywords. Returns tool page links and available public data links.',
      matches: toolMatches,
    },
    {
      name: 'kannmu_search_articles', directory: 'archive/', index: new URL('search.json', base), label: 'article index',
      description: 'Find public Kannmu articles and notes by title, topic, or keywords. Returns links with the preferred edition when available.',
      matches: articleMatches,
    },
  ];
  let active;

  function register() {
    if (active) return;
    const controller = new AbortController();
    const registered = new Set();
    active = { controller, registered };
    return Promise.allSettled(tools.map(async ({ name, description, directory, index, label, matches }) => {
      const registration = context.registerTool({
        name, description, inputSchema,
        annotations: { readOnlyHint: true, untrustedContentHint: true },
        async execute(input, options) {
          const { query, language, limit } = readInput(input, page);
          const signal = AbortSignal.any([controller.signal, options?.signal, AbortSignal.timeout(8000)].filter(Boolean));
          signal.throwIfAborted();
          const data = await readPublicIndex(page, index, signal, label);
          const candidates = matches(data, query, language, link);
          signal.throwIfAborted();
          const directoryUrl = new URL((language === 'zh-CN' ? 'zh/' : '') + directory, base).href;
          const output = { results: [], directoryUrl };
          for (const result of candidates) {
            output.results.push(result);
            if (JSON.stringify(output).length > MAX_RESPONSE_LENGTH) output.results.pop();
            if (output.results.length >= limit) break;
          }
          return output;
        },
      }, { signal: controller.signal });
      // Navigator-era registration is synchronous; track it before pagehide can run.
      if (registration) await registration;
      registered.add(name);
    }));
  }

  // pagehide also fires going into bfcache. A fresh signal restores the tools on back/forward.
  page.addEventListener('pagehide', () => {
    if (!active) return;
    const { controller, registered } = active;
    active = undefined;
    controller.abort();
    // Early Navigator-based implementations predate AbortSignal registration.
    if (typeof context.unregisterTool === 'function') {
      for (const name of registered) {
        try { context.unregisterTool(name); } catch { /* Already unregistered. */ }
      }
    }
  });
  page.addEventListener('pageshow', (event) => {
    if (event.persisted) register();
  });
  return register();
}
