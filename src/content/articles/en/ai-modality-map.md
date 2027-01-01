---
title: "AI Model Modality Map: Filter OpenRouter routes by input and output"
lang: en
date: 2026-12-31
permalink: /en/ai-modality-map/
translation_key: ai-modality-map-article
original_post: /zh/2026/12/31/ai-modality-map/
project_page: /tools/ai-modality-map/
---

To write a caption for a screenshot, you need a model that accepts an image and returns text. The AI Model Modality Map lists inputs and outputs separately for each route in the OpenRouter catalog, so you can filter for both. A modality is a type of data, such as an image or text.

## Try image output and text output on the same route

Open the project and enter `black-forest-labs/flux-3-1-image` in **Search table** under **OpenRouter model routes**. In the December 30, 2026 UTC snapshot, this route lists image and text as inputs. Its only listed output is image. Leave the search term in place and try these two settings:

* Set both **Inputs** and **Outputs** to **Image**. The row stays in the table, so you can keep the route as a candidate for generating an image from another image.
* Keep **Inputs** on **Image** and change **Outputs** to **Text**. The row disappears, so you can set this route aside when choosing a model for screenshot captions.

The screenshot below shows where to find the search box and the two dropdowns in the Chinese interface. The filters are still at their default settings.

![The output chart and the filters above the model routes table](/img/articles/ai-modality-map/screenshot.webp)

<div data-article-experience></div>

## Count the routes that match your filters

The chart above the table counts each output type across the whole snapshot. A route that lists both image and text counts once in each bar. To see how many routes meet your current filters, read the row count above the table.

Each row has one exact route name. Routes from the same vendor and model family can have different parameters and limits. If you already know which route to check, paste its full name into the search box as in the example.

## Check tool calling and response format

Once the input and output types match, check the parameters your code needs. If the model needs to call a tool, look for a declaration of `tools` in **Tool calling**. If your code expects a reply that follows a specific JSON Schema, look for **JSON Schema** under **Structured parameters**. That entry stands for `structured_outputs`. The column can also show **Response format**, which stands for the separate `response_format` parameter.

Both columns show **Not listed** for the `flux` route above. The catalog has no declaration for those parameters on that route. The provider may have left them out, or the route may lack those features. The page shows what the catalog says and sends no inference requests.

Once you have three or four candidates, check **Context (tokens)** and **Listed expiry** for each one. Open its listing to check the current details and whether an expiry date is still listed. Then send a small request in the format you plan to use and check that your code can read the type and fields it gets back.
