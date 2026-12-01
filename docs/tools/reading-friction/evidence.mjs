const normalizeKey = value => String(value).normalize('NFKC').toLowerCase().replace(/[‘’ʼ]/g, "'").replaceAll('\u00ad', '');

export function makeEvidence(wordData, phraseData) {
  if (wordData?.version !== 1 || phraseData?.version !== 1 || !wordData.rows || !phraseData.rows) {
    throw new TypeError('Unsupported English evidence schema');
  }
  const words = wordData.rows;
  const phrases = phraseData.rows;
  const get = (rows, key) => Object.hasOwn(rows, key) ? rows[key] : undefined;
  const word = value => get(words, normalizeKey(value));
  const phrase = values => get(phrases, values.map(normalizeKey).join(' '));
  const phraseInfo = values => {
    const row = phrase(values);
    if (!row) return null;
    return { lexical: row[0] === 1, general: row[1] || 0, technical: row[2] || 0 };
  };
  return Object.freeze({
    word,
    phrase: phraseInfo,
    attestedPhrase(values) {
      const row = phraseInfo(values);
      return Boolean(row && (row.lexical || row.general > 0 || row.technical > 0));
    },
  });
}
