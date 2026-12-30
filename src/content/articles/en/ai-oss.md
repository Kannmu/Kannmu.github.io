---
title: "A gap score of 94.7 is about the ratio, not project quality"
lang: en
date: 2026-12-31
permalink: /en/ai-oss/
translation_key: ai-oss-article
original_post: /zh/2026/12/31/ai-oss/
project_page: /tools/ai-oss/
---

In the December 14, 2026 snapshot LangBot has 24,748 GitHub stars and 1,374 weekly downloads for the linked PyPI package. Multiply 24,748 divided by (24,748 + 1,374) by 100 and round to one decimal: 94.7. One side of the ratio is a cumulative count, the other is a week of downloads. It is not the fraction of stargazers who actually use the project.

One repository maps to at most one verified package. npm supplies the date range for its weekly count; the PyPI Stats value does not come with dates in the response the tool uses. Installs from a source checkout aren't represented in the package count, and repeated downloads aren't different people. If downloads are unmeasured, the score is unmeasured too.

For a maintenance check, open the repository and inspect issues that matter to you. The separate closure metric covers current status for issues opened in the past 90 UTC dates, not the time it takes to fix one.
