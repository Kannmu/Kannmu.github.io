---
title: "Choosing a crop for a photo of a stream"
lang: "en"
date: "2026-12-31"
permalink: "/en/livecrop/"
translation_key: "livecrop"
project_page: "/tools/livecrop/"
original_post: "/zh/2026/12/31/livecrop/"
---

Start with **Try this photo**. The sample shows water running between rocks in a green forest. Watch where the stream enters and leaves the frame as you click through the available results. If the near bank helps the eye follow the water, a tighter crop that cuts it away may be the wrong choice even if the tool ranks it first.

## What changes when you save

The search scores candidates from a small copy of the photo. Each candidate maps four points in the original to the corners of an output rectangle. That allows perspective changes as well as a plain crop. The preview is scaled for the screen, but **Save image** applies the chosen transformation to the original. For a batch, the ZIP includes `livecrop.json` with the selected source corners and output size for each exported image. It doesn’t include the source photos.
