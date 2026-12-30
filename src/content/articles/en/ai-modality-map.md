---
title: "An image route can accept pictures without returning text"
lang: en
date: 2026-12-31
permalink: /en/ai-modality-map/
translation_key: ai-modality-map-article
original_post: /zh/2026/12/31/ai-modality-map/
project_page: /tools/ai-modality-map/
---

Suppose your app uploads a screenshot and expects a text description. Checking that a route takes images is only half the job. In the December 30, 2026 UTC catalog snapshot, `black-forest-labs/flux-3-1-image` has image and text inputs, but its only listed output is image. It appears when you filter for image in and image out, and drops out when you change the output to text.

## Check the response contract on the exact route

The map reads OpenRouter’s all-output catalog. It doesn’t group routes by model family. The tool calling flag comes from `tools`; the JSON Schema flag comes from `structured_outputs`. Neither parameter is listed for this example. If your code expects both a tool call and a specific response shape, check both declarations rather than inferring them from the input or output labels.

For a shortlist, check the exact routes that survive the filters and send a small request using the format you plan to deploy. Catalog descriptions, context limits and expiry dates are useful for choosing what to test. The map doesn’t run those requests.
