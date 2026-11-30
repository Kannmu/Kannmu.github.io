# Reading Friction

Jekyll renders two indexable editions of the editor. The worker processes drafts locally and returns UTF-16 offsets into the unchanged textarea string. Markdown and DOCX imports use the shared `docs/tools/shared/document-text.mjs`; the DOM parser reads only the main Word body. The editor does not persist draft text or transmit it to a text service.

## Reproduce

```sh
node --test scripts/tools/reading-friction/reading.test.mjs
node scripts/tools/reading-friction/build-reference.mjs --check
node scripts/tools/cli.mjs check
```

Build the site as usual, then open `/tools/reading-friction/` or `/tools/reading-friction/zh/`. An optional browser check for a running build is included:

```sh
node scripts/tools/reading-friction/smoke.mjs http://127.0.0.1:4000
```

It uses `playwright-core` from the local tooling environment (or `PLAYWRIGHT_CORE` pointing to its installed package). The default browser channel is `chrome`; set `BROWSER_BIN` to use another Chromium executable.

## Sources and rule maintenance

- [Clark, Martin and Mahowald, 2026, §3.1](https://arxiv.org/html/2610.29162v1#S3.SS1): object relatives with/without a relativizer, dependency length, stacked nouns, denominal verbs, inanimate subjects with animate verbs and low-frequency word sequences. These are candidate constructions, **not** authorship features or errors. The paper's length-penalty experiment is a training hypothesis, not an additional highlighting rule.
- `docs/_data/reading_friction.json` is the rulebook used by the static guide, the editing notes and the public JSON. Its `languages` field distinguishes English checks from separately authored Chinese analogues. Localized UI and sample drafts live in `docs/_data/reading_friction_copy.yml`.
- English POS comes from the unmodified MIT-licensed `compromise@14.14.4` npm distribution, `builds/two/compromise-two.mjs`, vendored with its license in `docs/tools/shared/compromise/`. Punctuation-aware lexical rules use POS candidates; distance measures the intervening words for a subject/predicate candidate, not a length-standardized dependency parse.
- `build-reference.mjs` reads the two digest-verified, frozen [Web Slop Index references](../web-slop-index/README.md). It publishes the exact pair membership relevant to this editor. A word qualifies when it is at least four ASCII letters and has 16 or more left/right occurrences in the **distinct pair set**, not 16 corpus tokens. Both words must qualify; unseen vocabulary is skipped. Only adjacent noun/noun and adjective/noun candidates are shown. There is no trigram perplexity estimate. Run the generator without `--check` to rebuild the index; no network or dependencies are needed.
- Non-paper Chinese rules look for a curated chain of at least three terms, a long prenominal modifier ending in 的 + a head noun, and a curated inanimate subject/animate-action pairing. English-only measures are not applied to Chinese.
