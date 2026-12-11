export function searchText(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase()
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/(\p{Script=Han})(?=[a-z0-9])|([a-z0-9])(?=\p{Script=Han})/gu, '$1$2 ')
    .trim().replace(/\s+/g, ' ');
}

export function searchTerms(query) {
  const normalized = searchText(query);
  return normalized ? normalized.split(' ') : [];
}

export function buildArticleSearch(entries) {
  const groups = new Map();
  for (const entry of entries) {
    if (!entry?.title || !entry.url) continue;
    const key = entry.note || entry.url;
    if (!groups.has(key)) groups.set(key, { entries: [], titles: [], text: '' });
    const group = groups.get(key);
    group.entries.push(entry);
    group.titles.push(searchText(entry.title));
    group.text += ' ' + searchText([entry.title, entry.subtitle, entry.tags, entry.topics, entry.keywords].join(' '));
  }
  return [...groups.values()];
}

export function findArticles(index, query, lang) {
  const text = searchText(query);
  const terms = searchTerms(text);
  if (!terms.length) return [];
  return index
    .filter((group) => terms.every((term) => group.text.includes(term)))
    .map(({ entries, titles }) => ({
      entry: entries.find((item) => item.lang === lang) ?? entries[0],
      score: Math.max(...titles.map((title) => title === text ? 3 : title.includes(text) ? 2 :
        terms.every((term) => title.includes(term)) ? 1 : 0))
    }))
    .sort((a, b) => b.score - a.score)
    .map(({ entry }) => entry);
}
