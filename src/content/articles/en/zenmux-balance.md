---
title: "Why your ZenMux account can show credit and little rolling quota"
lang: en
date: 2026-12-31
permalink: /en/zenmux-balance/
translation_key: zenmux-balance-article
original_post: /zh/2026/12/31/zenmux-balance/
project_page: /tools/zenmux-balance/
---

Last week I kicked off a batch job after checking exactly one number: the pay-as-you-go balance. It showed plenty of credit. A few minutes in, requests started failing on rate limits. The money was fine; what ran out was the Flow allowance inside the rolling five-hour window. Those are two separate ledgers, and I had been reading only one of them.

The zenmux-balance page puts three views side by side: rolling quotas, usage analytics, and a lookup for a single request. Here is the order I actually work through them.

![zenmux-balance running](/img/articles/zenmux-balance/screenshot.webp)

## Credit, rolling quota, and plan limits answer different questions

Open **Overview** and find **Rolling 5-hour quota** and **Rolling 7-day quota**. These answer "how many more calls can I make in the next few hours" — read **Flows left** and the reset time shown on each card.

A rolling window does not clear at a fixed hour. Old usage drops out gradually as time moves forward, which is why the five-hour and seven-day numbers can disagree sharply: a burst from seven hours ago has already slid out of the short window but still counts against the week. It also explains why waiting a little sometimes changes nothing.

Keep the other two cards separate. The pay-as-you-go balance is a separate dollar figure. The monthly subscription card lists plan limits, not what remains of this month. For deciding whether a batch can start, the number that matters is the remaining count on the rolling cards.

One caveat: those cards only render when ZenMux returns the window data. If they are missing, the API did not supply those fields — the page is not dropping them. In that case you cannot infer Flow counts from the dollar balance.

## Who is spending, read two ways

Once a batch is throttled, I want to know which step ate the quota. Switch to **Analytics** and flip between **Cost** and **Tokens**. The leaders are often different models: a cheap model fed long contexts climbs the token ranking, while an expensive one called rarely only shows up on cost. The trend chart groups by day or by week. Near a limit I read daily, which makes a runaway script obvious; for the long view weekly is clearer.

## One slow call, looked up by ID

If you have narrowed things to a single request and have its ID, **Request lookup** beats reading charts. It takes the ordinary ZenMux API key, not the management key — the management key is for Overview and Analytics. Enter the **Request ID** and press **Look up**. A returned record includes total generation time and time to first byte, both in milliseconds, plus the usage ZenMux recorded for that call. Small time to first byte with a large total usually means a long streamed generation; large values on both point at upstream queueing or the network.

Both keys you enter are saved in this browser so you do not retype them. On a shared or borrowed machine, clear the site's stored data before you leave.

## Where it stops

The tool only reorganizes what the ZenMux API returns. When a window is missing it will not guess or estimate your allowance. The real choice is yours: check the rolling cards before starting a batch, not just the balance.
