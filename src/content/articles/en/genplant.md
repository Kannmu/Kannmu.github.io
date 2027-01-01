---
title: Saving templates, copying seeds, and exporting GLB in GenPlant
description: Use Cloud Crown to see how shape and lighting change, then use a template, a seed, and a GLB file to keep different parts of the plant.
lang: en
translation_key: genplant-note
original_post: /zh/2025/10/26/GenPlant/
date: '2025-10-26'
permalink: /en/genplant/
ads: false
project_page: /tools/genplant/
---

This article uses **Cloud Crown** to show how GenPlant changes a tree’s shape and lighting. It then shows how to save a template, copy the plant’s seed, or export the model as a GLB file for another editor. The Chinese screenshot shows where the controls are. Start the example by selecting **Cloud Crown**.

<img src="/img/articles/GenPlant/screenshot.webp" alt="GenPlant workspace in Chinese, with plant shapes and sliders on the left and controls for light and seed at the top right" loading="lazy">

## Change the tree’s shape and lighting

Select **Create** at the top, then choose **Cloud Crown** under **Plant shapes** on the left. Move the **Posture** slider, then drag in the preview to see the tree from the side and look at the direction of the branches. Leave the slider and the view alone and click the sun icon at the top right to change the light. The branches and crown keep their shape, while the lit areas and shadows change.

Cloud Crown provides a set of starting shape settings. GenPlant builds the model in the browser from the seed and those settings, then draws it with Three.js. This process does not need a scan of a real plant. **Posture** changes a setting the generator uses to build the shape. Light and wind are part of the scene, so a plant grown from the same seed can look different under different lighting.

<div data-article-experience></div>

## Export the model as a GLB file

Once the shape is ready, open **More** at the right end of the bottom toolbar and choose **Export GLB**. The file contains the current plant’s 3D geometry, including the shapes of the trunk, branches, and leaves. In an editor that reads GLB files, you can turn the model around or light it with that editor’s own controls. The file leaves out GenPlant’s **Posture** slider and the scene’s light and wind settings.

The figure below shows several randomly generated plants. If you want to keep a particular branch shape, you can export the current model in the same way.

![Nine randomly generated plants with different trunk and branch shapes](/img/Tch/GenPlant/random-plants.webp)

## Save a template to keep editing

To work on this Cloud Crown again in GenPlant, click **Save template** in the bottom toolbar while you’re in **Create**. The template keeps the seed and shape settings in the current browser. To reopen it, switch to **Garden**, find the template in the **Plant library**, and click the **Edit** icon next to it. GenPlant loads the design and switches back to **Create**. When you’re done making changes, click **Update template** to save them in the same template.

## Rebuild the plant from a seed in another browser

To send the plant to someone or save it in a note, stay in **Create**, open **Plant seed** at the top right, and click **Copy**. The copied text holds the seed and shape settings used to grow the plant. In another browser, open GenPlant, go to **Create**, open the same panel, and paste in the whole string. GenPlant uses those settings to build the model again. There’s no need to transfer or store the model’s vertex data.

The figure below shows plants grown from the numeric seeds 2025, 1314, 42, and 999. To see how changing the seed affects the shape, enter each number in the seed field. A numeric seed uses the default shape settings. To rebuild the Cloud Crown you adjusted, paste the full encoded seed you copied earlier. The number alone leaves out your slider settings.

![Plants grown from the numeric seeds 2025, 1314, 42, and 999](/img/Tch/GenPlant/seed-results.webp)

To check the result, turn both models to the same side and compare the outlines of the trunks and crowns. The light can make them look different. Rebuilding from a seed requires a compatible generator. If you need to keep the current model for later, save a GLB alongside the seed.

[GenPlant source](https://github.com/Kannmu/GenPlant)
