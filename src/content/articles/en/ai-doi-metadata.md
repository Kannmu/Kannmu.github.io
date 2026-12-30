---
title: "What does zero ROR coverage mean for a journal?"
lang: en
date: 2026-12-31
permalink: /en/ai-doi-metadata/
translation_key: ai-doi-metadata-article
original_post: /zh/2026/12/31/ai-doi-metadata/
project_page: /tools/ai-doi-metadata/
---

Suppose you’re trying to match papers to institutions by ROR, an identifier for a research organization. In the November 29, 2026 UTC snapshot, *Artificial Intelligence* (ISSN `0004-3702`) has 124 Crossref journal-article DOIs from 2024. Its affiliation ROR coverage is 0%. That means none of those DOI records contains a recognized structured affiliation ROR. It doesn’t tell you which papers have affiliation names printed in them.

## The same DOI can qualify in several columns

Follow the ISSN row to the Crossref query. In that snapshot the same 124 records have 100% license URL coverage and 89.5% reference coverage. The reference column checks for a positive `references-count`, not whether a reference list is visible in the PDF. ORCID has its own check: at least one author ID suffices, even if several authors have IDs.

If you need to join this journal’s papers to institution records, an exact ROR join has no rows to work with in this snapshot. Inspect the deposited affiliation text or the articles before choosing a fallback.
