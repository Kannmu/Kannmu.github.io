---
title: "AI Model Scout: Compare writing, coding and API costs"
lang: en
date: 2026-12-31
permalink: /en/ai-model-scout/
translation_key: ai-model-scout-article
original_post: /zh/2026/12/31/ai-model-scout/
project_page: /tools/ai-model-scout/
---

When choosing a model, you can start with the kind of work it does well, then estimate what the same batch of tasks would cost on each one. AI Model Scout puts Arena’s writing and coding scores next to estimates based on API rates from Models.dev. The screenshot shows the default **Writing** view in Chinese. The cost column on the right uses the same input and output lengths for every row.

![AI Model Scout in the default Writing view, with the estimated cost per 100 tasks on the right](/img/articles/ai-model-scout/screenshot.webp)

## Set a coding score cutoff and compare costs

Open the project and click **Coding value** under **Compare models**. Set **Input per task (K tokens)** to 10 and **Output per task (K tokens)** to 2. Under **Coding score gap from #1**, select **Within 8 points**. These are the default settings. Tokens are chunks of text the model reads or writes. The fields count in thousands, so 10 means 10,000 input tokens per task and 2 means 2,000 output tokens. The table keeps configurations within eight points of the top coding score that also have a matched rate. It lists the lowest estimated cost for 100 tasks first.

The **Coding** score uses Arena’s Text Coding and WebDev leaderboards. The same model configuration, meaning the same model and reasoning effort, needs at least 100 votes on each board. The tool takes the configuration’s rank percentile, or its relative position, on each board and averages the two to get the coding score. **Writing** uses Arena’s creative writing rating, based on votes for answers such as stories or poems. If writing is your main task, click **Writing** to compare those ratings and check the cost in the same row. The models with similar scores on one ranking can be different from the ones with similar scores on the other.

<div data-article-experience></div>

## Work out the cost for GPT-6.3 Astra (Max)

In the December 30, 2026 pricing snapshot, the matched rate for GPT-6.3 Astra (Max) was $8 per million input tokens and $40 per million output tokens. Enter the configuration name in **Search models or makers**, then click the model name in the table to see its rates. With the default settings, 100 tasks use 1 million input tokens, which cost $8. The same 100 tasks produce 200,000 output tokens. At $40 per million, that also costs $8, giving a **Cost / 100 tasks** of $16. The output uses a fifth as many tokens as the input and costs five times as much per token, so the two charges are equal.

Leave the input at 10 and change **Output per task (K tokens)** from 2 to 4. Now 100 tasks produce 400,000 output tokens, and the output charge rises from $8 to $16. The total goes from $16 to $24 while the coding score stays the same. The separate fields let you account for differences in input and output rates like this one.

## Read rows with no price

The tool uses a price once it can match the model and reasoning effort to a configuration in Models.dev. If only the name matches, or there is no rate in the catalog, the cost is left blank and the configuration is skipped in **Coding value**. A model with a writing or coding score can still appear in the corresponding ranking. A blank cost means the rate needed for the estimate is missing, so the cost is unknown.

The estimate uses uncached text token rates. It leaves out subscriptions, cache discounts, batch API rates and any extra charges for images or tool calls. If you have a monthly plan, use the table to compare what the same tasks would cost at per-token rates. Check the terms of your plan for what you actually pay.

## Recalculate with your own tasks

Arena’s coding scores come from a fixed set of test prompts. When you ask a model to read thousands of lines of code, edit a repository and produce a patch, the token counts and the number of retries can differ a lot from the estimate. Pick three to five candidates by score gap and run a few of your own inputs through each. Record the input and output token counts and how often the first try passes. Enter the measured averages in thousands of tokens back into the two fields in **Coding value** and check whether the order changes. If you pay a different rate from the one shown in the model details, use your actual rate to calculate the cost of the batch.
