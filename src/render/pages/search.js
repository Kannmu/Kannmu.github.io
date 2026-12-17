import { pinyin } from 'pinyin-pro';
import articleTopicSearch from '../site-content/article-topic-search.js';
import catalogSearchEntries from '../site-content/search-catalog-entry.js';
import { localizedPages } from '../../lib/localized-pages.js';
import { fallback } from '../../lib/format.js';

export default function searchIndex({ site }) {
  const originals = new Map(site.posts.map(post => [post.url, post]));
  const notes = site.pages.filter(page => page.original_post != null);
  const entries = [];
  for (const post of [...site.posts, ...notes]) {
    if (post.noindex) continue;
    const tags = (post.original_post ? originals.get(post.original_post) : post)?.tags ?? [];
    entries.push({
      type: 'article', title: post.title ?? null,
      subtitle: String(fallback(post.description, post.subtitle) ?? '').replace(/<[^>]*>/g, ''),
      keywords: post.subtitle || '', tags: tags.join(' '), topics: articleTopicSearch({ site }, { tags }).trim(),
      url: post.url, note: post.original_post || post.url, lang: post.lang,
      has_translation: Boolean(post.translation_key), summary: post.note_summary || false,
    });
  }
  for (const type of ['tool', 'game', 'gym']) {
    const section = `${type}s`;
    for (const entry of site.data[section][section]) {
      entries.push(...catalogSearchEntries({ site }, { entry, section, type }));
    }
  }
  const portfolios = localizedPages(site, { translation_key: 'portfolio' });
  for (const page of portfolios) {
    entries.push({ type: 'portfolio', note: 'portfolio:directory', lang: page.lang,
      has_translation: portfolios.length > 1, title: page.title,
      subtitle: (page.description ?? '').replace(/<[^>]*>/g, ''), url: page.url });
  }
  const tools = new Map(site.data.tools.tools.map(tool => [tool.id, tool]));
  const pronunciations = new Map();
  for (const entry of entries) {
    const id = entry.note.split(':')[1];
    const tool = entry.type === 'tool' && tools.get(id);
    if (tool?.machine?.data) entry.dataset = `/tools/${id}/${tool.machine.data}`;
    const aliases = [entry.keywords, id, entry.tags];
    if (id === 'pholo') aliases.push('拼图 排版 collage');
    if (id === 'kannmu-culling') aliases.push('选片 筛片');
    const han = `${entry.title} ${aliases.join(' ')}`.match(/\p{Script=Han}+/gu) ?? [];
    for (const phrase of new Set(han)) {
      if (!pronunciations.has(phrase)) {
        const words = pinyin(phrase, { toneType: 'none', type: 'array' });
        pronunciations.set(phrase, [words.join(''), words.map(word => word[0]).join('')]);
      }
      aliases.push(...pronunciations.get(phrase));
    }
    entry.keywords = [...new Set(aliases.filter(Boolean))].join(' ');
  }
  return JSON.stringify(entries) + '\n';
}
