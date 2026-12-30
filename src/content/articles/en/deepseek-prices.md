---
title: "What a cache hit changes in a token bill"
lang: "en"
date: "2026-12-31"
permalink: "/en/deepseek-prices/"
translation_key: "deepseek-prices"
project_page: "/tools/deepseek-prices/"
original_post: "/zh/2026/12/31/deepseek-prices/"
---

With a million input tokens and 250,000 output tokens, how much is a 50% cache hit worth? Take the Ambient FP4 live route on OpenRouter from the December 30, 2026 snapshot. In USD per million tokens it lists $0.045 for ordinary input, $0.0025 for cached input and $0.25 for output.

At zero cache hits the estimate is $0.1075: $0.045 for input and $0.0625 for output. Set **Input (M)** to `1`, **Output (M)** to `0.25` and **Cache hit (%)** to `50`. At those rates the estimate becomes $0.08625 before display rounding. Only half a million tokens move to the cheaper input rate. The output still costs $0.0625.

## Keep the route fixed when you compare

Those numbers use the same route and the same rate card. A provider can offer multiple routes, and a schedule can change which rates apply. Match the model version, currency and request type when you repeat the comparison. A monthly plan with shared credits is a different purchase, not another row in this calculation.
