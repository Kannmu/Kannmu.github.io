---
layout: page
title: 'GenPlant: Grow a 3D plant from a number'
description: Generate and explore reproducible 3D plants in the browser with a seed and Three.js.
lang: en
translation_key: genplant-note
original_post: /2025/10/26/GenPlant/
date: 2025-10-26
permalink: /en/genplant/
ads: false
---

{% include site-content/note-original.md %}

GenPlant grows 3D plants in your browser. A seed is a number that sets the outcome: reuse the same seed to grow the same plant. The generator models plant growth, the controls adjust its shape, and Three.js renders the result live. Generation doesn't require a server.

[Open GenPlant]({{ '/tools/genplant/' | relative_url }}) · [View the source](https://github.com/Kannmu/GenPlant)

![The GenPlant browser interface]({{ '/img/Tch/GenPlant/Main%20Page.png' | relative_url }}){: loading="lazy" decoding="async"}

## Grow a plant

1. Enter a number and choose **Generate Plant**, or choose **Random Plant**.
2. Drag to rotate and scroll to zoom. Choose **Reset Camera** to reset the view.

![Nine randomly generated plants]({{ '/img/Tch/GenPlant/9%20random%20samples.png' | relative_url }}){: loading="lazy" decoding="async"}

## How it works

The controls pass settings to the generator, which builds the plant’s structure, geometry, and materials. The renderer uses Three.js and WebGL to draw the model on a canvas. The source uses JavaScript modules and loads Three.js from `esm.sh`. To preview the source locally, serve it from a local HTTP server.

![Plants generated from seeds 2025, 1314, 42, and 999]({{ '/img/Tch/GenPlant/Results%20from%20Seed%202025,%201314,%2042%20and%20999.png' | relative_url }}){: loading="lazy" decoding="async"}
