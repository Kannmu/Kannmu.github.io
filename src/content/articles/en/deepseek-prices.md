---
title: "DeepSeek V4.1 Flash 1017: Estimating API costs with cached input"
lang: "en"
date: "2026-12-31"
permalink: "/en/2026/12/31/deepseek-prices/"
translation_key: "deepseek-prices"
project_page: "/tools/deepseek-prices/"
original_post: "/zh/2026/12/31/deepseek-prices/"
---

The [DeepSeek V4.1 Flash 1017 price comparison](/tools/deepseek-prices/) uses three rates to estimate the cost of a request: ordinary input, cached input, and output. This example uses the OpenRouter Ambient FP4 live route from the December 30, 2026 price snapshot. Keep the input and output volumes fixed and change the cache hit rate to see how the estimate for that route changes.

![The Chinese API price table shows the Ambient rates and an estimate of $0.1075](/img/articles/deepseek-prices/screenshot.webp)

The screenshot shows the December 31 snapshot in Chinese. Use it to locate the controls and the Ambient row. The three rates for this route match the example below.

## Change the cache hit rate from 0% to 50%

Under **API prices**, select OpenRouter for **Platform**, USD for **Currency**, **Off-peak** for **Rate period**, and **Live** for **Request type**. Find Ambient in the table with `ambient/fp4` under the name. If it is outside the first few rows, click **Show all routes**. The example rates per million tokens are $0.045 for ordinary input, $0.0025 for cached input, and $0.25 for output. The ordinary input rate is 18 times the cached input rate.

Suppose one request uses 1 million input tokens and 250,000 output tokens. The volume fields use millions, so enter `1` in **Input (M)** and `0.25` in **Output (M)**. Enter `0` in **Cache hit (%)** first. All input is charged at the ordinary rate:

* Input: 1 × $0.045 = $0.045.
* Output: 0.25 × $0.25 = $0.0625.
* Total: $0.1075.

Now set **Cache hit (%)** to `50` and leave the other values as they are. Of the million input tokens, 500,000 are charged at the cached rate and 500,000 at the ordinary rate:

* Input: 0.5 × $0.045 + 0.5 × $0.0025 = $0.02375.
* Output stays at $0.0625.
* Total: $0.08625.

Check both totals in the **Estimate** column of the Ambient row. Going from 0% to 50% saves $0.02125. At 50%, output makes up more than 60% of the total. Increasing the hit rate only lowers the input charge. You still pay for all the tokens the model generates.

To estimate a cache hit rate, look at how much text repeats at the start of requests. That could include a system prompt, a long document placed first, or reused conversation history. The percentage is the share of input tokens billed at the cached rate. The request still has a million input tokens. To see what you would save by generating less text, change **Output (M)** in a separate comparison and keep the hit rate fixed.

<div data-article-experience></div>

## Compare rates under the same request conditions

Rates can vary by platform, route, and model version even when the model name looks the same. The comparison uses prices verified for release 1017. Keep the token volumes, currency, and request type the same across routes, and choose the rate period that applies when the request runs. Some sources publish a range. The tool calculates both ends of the estimate and sorts by the upper end. Open the route's price source to check which rate applies.

**Batch** jobs run asynchronously and have their own prices. Set **Request type** to **Batch** to compare those routes. The **Subscriptions** table shows regular monthly fees and included allowances, some of which are shared across models or tasks. The tool keeps renewal fees separate from prices per million tokens. USD and CNY quotes stay in the currencies in which providers publish them, with no exchange-rate conversion.

The calculator uses the price snapshot dated at the top of the page. You can change the token volumes and cache hit rate there. If a route's rates have changed, click its name in the table to check the source, then use the new rates in the same calculation.
