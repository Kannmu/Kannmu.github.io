---
title: "web-slop-index"
lang: "en"
date: "2026-12-31"
permalink: "/en/web-slop-index/"
translation_key: "web-slop-index"
original_post: "/zh/2026/12/31/web-slop-index/"
project_page: "/tools/web-slop-index/"
---

## What three word hits do to the Web Slop Index

I opened the readings table for the Web Slop Index and picked a row at random: Hacker News, the week starting January 6, 2025 (UTC). Index 326.5. The word count next to it is 25,153, with three matches. Three hits in roughly twenty-five thousand words is 1.19 per ten thousand. Divide by Hacker News' own 2022 baseline rate and multiply by 100, and you get 326.5. When the numerator is that small and the denominator that low, one stray hit doubles the reading. I treat this line as a rate meter for a fixed word list, not an AI detector.

![web-slop-index running](/img/articles/web-slop-index/screenshot.webp)

## What the index counts

It watches 21 exact word forms, strings, not meanings, matched whole-word and case-insensitively. It takes how often those forms appear per word in a sample, then compares that against the same source's rate in 2022. A reading of 200 means the forms show up twice as often as in the baseline period; 326.5 means more than three times.

Each source carries its own baseline for a reason. Hacker News comments and arXiv abstracts are different registers. Averaging the platforms together would let paper phrasing explain forum phrasing, which is exactly the wrong direction.

## Where a week's sample comes from

On the Hacker News side, the sampler picks four fixed hours in the week and takes up to 100 public comments from each. Four windows, not a continuous crawl. On the arXiv side, it takes up to 240 abstracts from submissions filed under `cs.CL` in that UTC week, cross-lists included.

Both sides use the same word forms and the same matching rules. The word "up to" matters: a quiet week yields a smaller sample, and a smaller sample lets a handful of hits lift the per-ten-thousand rate. The January 6 week is a case of exactly that: three matches across 25,153 words, an index of 326.5.

## The other metric, and the point on the curve

The table carries a second column: unseen word pairs. It counts adjacent pairs that never appear in a fixed late-2021 reference set for that source. In the same January week, 10,420 of 23,508 pair positions were unseen, 44.33%. This counts occurrences, not distinct pairs: the same pair three times counts three times. So it reads closer to "how fresh are these combinations" than "how many new collocations are there."

Look at the chart and the same week label shows 178.8, not 326.5. The curve pools four consecutive weeks before dividing: six matches over 91,884 words, which dilutes the luck of a three-hit week. The table answers "how was this week," the curve answers "roughly where is this month." Not a contradiction, just a different denominator. If a week is missing, the four-week value is absent entirely, a gap on the chart, not a zero.

## Where the numbers stop

Word choice follows topic. A week spent arguing about model writing will lift these forms without anything else changing. In the other direction, a single misclassified hit can push a low-volume week upward. These series tell you whether a fixed list of phrases is getting busier in a few sampled corpora. They say nothing about who wrote a given comment, and nothing about what share of the web is machine-written. Use them as a trend signal, not as proof.
