// Latin terms match word prefixes; Han terms can occur inside an unsegmented phrase.
export function directoryTerms(value) {
  return [...new Set(value.normalize('NFKC').toLowerCase().normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1').replace(/(\p{Script=Han}+)/gu, ' $1 ')
    .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [])];
}

const han = /^\p{Script=Han}/u;

export function matchesDirectoryTerms(words, queryTerms) {
  return queryTerms.length > 0 && queryTerms.every((term) => words.some((word) =>
    han.test(term) ? word.includes(term) : word.startsWith(term)));
}

export function readArchiveState(href, tags, aliases = {}) {
  const { searchParams, hash } = new URL(href);
  let tag = searchParams.get('tag');
  if (!tag && hash.startsWith('#tag-')) {
    try { tag = decodeURIComponent(hash.slice(5)); } catch { /* Leave invalid legacy filters unset. */ }
  }
  if (Object.hasOwn(aliases, tag)) tag = aliases[tag];
  return { tag: tags.includes(tag) ? tag : '*', query: (searchParams.get('q') || '').slice(0, 120) };
}

export function archiveStateUrl(href, { tag, query }) {
  const url = new URL(href);
  if (tag === '*') url.searchParams.delete('tag');
  else url.searchParams.set('tag', tag);
  if (query.trim()) url.searchParams.set('q', query.trim());
  else url.searchParams.delete('q');
  if (url.hash.startsWith('#tag-')) url.hash = '';
  return url;
}
