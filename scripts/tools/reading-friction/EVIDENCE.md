# Reading Friction evidence v1

[Public attribution and license notices](../../../public/tools/reading-friction/evidence-sources.txt) also travel inside both generated files. The adapted assets are CC BY-SA 4.0 with the original WordNet terms retained. This generator does not read the site's labels, tests, samples or drafts.

## Rebuild or verify

```sh
python -m pip install msgpack==1.1.1
python scripts/tools/reading-friction/build-evidence.py
python scripts/tools/reading-friction/build-evidence.py --check
```

Python 3.12 was used. The first run downloads pinned inputs into a temporary cache (64 MiB of corpus prefixes plus the two WordNet files and the wordfreq wheel); use `--cache PATH --offline` to use an existing cache without network. Inputs are SHA-256 verified before parsing. The emitted UTF-8 JSON has sorted keys and is gzipped with a fixed timestamp and no filename. `--check` compares decompressed bytes, and reports whether gzip bytes also match. Gzip encodings can differ across zlib versions. No downloads or build-time packages are needed for serving the checked-in files.

## Lookup

Both assets contain `{version: 1, rows, sources, attribution}`.

- [Words](../../../public/tools/reading-friction/evidence-words.v1.json.gz): normalized single word to `[posMask, zipfTenths]`. Mask bits are noun `1`, adjective `2`, verb `4`, adverb `8`; `0` means no POS evidence. Zipf is log10 occurrences per billion words, rounded to one decimal and stored as an integer, e.g. `45` means `4.5`. `null` means no retained frequency. A mask gives candidate parts of speech, not the role of a word in a particular sentence.
- [Phrases](../../../public/tools/reading-friction/evidence-phrases.v1.json.gz): two or three normalized surface words joined by one ASCII space to `[wordnetMember, generalDocumentCount, technicalDocumentCount]`. Membership is `0` or `1`. Counts are distinct documents within each sampled corpus, summed by family. A row is positive evidence only. A missing row or zero count does not establish rarity, and co-occurrence does not establish idiomaticity or writing quality. Consume independently, on demand, from static same-origin files; the assets don't require sending draft text anywhere.

For both assets, normalize with NFKC (expands e.g. `\uFB01`), lowercase, fold U+2018/U+2019/U+02BC to ASCII apostrophe, and remove U+00AD. Keys use ASCII letters and internal apostrophes, not transliteration. For corpus counts, punctuation, digits and newlines break adjacency. Do not join across such breaks or replace the original text to obtain positions.

## Provenance and selection

- [Open English Wordnet core 2025](https://github.com/globalwordnet/english-wordnet#releases) GWN-LMF lemmas/forms and WNDB inflection exceptions, CC BY 4.0 plus Princeton WordNet terms. Adds regular spelling inflections when the resulting surface form has retained frequency evidence. No definitions, synsets or sense-frequency data are copied.
- [Robyn Speer, wordfreq 3.1.1](https://pypi.org/project/wordfreq/3.1.1/) English large-list bins, CC BY-SA 4.0; aggregates books, internet, news and subtitles through about 2021. Retains single tokens at rounded Zipf 2.5 and up. Frequency is not a POS or a current-usage estimate for a particular field.
- [Common Pile Wikimedia](https://huggingface.co/datasets/common-pile/wikimedia), frozen March 2025 Wikimedia dump: 16 MiB gzip prefixes each of the first Wikipedia shard (general) and Wikibooks shard (technical), with only main-namespace CC BY-SA 4.0 records. [Common Pile PubMed Central Open Access](https://huggingface.co/datasets/common-pile/pubmed): first 32 MiB of the first shard (technical), with explicit CC BY 4.0, CC BY-SA 4.0 or CC0 allowed and only the BY/CC0 licenses present in this sample. Details and prefix hashes are embedded in the assets. The sample is not random or genre-balanced. Wikimedia history and PMC authors are available in the source metadata; no corpus passages are redistributed.

The phrase file retains WordNet two- and three-word expressions plus corpus windows ending in a possible noun and starting in a possible noun/adjective. Trigrams allow an intervening noun/adjective or selected short connector. The samples contain 1,849 general documents and 9,642 technical documents (5,885 Wikibooks and 3,757 PMC).

The complete bigram cohort includes every observed candidate with a rounded Zipf score of at least 4.0 for **both** words and at least one attestation in either family. All other corpus-only entries need at least four documents for bigrams or five for trigrams in a family, with separate caps by family and length. Within a count tie, pairs with narrower modifier and head contexts rank first. Every retained key keeps its exact counts in both families, including zero and singleton counts. No zero-attestation rows are added outside WordNet. A low count describes only these samples, and many valid constructions remain unlisted.
