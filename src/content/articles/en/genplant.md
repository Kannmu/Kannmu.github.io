---
title: 'GenPlant: Grow a 3D plant from a number'
description: Generate and explore reproducible 3D plants in the browser with a seed and Three.js.
lang: en
translation_key: genplant-note
original_post: /zh/2025/10/26/GenPlant/
date: '2025-10-26'
permalink: /en/genplant/
ads: false
---

GenPlant grows 3D plants in your browser. A seed is a number that sets the outcome: reuse the same seed to grow the same plant. The generator models plant growth, the controls adjust its shape, and Three.js renders the result live. Generation doesn't require a server.

[Open GenPlant](/tools/genplant/) · [View the source](https://github.com/Kannmu/GenPlant)

<img src="/img/Tch/GenPlant/genplant-interface.webp" alt="The GenPlant browser interface" width="1600" height="1221" loading="lazy" decoding="async" />

## Grow a plant

1. Enter a number and choose **Generate Plant**, or choose **Random Plant**.
2. Drag to rotate and scroll to zoom. Choose **Reset Camera** to reset the view.

<img src="/img/Tch/GenPlant/random-plants.webp" alt="Nine randomly generated plants" width="1600" height="1600" loading="lazy" decoding="async" />

## How it works

The controls pass settings to the generator, which builds the plant’s structure, geometry, and materials. The renderer uses Three.js and WebGL to draw the model on a canvas. The source uses JavaScript modules and loads Three.js from `esm.sh`. To preview the source locally, serve it from a local HTTP server.

<img src="/img/Tch/GenPlant/seed-results.webp" alt="Plants generated from seeds 2025, 1314, 42, and 999" width="1600" height="1600" loading="lazy" decoding="async" />
