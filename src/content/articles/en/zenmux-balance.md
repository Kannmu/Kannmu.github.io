---
title: "ZenMux: Check rolling quotas, model usage, and individual requests"
lang: en
date: 2026-12-31
permalink: /en/zenmux-balance/
translation_key: zenmux-balance-article
original_post: /zh/2026/12/31/zenmux-balance/
project_page: /tools/zenmux-balance/
---

The ZenMux Balance & Model Usage Monitor shows how many flows you have left before you start a batch. If usage rises, you can look up the cost and token count for each model. If you already have the ID of a slow request, you can check its timing on the same page.

Paste your management key into **ZenMux Management API key**. The page loads your account data automatically. The screenshot below shows where to enter the key in the Chinese interface before any account data has loaded. Once the data loads, **Overview**, **Analytics**, and **Request lookup** appear.

![The management API key field in the Chinese ZenMux dashboard](/img/articles/zenmux-balance/screenshot.webp)

## Check the rolling quotas in Overview

In **Overview**, find **Rolling 5-hour quota** and **Rolling 7-day quota**. ZenMux measures subscription usage in flows. Before starting a batch, check **Flows left** on both cards. Each card shows when the quota resets under **Resets at**.

A rolling window counts usage over the last five hours or seven days. As time passes, older usage drops out of the window. Calls from seven hours ago have already dropped out of the five-hour window and are still counted in the seven-day window. The five-hour window can have room again while the seven-day quota is still tight. Click **Refresh** when you want to check the numbers again.

**Pay-as-you-go balance** shows the credit in that account in dollars. **Monthly subscription quota** lists the plan’s monthly limits for flows and spending. To see how many flows are available for a batch now, use the rolling quota cards. If the page has no data for a window, it leaves out that card. The dollar balance cannot tell you how many flows are left in that window.

## Compare model usage by cost and tokens

In **Analytics**, choose **Cost** above **Top models by usage** to see what each model cost in dollars, then switch to **Tokens** to see how many tokens each model processed. Tokens are the units a model uses to count pieces of text. The models can rank differently in the two views. A low-cost model that receives long inputs may be near the top by tokens. A more expensive model may rank high by cost even if it gets fewer calls.

To see when usage started to rise, select **Daily** above **Usage over time** and look for the day when it changed. Use **Weekly** to compare totals across several weeks.

## Look up one call by request ID

After the account data loads, open **Request lookup**. Enter a regular ZenMux API key in **ZenMux API key**, fill in the **Request ID** for the call, and click **Look up**. The **ZenMux Management API key** field above the tabs is still used to read the account data.

If ZenMux returns a record, the page shows **Total time / first byte** and **Request usage**. The two times are in milliseconds: the first is the time for the whole request, and the second is the wait for the first byte. If the first byte arrives quickly and the total time is long, most of the time may have gone into generating the rest of the response. If both times are long, check for upstream queueing or network delays. The two timings can help narrow down the cause.

The browser saves both keys so they are available the next time you open the page. If you used a shared or borrowed computer, clear the site’s stored data when you finish.
