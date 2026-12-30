---
title: "Why your ZenMux account can show credit and little rolling quota"
lang: en
date: 2026-12-31
permalink: /en/zenmux-balance/
translation_key: zenmux-balance-article
original_post: /zh/2026/12/31/zenmux-balance/
project_page: /tools/zenmux-balance/
---

A batch job is about to start, but the only number you’ve checked is the pay-as-you-go balance. Open **Overview** with your management key and look for **Rolling 5-hour quota** and **Rolling 7-day quota**. If ZenMux supplies those windows, read **Flows left** and the displayed reset times. The pay-as-you-go card is a separate dollar balance. The monthly subscription card lists limits, not remaining flows for either rolling window.

## Trace the spend, or look up a single call

For an account-wide change, open **Analytics** and compare the model rankings under **Cost** and **Tokens**. Those views answer different questions: a model can move down the ranking when you count tokens instead of dollars. Switch **Daily** or **Weekly** to change how the usage trend is grouped.

If you already have the ID of the slow call, try **Request lookup** instead. Enter the ordinary ZenMux API key and the **Request ID**, then select **Look up**. A returned record shows total generation time and time to first byte in milliseconds, along with the usage returned by ZenMux. The browser stores both the management and ordinary keys, so clear the site’s stored data after using a shared device.
