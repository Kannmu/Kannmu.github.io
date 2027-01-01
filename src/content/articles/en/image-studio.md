---
title: "Image Studio: generate an image or edit a reference photo"
lang: en
date: 2026-12-31
permalink: /en/image-studio/
translation_key: image-studio-article
original_post: /zh/2026/12/31/image-studio/
project_page: /tools/image-studio/
---

This article uses a red kite over a beach to show two ways to work in Image Studio. You can describe a scene and generate an image, or you can add a kite to an existing beach photo. In both cases, use **Prompt** to give the model written instructions. When you edit a photo, the model also receives the reference image.

## Choose a provider and model

At the top of the page, under **API provider**, choose **ZenMux + Gemini** or **GPT Image 2**. Enter the API key for that service, then select a model that supports what you want to do under **Model**. The browser stores your key locally and uses it to authenticate requests. For GPT Image 2, check that **GPT Image 2 Base URL** is set to the service's API root. If the list of models hasn't loaded, click **Refresh model list**. If the list stays empty, check the address and API key, then confirm that the service offers an image model.

![The provider selection, API key field, Model menu and Prompt field in Image Studio, shown in Chinese](/img/articles/image-studio/screenshot.webp)

## Generate a beach scene from text

Leave **Reference images** empty. Enter “a beach with a red kite overhead” in **Prompt**, then click **Generate image**. With no reference photo in the request, the model decides where to place the shoreline and how to frame the scene. If you have a photo whose framing you want to keep, use it as a reference in the next step.

## Add a red kite to the original photo

Drop the beach photo into **Reference images**, or select a file or paste an image there. Once the photo is attached, the same submit button changes to **Edit image**. Enter “Add a red kite in the sky and keep the shoreline and framing” in **Prompt**, then click **Edit image**. Image Studio sends the photo and instructions to your selected service, where the model processes them.

When the image is ready, look under **Latest result**. You can click **Download** and open the result next to the original. Check the kite's position, then follow the shoreline and look at the edges of the frame. If there's a rock in the lower right of the original, check that it's still in the same place. How much of the image changes depends on the provider and model. The shoreline can come back a little straighter or shifted by a few pixels even if the prompt asks to keep it.

With GPT Image 2, you can also click **Upload mask** under **Edit mask (optional)** after adding a reference image. Use the transparent part of a PNG mask to mark the region you want redrawn, such as the sky in this photo. The mask goes along with the edit request. The service and model still determine how the picture changes. If the rest of the picture has to stay exactly as it is, use a manual editor.

## Check the provider's rules before submitting a photo

Your reference images and mask go to the selected service with the request. Before sending a client's original or a photo with someone's face in it, check whether the service is suitable for the file and find out:

* Whether the model can edit images and which reference and mask settings it supports.
* How the service charges for generation and editing, and which account will be charged.
* How long the service keeps uploads and whether it uses them for training.

If the page reports a timeout, the service may still be processing the image. Give it a moment before deciding whether to submit the photo again.
