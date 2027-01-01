---
title: "The Web Slop Index: Weekly readings and four-week trends"
lang: "en"
date: "2026-12-31"
permalink: "/en/web-slop-index/"
translation_key: "web-slop-index"
original_post: "/zh/2026/12/31/web-slop-index/"
project_page: "/tools/web-slop-index/"
---

[The Web Slop Index](/tools/web-slop-index/) tracks how often a fixed list of English word forms appears in Hacker News comments and arXiv abstracts. This example uses Hacker News for the week starting January 6, 2025 (UTC). It shows how to calculate the **Marker index** and **Unseen word pairs**, then how to read the point for that date on the trend chart.

![The Chinese interface, with the latest four-week readings above the chart and the two metric controls below them](/img/articles/web-slop-index/screenshot.webp)

## Find the data for January 6, 2025

Under **Data and sources**, expand **Recent weekly readings** to see the latest few weeks. For this older example, open **JSON data** and search for `2025-01-06`. There is an entry for each source, so use the one under the source whose `id` is `hn`. You can also use **Download CSV** and find the same row by source and week start date.

The sample contains 398 comments, with 3 matches in 25,153 words. Divide 3 by 25,153 and multiply by 10,000 to get about 1.19 matches per 10,000 words. Next, divide the unrounded rate by Hacker News’s 2022 baseline of about 0.365 matches per 10,000 words and multiply by 100. The result is 326.5. An index of 200 means twice the baseline rate, and 326.5 means 3.265 times the baseline rate. With only three matches that week, one more match would raise the index by about a third if the word count stayed the same.

<div data-article-experience></div>

## The word list, samples and baseline

Under **How it’s measured**, expand **Tracked words** to see the 21 word forms. The count ignores case and matches whole words. A word in a comment discussing AI writing counts like any other match. Hacker News comments and arXiv abstracts use the same matching rules. Each source has its own baseline, calculated from its pooled 2022 counts, so the forum and the abstracts can each be compared with their own earlier language.

For Hacker News, the tool samples up to 100 public comments in each of four fixed one-hour UTC windows per week. For arXiv, it samples up to 240 abstracts from submissions in `cs.CL` during the UTC week, including submissions cross-listed in other categories. The number of texts and words can vary from week to week. With fewer words, a few matches can make a visible difference. A topic that happens to use words from the list can also raise the index. These counts cannot identify who wrote a comment or estimate how much of the web was written by AI.

## Calculate the share of unseen word pairs

**Unseen word pairs** uses the same weekly sample but looks at pairs of adjacent words. Each source has its own fixed reference sample from late 2021. If a pair is absent from that reference and occurs three times in the current sample, all three occurrences count. In the Hacker News sample for January 6, 10,420 of the 23,508 pair positions contain a pair absent from the reference. Divide 10,420 by 23,508 and convert to a percentage to get 44.33%. That is the share of pair occurrences missing from the reference.

## Find the same week on the trend chart

Go back to **Language trends**, select **Marker index** and **All**, and clear arXiv below the chart if you want to see Hacker News on its own. Hover over the week of January 6, 2025. The reading is 178.8. The chart adds up matches and words from the labeled week and the three preceding weeks before calculating the index against the same baseline. The totals here are 6 matches and 91,884 words. Pooling the weeks puts the three matches inside a larger sample, so the chart value is lower than the single-week reading of 326.5.

If you switch to **Unseen word pairs**, the chart also uses four weeks of counts to calculate the percentage. When any of the four weeks is missing, the chart leaves a gap for that source. To check the chart against the JSON data, look at `rolling` in the same entry. The top-level `index` and `unseen_rate` are for one week; the fields of the same name inside `rolling` give the chart values.
