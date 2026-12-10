import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsUndercoverPairLabLlmsTxt({ page, site } = {}) {
  return `# Undercover Pair Lab

> English and Simplified Chinese word pairs for a same-device social deduction game and reusable game decks. Research by Kannmu.

## Links

- [Play or build a deck](${new URL('/tools/undercover-pair-lab/', site.url).href})
- [简体中文](${new URL('/tools/undercover-pair-lab/zh/', site.url).href})
- [Word pool](${new URL('/tools/undercover-pair-lab/pairs.json', site.url).href})
- [Starter deck](${new URL('/tools/undercover-pair-lab/sample-deck.json', site.url).href})

## Method

Each bilingual pair uses two intended senses of a shared type, clues that can fit both words, and a clue that distinguishes each word. The easy, medium and hard labels indicate how directly the distinguishing clues separate the two words. Archived English embedding measurements, where available, are kept as research evidence separate from the editorial difficulty tier.

Choose topic, difficulty, round count and seed. With the same pool version and settings, the deck builder produces the same order on both language pages. It first finds a maximum matching on the filtered word graph so a word appears at most once, then orders the matched pairs to spread topics and difficulty levels when available. Live rounds use independent random draws, not the export seed.

## Integration

- The pool uses \`schema_version: 1\`, \`version\`, \`categories\`, and \`pairs\`. Each pair has an \`id\`, \`category\`, \`difficulty\`, \`words\`, \`clues\`, and intended \`senses\`.
- The JSON download uses \`schema_version: 1\`, \`type: "undercover-deck"\`, \`pool_version\`, \`seed\`, \`filters\`, \`categories\`, and ordered \`pairs\`. Read \`pair.words["en"]\` or \`pair.words["zh-CN"]\`, each \`[wordA, wordB]\`. \`pair.clues[locale].distinct[i]\` describes \`pair.words[locale][i]\`.
- The CSV download is UTF-8 with a BOM and has \`id,category,difficulty,word_en_a,word_en_b,word_zh_a,word_zh_b\`, one row per round. Treat columns A and B as unordered alternatives; choose the majority word at random for each round.
- In a game, show only the assigned word to each player and reveal both words when the round ends.

引用时请注明 Kannmu 和词库版本。JSON 和 CSV 都含中英两列词；一轮请固定使用同一种语言。

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'undercover-pair-lab',
  },
)}
`;
}
