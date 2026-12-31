---
title: "An OpenReview link is evidence of a link, not an open review"
lang: en
date: 2026-12-31
permalink: /en/ai-review-visibility/
translation_key: ai-review-visibility-article
original_post: /zh/2026/12/31/ai-review-visibility/
project_page: /tools/ai-review-visibility/
---

I wanted to find public reviews for a batch of ICLR papers. The first thing I checked wasn't OpenReview — it was where DBLP sends its electronic-edition links. Every DBLP record carries links to the version of the paper it indexed, and the hostname tells you which platform DBLP chose to point at. So I opened the tool, filtered by conference and year, and looked at the distribution of hosts.

![ai-review-visibility running in the browser](/img/articles/ai-review-visibility/screenshot.webp)

## What one filter shows

I selected ICLR, 2024. In the November 29, 2026 UTC snapshot, 100 papers were sampled and all 100 had an `openreview.net` link. In the same group of records, zero had an explicit DOI field filled in by DBLP.

Those two numbers are easy to read the wrong way. The first answers only "which hostname does the link point at" — it says nothing about whether the page behind that link is public, or whether the reviews there can be opened by an anonymous visitor. The second says only that the DBLP record leaves the DOI blank; it is not evidence that these papers have no DOI. In both directions, the tool reports what it counted in DBLP's search output and stops there. It never opens OpenReview, never reads the comment threads, never checks permissions.

## How the sample is chosen

Each row links back to the DBLP query it came from, so you can reproduce it. The tool takes the first 100 results of that search, then checks each record against the venue, year, the DBLP conference stream (for example `conf/iclr/`) and the paper type, keeping only conference and workshop papers that match. The records arrive in whatever order DBLP returns them — this is not a random draw. That makes it a decent description of what DBLP's top-of-list entries look like for a venue and year, and a poor estimate of the whole conference. If you want a population figure, draw your own sample.

Coverage is 2023 and 2024. A paper is counted once per distinct hostname across its electronic-edition links. Records sometimes carry more than one host, and then the paper shows up in more than one row, so the per-row counts can't be added up into a paper total. The sample size and the DOI count stay attached to the conference-year group, not to a row; treat them that way when you read the table.

## If you actually want the reviews

Then the table only gets you to the doorway. Follow a paper link from a row, open the page, and check whether the comments are visible, whether the forum is public or restricted, whether it demands a sign-in. `openreview.net` in the hostname column doesn't guarantee that every paper's reviews are open; another platform in the same column doesn't mean there are none. The tool deliberately doesn't fetch any of that, so it can't answer the question for you.

That's the intended boundary, and I think it's the right one. A visibility table built from DBLP metadata is cheap to rebuild, stable to reason about, and doesn't go stale the way a scraped snapshot of forum permissions would. What it gives me is a filter: see which hosts a venue-year points at, decide which batch is worth opening by hand, and keep the conclusion where it belongs — on the paper page.
