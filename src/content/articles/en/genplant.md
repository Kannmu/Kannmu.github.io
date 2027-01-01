---
title: What a plant seed saves in GenPlant
description: See what a plant seed, a saved template and a GLB file each preserve.
lang: en
translation_key: genplant-note
original_post: /zh/2025/10/26/GenPlant/
date: '2025-10-26'
permalink: /en/genplant/
ads: false
project_page: /tools/genplant/
---

In **Create**, pick **Cloud Crown**. Push the **Posture** slider, then rotate to a side view and watch the silhouette change. Now switch the light. Nothing about the shape moved, yet the bright side of the tree has. Those two actions touch two different layers, and that difference is the whole reason saving a plant in GenPlant needs three separate ideas.

<img src="/img/articles/GenPlant/screenshot.webp" alt="GenPlant workspace" loading="lazy">

## A slider changes one layer, the scene changes another

Cloud Crown is a stylised form, not a scan of a real tree. The generator builds the model in the browser from seed data plus shape settings, and Three.js draws the result. Posture and similar sliders feed into the generator: they live on the seed side. Light and wind belong to the scene. The same seed under different lighting can read as a different plant.

In the workspace you see those layers stacked together, so it is easy to think one file holds all of it. Export once and the layers separate.

## Taking the tree somewhere else: GLB

**Export GLB** gives you a file of 3D geometry. Another editor can open it, orbit it and light it with its own rig. What that editor cannot do is bring back your Posture slider or reproduce the light you had switched on a minute ago. A GLB carries the result computed at that instant.

That matches what I ran into with the random plants: the shape is right, but elsewhere it is just a pile of vertices.

![Randomly generated plants](/img/Tch/GenPlant/random-plants.webp)

## Coming back to keep editing: templates and seeds

If you want to keep adjusting, use **Save template**. It stores an editable design in the workspace.

If all you need is to hand one plant to another browser or paste it into a note, open the **Plant seed** panel and copy the encoded seed. Paste it back and the generator rebuilds the plant. A seed is not vertex data; it is the input the generator works from. It stays small and portable, and the cost is that rebuilding depends on the generator that wrote it.

![Results from seeds](/img/Tch/GenPlant/seed-results.webp)

## Three ways to keep a plant

- Seed: an input, small and copy-pasteable, rebuilt by the generator.
- Template: a design that can be reopened and edited.
- GLB: geometry for outside software, fixed once it leaves the scene.

My rule: iterate inside GenPlant with seeds and templates, and once the tree has to leave the browser, export a GLB and accept that the lighting there is someone else's call. GenPlant is still moving, and the next thing worth doing is not putting sliders inside GLB files but keeping old seeds from breaking when the generator changes.

[GenPlant source](https://github.com/Kannmu/GenPlant)
