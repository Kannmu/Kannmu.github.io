import { pinyin } from 'pinyin-pro';
import renderSiteContentArticleTopicSearchHtml from '../site-content/article-topic-search.js';
import renderSiteContentSearchCatalogEntryJson from '../site-content/search-catalog-entry.js';
import { entriesOf, fallback, sizeOf } from '../../lib/format.js';
export default function renderPagesSearchJson({ site } = {}) {
  let notes, portfolios, posts, search_entries, source, topic_query;
  search_entries = '';
  notes = (site.pages ?? []).filter((entry) => entry?.original_post != null);
  posts = ((site.posts ?? []).concat(notes ?? []) ?? []).filter((entry) => entry?.noindex !== true);
  const items1 = entriesOf(posts);
  for (const post of items1) {
    source = post;
    if (post?.original_post) {
      source = (site.posts ?? []).filter((item) => item?.url === post?.original_post)?.[0];
    }
    topic_query = '';
    topic_query += `${renderSiteContentArticleTopicSearchHtml(
      {
        site,
      },
      {
        tags: source?.tags,
      },
    )}`;
    search_entries += `, {
      "type": "article",
      "title": ${JSON.stringify(post?.title ?? null) ?? ''},
      "subtitle": ${JSON.stringify(String(fallback(fallback(post?.description, post?.subtitle), '') ?? '').replace(/<[^>]*>/g, '') ?? null) ?? ''},
      "keywords": ${JSON.stringify(fallback(post?.subtitle, '') ?? null) ?? ''},
      "tags": ${JSON.stringify((source?.tags ?? []).join(' ') ?? null) ?? ''},
      "topics": ${JSON.stringify(String(topic_query ?? '').trim() ?? null) ?? ''},
      "url": ${JSON.stringify(post?.url ?? null) ?? ''},
      "note": ${JSON.stringify(fallback(post?.original_post, post?.url) ?? null) ?? ''},
      "lang": ${JSON.stringify(post?.lang ?? null) ?? ''},
      "has_translation": ${post?.translation_key ? `true` : `false`},
      "summary": ${JSON.stringify(fallback(post?.note_summary, false) ?? null) ?? ''}
    }`;
  }
  const items2 = entriesOf(site.data?.tools?.tools);
  for (const tool of items2) {
    search_entries += `${renderSiteContentSearchCatalogEntryJson(
      {
        site,
      },
      {
        entry: tool,
        section: 'tools',
        type: 'tool',
      },
    )}`;
  }
  const items3 = entriesOf(site.data?.games?.games);
  for (const game of items3) {
    search_entries += `${renderSiteContentSearchCatalogEntryJson(
      {
        site,
      },
      {
        entry: game,
        section: 'games',
        type: 'game',
      },
    )}`;
  }
  const items4 = entriesOf(site.data?.gyms?.gyms);
  for (const gym of items4) {
    search_entries += `${renderSiteContentSearchCatalogEntryJson(
      {
        site,
      },
      {
        entry: gym,
        section: 'gyms',
        type: 'gym',
      },
    )}`;
  }
  portfolios = (site.pages ?? []).filter((item) => item?.translation_key === 'portfolio');
  const items5 = entriesOf(portfolios);
  for (const portfolio of items5) {
    search_entries += `, {"type": "portfolio", "note": "portfolio:directory", "lang": ${JSON.stringify(portfolio?.lang ?? null) ?? ''},
       "has_translation": ${sizeOf(portfolios) > 1 ? `true` : `false`},
       "title": ${JSON.stringify(portfolio?.title ?? null) ?? ''}, "subtitle": ${JSON.stringify(String(portfolio?.description ?? '').replace(/<[^>]*>/g, '') ?? null) ?? ''},
       "url": ${JSON.stringify(portfolio?.url ?? null) ?? ''}}`;
  }
  const entries = JSON.parse(`[${search_entries.replace(',', '')}]`);
  const tools = new Map(items2.map(tool => [tool.id, tool]));
  for (const entry of entries) {
    const id = entry.note.split(':')[1];
    const tool = entry.type === 'tool' && tools.get(id);
    if (tool?.machine?.data) entry.dataset = `/tools/${id}/${tool.machine.data}`;
    const aliases = [entry.keywords, id, entry.tags];
    if (id === 'pholo') aliases.push('拼图 排版 collage');
    if (id === 'kannmu-culling') aliases.push('选片 筛片');
    const han = `${entry.title} ${aliases.join(' ')}`.match(/\p{Script=Han}+/gu) ?? [];
    for (const phrase of new Set(han)) {
      const words = pinyin(phrase, { toneType: 'none', type: 'array' });
      aliases.push(words.join(''), words.map(word => word[0]).join(''));
    }
    entry.keywords = [...new Set(aliases.filter(Boolean))].join(' ');
  }
  return JSON.stringify(entries) + '\n';
}
