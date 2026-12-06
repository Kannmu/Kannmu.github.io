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
