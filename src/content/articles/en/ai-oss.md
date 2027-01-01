---
title: "AI OSS Reality Check: Compare stars, weekly downloads and issue closure"
lang: en
date: 2026-12-31
permalink: /en/ai-oss/
translation_key: ai-oss-article
original_post: /zh/2026/12/31/ai-oss/
project_page: /tools/ai-oss/
---

When looking at an open source project, it helps to see the GitHub star count alongside the package download count. AI OSS Reality Check shows both numbers and uses them to calculate a **Gap score** from 0 to 100. The LangBot example shows where to find those two counts and how to read the other numbers for a repository.

## Look up LangBot

Open the project, leave **All projects** and **All signals** selected, and type `LangBot` into **Find a repo or package**. Click `langbot-app/LangBot` in the **Project leaderboard** or select its dot on the chart to see its numbers in **Project details**. In the December 14, 2026 snapshot, the repository had 24,748 GitHub stars and its linked PyPI package, `langbot`, had 1,374 weekly downloads.

To calculate the score, divide stars by the sum of stars and weekly downloads, multiply by 100, and round to one decimal place. For LangBot, 24,748 ÷ (24,748 + 1,374) × 100 ≈ 94.7. The page labels scores of 25 or lower **Hidden gems** and scores of 75 or higher **Star-heavy**. LangBot falls in the latter group: its star count is more than ten times its weekly download count. The score describes the ratio of those two counts. A mature tool can have many stars and few recent downloads. A new package might get downloads before it has time to collect stars. The score alone cannot tell you how good the project is.

For other projects, first check whether **Weekly downloads** has a number. When downloads could not be measured, both the count and the score appear as a dash. Only a confirmed zero goes into the calculation as 0. **90-day issue closure** is a separate measure: it counts what share of issues opened over the latest 90 UTC dates were closed at the time of collection. Pull requests are excluded. This tells you the status at collection time and leaves open the question of how long a particular issue took to resolve. The screenshot below shows a dash for LangBot’s issue closure rate because the issue data was unavailable.

![The December 14, 2026 scatter plot and LangBot details in Chinese, with 24,748 stars and 1,374 weekly downloads](/img/articles/ai-oss/screenshot.webp)

<div data-article-experience></div>

## What the download count covers

Each repository is linked to at most one verified npm or PyPI package. If a project publishes to both or distributes through other channels, the score still uses only the selected package. The npm count comes with the start and end dates of the reporting week. The weekly value the tool reads from PyPI Stats has no date fields. When comparing packages across the two registries, check the package source in **Project details** and see whether the download period is shown.

The GitHub count is the total number of stars at collection time. Downloads cover one week. The counts cover different periods, so a score of 94.7 cannot tell you what share of people who starred LangBot use it. Installing from a source checkout leaves no record in the package download count. Repeat installs by the same person or downloads on every CI build count as separate events. The download total measures those events and cannot be used to count people.

## Check the repository before adding a dependency

The list comes from GitHub Trending, AI topic searches and a standing watchlist. It leans toward recently active AI projects and covers a small part of open source. Before adding one of these projects as a dependency, click **GitHub** in **Project details** to check the release notes and recent commits. If you are concerned about a specific bug, open its issue and read the discussion to see how it was handled.
