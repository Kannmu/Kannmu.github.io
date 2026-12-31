---
title: "What does zero ROR coverage mean for a journal?"
lang: en
date: 2026-12-31
permalink: /en/ai-doi-metadata/
translation_key: ai-doi-metadata-article
original_post: /zh/2026/12/31/ai-doi-metadata/
project_page: /tools/ai-doi-metadata/
---

I wanted to link a batch of papers to institutions through ROR, so I started with a journal I know: *Artificial Intelligence*, ISSN `0004-3702`. In the November 29, 2026 UTC snapshot, Crossref holds 124 journal-article DOIs from its 2024 output. The doi-metadata row for that ISSN reports affiliation ROR coverage of 0%.

Zero percent looks alarming in a table. Does this journal simply not list affiliations? Of course it does.

## The column only sees what is inside the DOI record

ROR is a research organization identifier — an alphanumeric ID that collapses spelling variants, renames, and translations of an institution name into a single key. The tool asks one question about it: does the Crossref record's author `affiliation` field contain a structured `ror` identifier?

If not, the DOI counts as a miss. "Stanford University" printed in the PDF, a department name typed into a submission system, an address on an author's homepage — none of that reaches this column. So the only conclusion I can draw from 0% is that none of these DOI records carries a machine-matchable affiliation ROR field. Whether the papers mention affiliations at all is a separate question, and answering it means reading the deposited text or the articles.

The other columns on the same 124 records make the contrast clearer. License URL coverage is 100%, reference coverage 89.5%. These are all Crossref fields, yet some arrive nearly complete and some arrive empty. The difference is what publishers and submission workflows bother to deposit in structured form, not what the articles contain.

## Where the percentages trip people up

The denominator is the sampled DOI count — not pages, not authors. The same 124 DOIs are reused across columns: a DOI enters the ORCID column if at least one author has an ID, and ten authors with IDs still count once. The reference column checks `references-count` above zero rather than counting entries in the PDF, and license links work the same way. One record can qualify in several columns at once, so the columns don't add up to a total.

If you are reading the chart instead of a single row, those bars sum DOI counts across journals before dividing, rather than averaging each journal's percentage. A journal with 50 DOIs and one with 2000 carry very different weight in that pool.

The population is also bounded. Records are Crossref journal-article entries filtered on a 2024 publication date; other years are left out entirely.

![ai-doi-metadata in use](/img/articles/ai-doi-metadata/screenshot.webp)

## What to do when coverage is low

An exact ROR join has nothing to work with in this snapshot, but that doesn't make the institution dimension useless — it just moves the work one step. My first move is to split the 0%: if the whole journal sits at zero, the publisher likely never deposits structured affiliations; if only some years drop, the deposit format probably changed.

Then you're handling text. Pull the publisher's Crossref records, read the raw affiliation strings, fuzzy-match against an institution name list, or go back to the article's front page and resolve it by hand. That step is expensive, and it will happily confuse two institutions with the same name.

So I treat this table as a filter. A minute of reading tells you which journals can take a structured query and which ones need text parsing. It answers a narrow question — what Crossref receives — and not what the literature says. Keep that straight, and 0% stops being a false alarm.
