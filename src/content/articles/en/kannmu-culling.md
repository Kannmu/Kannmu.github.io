---
title: "What a photo score can tell you about a burst"
lang: "en"
date: "2026-12-31"
permalink: "/en/kannmu-culling/"
translation_key: "kannmu-culling"
project_page: "/tools/kannmu-culling/"
original_post: "/zh/2026/12/31/kannmu-culling/"
---

Pick two near identical JPEGs from a burst and use **Add photos**. Once both scores are in, open each preview. A more flattering expression is a good reason to pick the lower ranked image: the number is an aesthetic score out of 100, not a separate check for expression or focus.

## What reaches the model

The browser applies the photo’s orientation and fits the full frame into a 192 × 192 pixel square. It pads the spare space instead of cropping or stretching. For a wide group photo that means the people at the edges stay in frame, but there may be too few pixels left to judge anyone’s eyes. The preview uses the original file, not that small model input.

If one photo never gets a score, look under the skipped files. The tool accepts JPEG, PNG and still WebP, up to 32 MiB and 50 million pixels per image, with neither side over 16,384 pixels.
