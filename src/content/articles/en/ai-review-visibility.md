---
title: "Finding public reviews through DBLP links"
lang: en
date: 2026-12-31
permalink: /en/ai-review-visibility/
translation_key: ai-review-visibility-article
original_post: /zh/2026/12/31/ai-review-visibility/
project_page: /tools/ai-review-visibility/
---

When looking for public reviews of a set of papers, start by checking where DBLP’s electronic edition links lead. The tool reads DBLP search results and groups the links by host for each conference and year so you can find where to check individual papers. It does not visit OpenReview, read comments, or check permissions. A link to `openreview.net` cannot establish that the reviews are public, and a link to another host does not rule out public reviews.

The Chinese screenshot below shows where to find the filters before you pick a conference and year.

![DBLP electronic edition links grouped by host in the Chinese interface](/img/articles/ai-review-visibility/screenshot.webp)

## What the ICLR 2024 results show

Set **Conference** to ICLR and **Year** to 2024. Leave **Indexed domain** unfiltered. In the November 29, 2026 UTC snapshot, the `openreview.net` row shows 100 under **Papers in group** and 100 under **Papers sampled**. All 100 papers in that sample had an electronic edition link to that host.

**Papers with DOI** shows 0. The tool counts only explicit DOI fields in the DBLP records. A count of 0 does not establish that the papers lack DOIs.

<div data-article-experience></div>

## Check the sample and counts

The tool covers conferences in 2023 and 2024. For each conference and year, it takes the first 100 results in the order DBLP returns them. It then checks the conference, year, DBLP key prefix such as `conf/iclr/`, and record type, keeping only matching conference and workshop papers. The results follow DBLP’s search order. With no random sampling, the counts describe these records and cannot be treated as totals for the conference.

A paper counts once for each distinct host in its electronic edition links. If a paper links to two hosts, it counts in both rows, so adding the **Papers in group** counts can count the same paper twice. **Papers sampled** and **Papers with DOI** are totals for the conference and year and repeat across its host rows.

To verify the counts, click the first column of a row to reopen its DBLP query. Apply the same rules to the returned records, then check the electronic edition hosts and explicit DOI fields. To inspect an individual paper, open its record from the query results.

## Check whether the review text is public

Open the paper’s DBLP record, follow its electronic edition link, and check whether you can read the review text without signing in. Record access to the paper page separately from access to the reviews. Mark pages you cannot reach separately from reviews you confirm are closed. To compare two years of the same conference, change **Year**, keep **Conference** fixed, and leave **Indexed domain** unfiltered. Apply the same access check to both samples.
