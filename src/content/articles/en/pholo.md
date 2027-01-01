---
title: "How to fit a wide photo beside a tall one without cutting either"
lang: en
date: 2026-12-31
permalink: /en/pholo/
translation_key: pholo-article
original_post: /zh/2026/12/31/pholo/
project_page: /tools/pholo/
---

Every pair of photos I want to combine seems to come in opposite shapes: a group shot shot landscape, a single portrait shot tall. Put them in one image and the usual choices are bad. Crop the portrait and someone loses the top of their head. Or drop both into equal squares and leave half the canvas empty. I loaded one of each into PhoLo to see whether a two-photo composition can keep both frames intact, with the photos simply placed and sized differently.

![pholo in use](/img/articles/pholo/screenshot.webp)

## Pick the layout before adding photos

Open the page, choose **Add photos**, and select the landscape and the portrait together. Then pick the **Rectangle** layout. It gives the two photos spaces of different shapes instead of forcing both into one cell.

The order matters more than it looks. The usual habit is to crop photos to a matching ratio first and arrange them afterwards, but once a photo is cropped, the cut piece is gone for every later layout. PhoLo works the other way around: the photo only gets scaled proportionally and moved, and the frame adapts to their shapes.

If the two ratios sit far from the default slots, expect more empty space around them. That is a deliberate trade: a slightly loose canvas rather than a stretched or cropped photo.

## Changing the frame doesn't change the photos

Under **Adjust**, change the frame from landscape to square. Watch two things: whether the edges of each photo are still there, and where the empty space moves.

Most collage tools fill their slots, so when the frame changes the photos must scale up and crop, and the person in the portrait gets cut off above the chest. PhoLo keeps scaling proportional and repositions instead. The frame changes shape; the photos keep theirs. What changes is how much room they occupy and how much gap is left.

The cost is clear: the further apart the two ratios are, the more gap appears. If your requirement is a filled grid with no white edges, this tool is wrong for it. If the requirement is that no photo loses a piece, accept the gap or try another layout.

## You export one composition, not two originals

When the arrangement looks right, go to **Export** and pick a pixel size. A PNG renders the composition at that size; for large canvases there is also SVG, which stays sharp for printing or dropping into another layout. On a phone you can save from the share menu as well.

Keep two things separate: **pixel size decides how large the composition is, not how it is laid out**. A higher resolution helps when the image will be displayed big, but it won't recover detail that was already missing in the source photos. And what you save is the single combined image, not each photo at its original dimensions. If you want the originals, don't delete the files you imported.

## When it fits

The good cases are specific. Someone with a cheap phone and a few snapshots needs both photos shown whole: a family picture for relatives, a product shot beside a portrait on one card. The bad cases are just as specific: strict grids that must align, posters that must be filled edge to edge.

What I'd want next is less guesswork around the gap itself: a default layout derived from the actual ratios of the two photos, so the choice between "less empty space" and "nothing cropped" is quicker to make. Until then it is three steps (add photos, choose a layout, adjust the frame) and treat the empty space as part of the composition rather than a defect.
