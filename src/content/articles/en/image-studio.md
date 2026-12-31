---
title: "A reference image changes what the model receives"
lang: en
date: 2026-12-31
permalink: /en/image-studio/
translation_key: image-studio-article
original_post: /zh/2026/12/31/image-studio/
project_page: /tools/image-studio/
---

A friend sent me a beach photo and asked me to put a red kite in the sky. I tried placing one by hand in an editor and spent ten minutes nudging the lighting so it matched. Then I gave up on manual compositing and tried asking an image model to do the edit instead.

The request is small: keep the scene, change one thing. The trouble is that "generate" and "edit" get treated as the same action. People drop a photo in, type a sentence, and expect the model to paint only the patch they pointed at. That is not what happens.

## Two buttons, two different requests

Image Studio exposes two actions: **Generate image** and **Edit image**. Under the hood they take different paths.

Generating starts from text alone. Prompt "a beach with a red kite overhead" and the model paints the whole frame from scratch. It has full compositional freedom — where the shoreline falls, how tight the crop is, all of it. Good when you have no starting material; useless when you already have a photo.

Editing wants a source image first. Add the original under **Reference images**, then describe the change. Now the payload is two pieces: text plus the pixels you supplied. The model works against the original, and my prompt reads "add a red kite in the sky, keep the shoreline and framing."

The gap sounds small and shows up immediately in the result. The first path gives you no guarantee of a particular beach. The second anchors the output to the shoreline you actually have.

![image-studio 运行画面](/img/articles/image-studio/screenshot.webp)

## Walking through the kite edit

Drop the photo into the reference area, type the prompt, click **Edit image**, wait. When the output comes back, the step I now treat as mandatory is a side-by-side check against the original.

What I look at is not the kite. It's the parts I explicitly asked to keep — shoreline, framing, whatever else I named. The model has no concept of "leave this alone." It redraws the whole image conditioned on your text and the reference, and during that redraw anything can drift. In practice some photos held their coastline; others came back with the shore subtly straightened or shifted a few pixels. That variance tracks the service and its model. Swap models and the result can be completely different.

## What the tool does, and what it doesn't

Image Studio runs no model itself. It builds the request — text plus reference images — sends it to the image service you pick, and authenticates with the API key you supply. From packaging the request through waiting on the response, the deciding factor is that service and its model.

This boundary matters. Some models edit locally; others repaint the entire frame. Same prompt, different provider, different picture. The tool is an entry point, not a guarantee.

It also means you are not getting Photoshop-style exact pixel replacement with undo. You are asking a model to interpret your intent and draw again. Treating the result as a deterministic operation is the usual source of disappointment.

## Three things to check before uploading

Reference images travel with the request to whichever service you chose. That is easy to forget when the photo belongs to someone else.

- Which models that service offers, and whether the one you picked can edit at all.
- How the call is billed, and whether an edit costs more than a plain generation.
- How uploaded images are handled — retained, deleted, used for training?

For client originals or anything with faces, confirm the service is appropriate for that file before you hit submit. The key is yours and the bill is yours; read the policy first.

## Next step

Use the right path: **Generate image** for a blank start, reference image plus **Edit image** for existing material. Prompts that name what to keep reduce the chance of drift but cannot remove it. Keep the side-by-side habit, retry when the output drifts, and fall back to manual retouching when it has to be exact.
