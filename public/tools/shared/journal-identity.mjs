function normalizedTitle(value) {
  if (!/[^\x00-\x7f]/.test(value)) return value.toLowerCase().trim();
  return value.normalize('NFKD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1').toLowerCase().trim();
}

function issnKey(value) {
  return value.replace(/[\p{Pd}\s]/gu, '').toUpperCase();
}

// DOAJ records supply both titles as strings and optional print/online ISSNs.
export function indexJournalIdentity(row) {
  return {
    titles: [normalizedTitle(row.title), normalizedTitle(row.alternate_title)],
    issns: [row.online_issn, row.print_issn].filter(Boolean).map(issnKey),
  };
}

export function compileJournalQuery(value = '') {
  const query = normalizedTitle(value);
  const issn = issnKey(query);
  // Recognize a full ISSN for matching, not for checksum validation.
  const matchesISSN = /^\d{7}[\dX]$/.test(issn);
  if (!query) return () => true;
  return ({ titles, issns }) => (matchesISSN && issns.includes(issn))
    || titles.some(title => title.includes(query));
}
