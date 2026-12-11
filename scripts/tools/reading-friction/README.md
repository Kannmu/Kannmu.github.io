# Reading Friction

Astro renders two indexable editions of the English editor. The worker processes drafts locally and returns UTF-16 offsets into the unchanged textarea string. Markdown and DOCX imports use the shared `public/tools/shared/document-text.mjs`; the DOM parser reads only the main Word body. The editor does not persist draft text or transmit it to a text service.

## Reproduce

```sh
node --test scripts/tools/reading-friction/reading.test.mjs
python scripts/tools/reading-friction/build-evidence.py --check
python scripts/tools/reading-friction/verify-arxiv-corpus.py
npm run build && npm test
```

Build the site as usual, then open `/tools/reading-friction/` or `/tools/reading-friction/zh/`. An optional browser check for a running build is included.

```sh
node scripts/tools/reading-friction/smoke.mjs http://127.0.0.1:4000
```

It uses `playwright-core` from the local tooling environment or `PLAYWRIGHT_CORE` pointing to its installed package. The default browser channel is `chrome`; set `BROWSER_BIN` to use another Chromium executable.

## Sources and rule maintenance

- [Clark, Martin and Mahowald, 2026, §3.1](https://arxiv.org/html/2610.29162v1#S3.SS1): object relatives with or without a relativizer, dependency length, stacked nouns, denominal verbs, inanimate subjects with animate verbs and low-frequency word sequences. These are candidate constructions, **not** authorship features or errors. The paper's length-penalty experiment is a training hypothesis, not an additional highlighting rule.
- `src/data/site/reading_friction.json` is the rulebook used by the static guide, the editing notes and the public JSON. The page is English-only. `src/data/site/reading_friction_copy.yml` contains the English and Simplified Chinese interface text.
- English POS candidates come from the MIT-licensed `compromise@14.14.4` npm distribution, `builds/two/compromise-two.mjs`, vendored with its license in `public/tools/shared/compromise/`. The Open English WordNet 2025 evidence asset adds candidate POS bits and wordfreq adds a general coverage score. Neither source resolves a word's sentence role by itself.
- `evidence-words.v1.json.gz` contains normalized word keys with `[posMask, zipfTenths]`. `evidence-phrases.v1.json.gz` contains WordNet expressions and positive distinct-document counts from pinned Wikipedia, Wikibooks and PubMed Central samples. Complete source, licenses, SHA-256 pins, denominators, rebuild instructions and selection limits are in [`EVIDENCE.md`](EVIDENCE.md) and [`evidence-sources.txt`](../../../public/tools/reading-friction/evidence-sources.txt).
- The noun-stack approximation follows the paper's 3+ nouns in a modifier relationship with a precision-first gate. It requires one contextual noun phrase with at least six nouns and at least five units after established two- or three-word compounds are joined. A missing phrase row never joins a compound and never creates a mark.
- The word-pair check starts from reviewed same-sense contrasts, such as `strong rain` versus `heavy rain`. A WordNet entry or four or more distinct documents in either sample protects the input and supports a proposed replacement. Low or missing counts alone never create a mark; technical names, defined acronyms, quotes and hyphenated terms are not candidates.
- The pinned [arXiv CS fixture](fixtures/arxiv.cs.json) contains 33 attributed November 2026 abstracts across 21 primary categories plus six clearly labeled synthetic controls. It tests 125 exact no-mark anchors and five positive controls. The verification helper checks the stored excerpts and metadata against versioned Atom records.

Draft analysis, evidence loading and file parsing happen in the browser. No text submission endpoint is used.
