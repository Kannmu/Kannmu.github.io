---
title: "What a cache hit changes in a token bill"
lang: "en"
date: "2026-12-31"
permalink: "/en/2026/12/31/deepseek-prices/"
translation_key: "deepseek-prices"
project_page: "/tools/deepseek-prices/"
original_post: "/zh/2026/12/31/deepseek-prices/"
---

A mistake I keep making: I look at the "price per million tokens" line and assume that's my bill.

Once something is actually running, input isn't one price. The same model charges one rate for ordinary input, another for input that hits the cache — and the gap isn't a rounding difference. Output is a third rate on top. I built a small calculator for this because the math is too simple to memorize and too easy to get half wrong.

![deepseek-prices in use](/img/articles/deepseek-prices/screenshot.webp)

## Walk through one route

Pick a route from the table first. I'll use the OpenRouter Ambient FP4 live route from the December 30, 2026 snapshot, in USD.

Per million tokens it lists $0.045 for ordinary input, $0.0025 for cached input and $0.25 for output. Note the extra zero on the cached rate — it's eighteen times cheaper.

Now a realistic estimate. Say one request carries a million input tokens and 250,000 output tokens (Input = 1, Output = 0.25).

With a 0% cache hit:

- input 1 × $0.045 = $0.045
- output 0.25 × $0.25 = $0.0625
- total $0.1075

Set the hit rate to 50%. Half the input is billed at the cached rate, the rest at the ordinary rate.

- input 0.5 × $0.045 + 0.5 × $0.0025 = $0.02375
- output unchanged at $0.0625
- total $0.08625

The difference is $0.02125. Output is more than sixty percent of the bill here, so caching saves less than the headline rate suggests. When output volume dominates, no hit rate pulls the total down much. You only see that after running the numbers once.

## A hit rate only splits input

This is the one thing the tool gets misread on. The cache hit percentage changes how input is divided between two rates. It doesn't reduce token count, and it doesn't touch output. Same request, 0% vs 50%, identical output cost.

So saving money means separating two questions: how much of your input is a repeated prefix — system prompt, long document, conversation history — that can hit; and how much output you actually need the model to generate. Caching helps the first. Fewer tokens helps the second.

## Line up the conditions before you compare

The same model name can carry different rates across platforms, routes and versions. The table only lists routes verified for the 1017 version. Where a price range shows up, which tier applies depends on the request window.

A few things never enter this token bill:

- Batch jobs run asynchronously and are priced separately. Don't mix them with live requests.
- A monthly subscription is a different purchase with shared credits. The renewal fee isn't a per-token unit price.
- Don't switch currency mid-comparison. Exchange rates will warp the difference.

The order matters: fix the route and version, fix the currency and request type, and only then move the variables. Do it backwards and the difference you get means nothing.

## What it doesn't do

No currency conversion, no live price feed, no verdict on who's cheaper. When the snapshot goes stale, edit the numbers — you know your rates better than I do. It does exactly one thing: split a known rate card into input, output and cache, so you can see what caching is actually worth on your traffic.