import { buildArticleSearch, findArticles, searchText } from './article-search.mjs';
import { directoryTerms, matchesDirectoryTerms } from './catalog-search.mjs';
import { registerWebMCP, schema } from './webmcp.mjs';

const MAX_QUERY_LENGTH = 120;
const MAX_RESULTS = 5;
const MAX_RESPONSE_LENGTH = 1500;
const inputSchema = schema({
  query: { type: 'string', minLength: 1, maxLength: MAX_QUERY_LENGTH, pattern: '\\S', description: 'Name, title, or keywords in English or Simplified Chinese.' },
  language: { type: 'string', enum: ['en', 'zh-CN'], description: 'Preferred result language. Defaults to the current page language.' },
  limit: { type: 'integer', minimum: 1, maximum: MAX_RESULTS, description: 'Maximum number of results. Defaults to 3.' },
}, ['query']);
const language = { type: 'string', enum: ['en', 'zh-CN'] };
const string = { type: 'string' };
const output = (items) => schema({
  directoryUrl: string,
  results: { type: 'array', maxItems: MAX_RESULTS, items },
});
const toolOutput = output(schema({
  id: string, title: string, url: string, language, contextUrl: string, dataUrl: string, overviewUrl: string, csvUrl: string,
}, ['id', 'title', 'url', 'language']));
const articleOutput = output(schema({ title: string, url: string, language, summary: { type: 'boolean' } }, ['title', 'url', 'language']));

function readInput({ query, language, limit = 3 }, page) {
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
  const terms = directoryTerms(query);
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
    const words = directoryTerms([entry.id, entry.name, entry.group, entry.subgroup, groups.get(entry.group),
      groups.get(entry.subgroup), summary.en, summary['zh-CN'], ...(entry.tags ?? [])].join(' '));
    if (!matchesDirectoryTerms(words, terms)) continue;
    const localized = link(entry.localized_urls?.[language]);
    const url = localized ?? link(entry.url);
    if (!url) continue;
    const result = { id: entry.id, title: entry.name, url: url.href, language: localized ? language : 'en' };
    for (const kind of ['context', 'data', 'overview', 'csv']) {
      const resource = link(entry.resources?.[kind]);
      if (resource) result[`${kind}Url`] = resource.href;
    }
    results.push({
      result,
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

const speechInput = schema({
  text: { type: 'string', minLength: 1, maxLength: 300, pattern: '\\p{Script=Han}', description: 'Mandarin Chinese text to read aloud.' },
});
const speechOutput = schema({
  status: { type: 'string', enum: ['playing', 'blocked', 'stopped', 'unsupported', 'no_speech', 'error'] },
});

export function installWebMCP({ root, canonical, catalog, ttsVersion = '' }, page = window) {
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
  const registrations = tools.map(({ name, description, directory, index, label, matches }) => registerWebMCP({
    name, description, inputSchema, outputSchema: directory === 'tools/' ? toolOutput : articleOutput,
    async execute(input, { signal }) {
      const { query, language, limit } = readInput(input, page);
      const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(8000)]);
      const data = await readPublicIndex(page, index, requestSignal, label);
      const candidates = matches(data, query, language, link);
      const directoryUrl = new URL((language === 'zh-CN' ? 'zh/' : '') + directory, base).href;
      const output = { results: [], directoryUrl };
      for (const result of candidates) {
        output.results.push(result);
        if (JSON.stringify(output).length > MAX_RESPONSE_LENGTH) output.results.pop();
        if (output.results.length >= limit) break;
      }
      return output;
    },
  }, { document: page.document })?.ready);
  registrations.push(registerWebMCP({
    name: 'speak',
    description: 'Read Mandarin Chinese text aloud on this page, replacing any current reading. Returns when playback starts or reports why it could not start. If blocked, interact with the page first.',
    inputSchema: speechInput, outputSchema: speechOutput, effectHint: 'consequential',
    async execute({ text }, { signal }) {
      if (!page.kannmuTTS) {
        try { await import('./tts/tts.mjs' + (ttsVersion ? `?v=${encodeURIComponent(ttsVersion)}` : '')); }
        catch { return { status: 'error' }; }
      }
      signal.throwIfAborted();
      if (page.kannmuTTS?.synthesize && page.document.body) {
        try {
          const { getDock } = await import('./kuro/dock.mjs');
          signal.throwIfAborted();
          return await new Promise((resolve, reject) => {
            getDock().speak(text, { lang: 'zh', signal, started: resolve }).then(resolve, reject);
          });
        } catch { signal.throwIfAborted(); }
      }
      return page.kannmuTTS?.speak(text, { signal }).started ?? { status: 'unsupported' };
    },
  }, { document: page.document })?.ready);
  return Promise.all(registrations);
}
