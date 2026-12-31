---
title: "What the model picker means by cost per 100 tasks"
lang: en
date: 2026-12-31
permalink: /en/ai-model-scout/
translation_key: ai-model-scout-article
original_post: /zh/2026/12/31/ai-model-scout/
project_page: /tools/ai-model-scout/
---

Most model-picking arguments start with "this one is cheap." Once you actually write out the bill, the cheap option is rarely the one with the lowest listed rate. It is the one whose replies stay short and whose rate you can live with. AI Model Scout does one thing: given 100 tasks and a length for each input and output, it sorts models by estimated spend and shows you their writing or coding score alongside.

![ai-model-scout running](/img/articles/ai-model-scout/screenshot.webp)

## Enter the workload first, then the scores

The tool opens on the coding-value view. Two things matter: how many points below the coding leader you are willing to go, and how long each input and output is. The defaults are an eight-point gap, 10,000 input tokens, 2,000 output tokens, and 100 tasks. The table sorts by estimated cost, so the cheapest model that clears your score threshold sits at the top.

The coding score is not a vendor's own number. It pulls Arena's text coding and web development boards, requires the same configuration (model plus reasoning effort) to hold at least 100 votes on both, then averages the rank percentile from each board. Writing is separate: it uses Arena's creative writing rating, which comes from reader votes on stories and poems. The two never get mixed.

Switch between the two views and the candidate lists barely overlap. The models clustered near the top of the writing board are almost a different set from those near the top of coding. I had assumed a couple of mid-range models were solid at both; in the table they trailed by two or three points on coding while costing visibly more.

## Output tokens cost more per token

Take the December 30, 2026 rate snapshot. The matched configuration for GPT-6.3 Astra (Max) is $8 per million input tokens and $40 per million output tokens. On the defaults: 100 tasks times 10,000 input tokens is 1 million input tokens, so $8. 100 tasks times 2,000 output tokens is 0.2 million output tokens, which at $40 per million is another $8. Output volume is one fifth of input volume, yet both sides cost the same. The estimate lands at $16.

That is why output length is the parameter that moves the estimate most. Doubling output from 2,000 to 4,000 tokens leaves the coding score untouched and adds $8. It is also why the tool keeps separate input and output fields instead of asking for an average length.

## A missing rate is not a free model

A rate only gets joined when Models.dev lists that model and the reasoning effort matches the published configuration. If the model name matches but the effort does not, or there is simply no entry, the tool does not guess. That configuration drops out of the value comparison. A model can still appear on the score board with no price, and no price does not mean zero cost; it means there is no row to calculate from.

The numbers in the table are uncached text-token rates. They exclude subscriptions, cache discounts, batch endpoints, and any extra billing for images or tool calls. If you are on a monthly plan, the ranking tells you what the model would cost at metered rates, not what your actual bill was this month.

## What to test after reading the table

Benchmark prompts and your own work always diverge. Arena's coding board measures answers to fixed prompts. When you ask a model to edit a whole repository, read a few thousand lines, and produce a patch, output length and retry counts can drift far from the estimate. A reasonable sequence: pick three to five candidates from the table, run a few of your own real inputs through each, record actual input and output lengths plus the pass rate, then recalculate with the real rates.

The two length fields exist for that loop. Drop in your measured averages and see whether the ranking changes places.
