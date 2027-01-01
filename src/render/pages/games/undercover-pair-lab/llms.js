import renderGameQueryContextTxt from '../../../game-query-context.js';
export default function renderPagesToolsUndercoverPairLabLlmsTxt({ page, site } = {}) {
  return `# Undercover Pair Lab

> Deal words in English or Simplified Chinese from one shared device, or build a deck for a host to use offline. Research by Kannmu.

## Links

- [Play or build a deck](${new URL('/games/undercover-pair-lab/', site.url).href})
- [简体中文](${new URL('/games/undercover-pair-lab/zh/', site.url).href})
- [Word pool](${new URL('/games/undercover-pair-lab/pairs.json', site.url).href})
- [Starter deck](${new URL('/games/undercover-pair-lab/sample-deck.json', site.url).href})

## Method

Each pair gives two words of the same type and specifies the intended meaning of each. It includes clues that fit both words and a separate clue for each word. The easy, medium and hard labels tell you how directly those separate clues tell the words apart. Some pairs also have archived English embedding measurements. These are research evidence and are separate from the editorial difficulty labels.

To reproduce a deck, use the same word pool version, topic, difficulty, round count and seed on either language page. The builder finds a maximum matching on the filtered word graph: it takes as many pairs as it can while using each word at most once. It then spreads the selected pairs across topics and difficulty levels where possible and takes the requested number of rounds. Play a round draws its own set of pairs with a fresh seed.

## Integration

- The pool uses \`schema_version: 1\`, \`version\`, \`categories\`, and \`pairs\`. Each pair has an \`id\`, \`category\`, \`difficulty\`, \`words\`, \`clues\`, and intended \`senses\`.
- The JSON download uses \`schema_version: 1\`, \`type: "undercover-deck"\`, \`pool_version\`, \`seed\`, \`filters\`, \`categories\`, and ordered \`pairs\`. Read \`pair.words["en"]\` or \`pair.words["zh-CN"]\`, each \`[wordA, wordB]\`. \`pair.clues[locale].distinct[i]\` describes \`pair.words[locale][i]\`.
- The CSV download is UTF-8 with a BOM and has \`id,category,difficulty,word_en_a,word_en_b,word_zh_a,word_zh_b\`, one row per round. Treat columns A and B as unordered alternatives; choose the majority word at random for each round.
- Show each player only their assigned word during play. Reveal both words when the round ends.

引用时请注明 Kannmu 和词库版本。JSON 和 CSV 都包含中英两种语言的词。同一轮请固定使用一种语言。

${renderGameQueryContextTxt(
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
