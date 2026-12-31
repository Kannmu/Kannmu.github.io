---
title: "An image route can accept pictures without returning text"
lang: en
date: 2026-12-31
permalink: /en/ai-modality-map/
translation_key: ai-modality-map-article
original_post: /zh/2026/12/31/ai-modality-map/
project_page: /tools/ai-modality-map/
---

Last week I tried swapping models for a small screenshot question-answering tool. The requirement was plain: send a picture, get a paragraph back. I filtered OpenRouter's model list for "supports images," picked a few candidates, and the first one failed on the response. It came back with an image, not text. The keys were fine, the payload was fine. I had simply read "accepts images" as "answers in words."

The modality map exists for exactly that mistake. It doesn't guess at capability. It takes what each route in OpenRouter's catalog declares about its input and output modalities, and lets you filter the two directions separately.

## Walking through a route that fails the second test

Open the map and search for `black-forest-labs/flux-3-1-image`. In the catalog snapshot from December 30, 2026 UTC, this route takes image and text input and lists only image output.

Now do the filtering twice:

- Input modality set to image, output modality set to image: the route shows up.
- Change the output to text: it disappears.

That matches what actually happened. For a tool that writes captions for screenshots, the route fails the second condition and no price makes it usable. Flip the task to image-to-image and it becomes a valid candidate.

![ai-modality-map running view](/img/articles/ai-modality-map/screenshot.webp)

## Two filters, two ways to misread them

It looks like two dropdowns and nothing else, but there are a couple of spots where the numbers mislead.

First, the output bars count each modality separately. A route that declares both image and text output appears once in each bar, so the bars add up to more than the number of routes. That isn't duplicate data. It's the same row answering two different questions: how many routes can emit an image, and how many can emit text. If you want a candidate count, look at the rows left in the table.

Second, one row is one route, named down to the model string, not a whole model family. Two routes from the same vendor under the same family name can differ in parameters and limits. I copy the exact route name into the search box rather than assuming a sibling route inherits the same capabilities.

## Tool calling and fixed reply shapes are separate columns

Matching modalities only means the request and response shapes line up. It says nothing about whether the interface is enough for your code. If you need the model to call tools, read the `tools` column. If you need it to return strict JSON Schema, read `structured_outputs`.

The `flux` route above lists neither. Pay attention to the wording here: "not listed" means the catalog doesn't declare the parameter, not that someone sent a request and watched it fail. A blank could mean the vendor didn't fill it in, or that the feature genuinely isn't there. The right move is to test, not to conclude.

## The map won't send the request for you

A few steps before integration are still yours. The catalog carries a context limit and an expiry date for each route, and both are worth a glance — expiry especially, since a route that works today can be gone next month.

Then send one small real request in the exact format you plan to ship, and check that the response matches what your parsing code expects. The map doesn't fire inference requests. It just turns static declarations from the catalog into something you can filter. The gap between declaration and behavior is closed by one actual call.

So my order is: use the map to cut dozens of candidates down to three or four, check tool calling and structured outputs per row, then send each a minimal request. The map earns its keep by kicking out the obviously wrong options before you open the editor.
