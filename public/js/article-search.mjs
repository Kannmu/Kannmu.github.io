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
  if (!text) return [];
  const terms = text.split(' ');
  // Four fixed score levels preserve source order within a rank without a full sort.
  const ranks = [[], [], [], []];
  for (const group of index) {
    if (!terms.every(term => group.text.includes(term))) continue;
    let score = 0;
    for (const title of group.titles) {
      if (title === text) { score = 3; break; }
      if (title.includes(text)) score = 2;
      else if (!score && terms.every(term => title.includes(term))) score = 1;
    }
    ranks[score].push(group.entries.find(item => item.lang === lang) ?? group.entries[0]);
  }
  return ranks[3].concat(ranks[2], ranks[1], ranks[0]);
}
