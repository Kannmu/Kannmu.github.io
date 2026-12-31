---
title: "A gap score of 94.7 is about the ratio, not project quality"
lang: en
date: 2026-12-31
permalink: /en/ai-oss/
translation_key: ai-oss-article
original_post: /zh/2026/12/31/ai-oss/
project_page: /tools/ai-oss/
---

Someone drops a GitHub link to LangBot into a chat with a one-liner: "this looks popular, should we wire it into our bot?" You open the page and it has twenty-four thousand stars. That looks like half the internet already depends on it. But before adding a dependency, I usually ask a second question: aside from the people who clicked the star button, how many are actually installing and running it?

The star-to-download gap score exists for that question. It puts stars next to weekly package downloads and produces one number between 0 and 100.

## A worked number

Using the December 14, 2026 snapshot, LangBot has 24,748 GitHub stars and its linked PyPI package records 1,374 weekly downloads. The math is plain: stars divided by stars plus weekly downloads, times 100, rounded to one decimal. 24,748 ÷ (24,748 + 1,374) ≈ 94.7.

That sits at the top of the scale. The tool labels ranges: 25 and below counts as a hidden gem, 75 and above is star-heavy. A 94.7 clearly falls in the second bucket — stars outnumber a week of downloads by more than ten to one.

The score says nothing about whether a project is good. It describes the size ratio of two counts. A mature tool might have everyone bookmark it and never need to download it again; a library that shipped last week hasn't had time to collect stars. Both cases can score against intuition. So treat a high number as a lead, not a verdict.

## Reading it in practice

Search for a repository or a package name and the row shows both raw counts next to each other. I usually go through them in this order.

Start with the two numbers themselves. 24,748 against 1,374 tells you immediately that historical attention and current usage are an order of magnitude apart. The score just compresses that gap into something you can scan.

Next, check whether downloads were measured at all. A blank download column and a download count of zero are different things. When nothing was measured, the tool leaves the score empty instead of filling in zero; only a confirmed zero goes into the ratio.

Then, if it matters, open the repository. There is a separate issue-closure rate on the page: of issues opened across the most recent 90 UTC dates, how many are closed at collection time. Pull requests don't count. It reflects present status, not how long it takes to fix one issue. If you care about a specific bug, click into that issue and read the thread.

![ai-oss 运行画面](/img/articles/ai-oss/screenshot.webp)

## The trade-offs baked in

A few limits in this metric are deliberate. Knowing them tells you when to lean on the score and when to ignore it.

First, each repository maps to at most one verified package. A project may publish to npm and PyPI, or ship through other channels, but the tool picks a single confirmed package. That keeps the score stable and comparable; the cost is that other install paths are invisible.

Second, the numerator and denominator sit on different time scales. Stars accumulate from the day the repo was created; downloads cover the last week only. So 94.7 does not mean "6% of stargazers use it." It is a ratio of two statistics. The mix is intentional here: one grows slowly, one moves quickly, and when the ratio shifts it tells you the shape of attention is changing.

Third, npm and PyPI are not measured the same way. npm reports a weekly window with explicit start and end dates; the weekly value from PyPI Stats arrives without dates in the response the tool reads. Keep that in mind when comparing across ecosystems.

Two kinds of noise never go away. Installs from a source checkout don't show up in package downloads at all, and a single person installing repeatedly — or CI pulling the package on every build — inflates the download side. The count approximates install events, not people.

## Where it stops

Repositories don't arrive from nowhere. The list comes from GitHub Trending, AI topic searches, and a standing watchlist, which means it skews toward projects that are recently active and tagged with AI. It is not a survey of open source at large.

If you want a score that replaces manual investigation, this isn't it. What it can do is surface the two awkward cases: plenty of stars and little use, or obscure and steadily downloaded. The rest of the checking is on you — read the open issues, skim the release notes, look at the date of the last commit. The score points; you decide.
