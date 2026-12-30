---
title: "An OpenReview link is evidence of a link, not an open review"
lang: en
date: 2026-12-31
permalink: /en/ai-review-visibility/
translation_key: ai-review-visibility-article
original_post: /zh/2026/12/31/ai-review-visibility/
project_page: /tools/ai-review-visibility/
---

Filter the November 29, 2026 UTC snapshot to ICLR and 2024. The `openreview.net` row shows 100 linked papers out of 100 sampled, with zero explicit DOI fields in the DBLP records. That doesn’t mean all ICLR 2024 papers are there, or even that the sampled papers lack DOIs. It tells you what DBLP indexed for the records the tool counted.

## Reproduce the sample before reading the percentage

Open the DBLP query linked from the row. The tool checks the first 100 returned hits, retaining records only if the venue, year, `conf/iclr/` stream and conference or workshop paper type match. It counts each electronic-edition hostname once per paper. If a paper links to a second host, it appears in both host counts, while the DOI and sample totals still belong to the conference year. The sample follows DBLP’s returned order; it isn’t a random draw.

If you’re gathering public reviewer comments, follow the paper link and look for the comments themselves. The hostname column doesn’t check the contents or permissions of that page.
