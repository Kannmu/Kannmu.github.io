---
title: "Kannmu Vector: Cut a notch with a Boolean operation"
lang: "en"
date: "2026-12-31"
permalink: "/en/2026/12/31/kannmu-vector/"
translation_key: "kannmu-vector"
project_page: "/tools/kannmu-vector/"
original_post: "/zh/2026/12/31/kannmu-vector/"
---

To cut a round notch in the upper right corner of an icon, place a circle over that corner and use a Boolean operation to remove the overlap. Kannmu Vector keeps the shapes used in the operation, so you can move the circle later to change the cut. The example below uses two squares to show how that works and when to turn the result into a path.

![The blank Kannmu Vector canvas, with drawing tools along the bottom and the Commands button at the top left, shown in Chinese](/img/articles/kannmu-vector/screenshot.webp)

## Subtract one square from another

Choose **Rectangle** from the toolbar at the bottom. Hold Shift while dragging on the canvas to draw a square, then draw another square of the same size. Use **Select** to place the second square above the first in the layer order and half a side length to the right. The top edges should still line up. For exact placement, select each square in turn and check **W**, **H**, **X** and **Y** under **Transform** on the right. The two squares should have the same width, height and Y value. The X value of the square drawn second should be half a side length greater.

Start dragging from a blank part of the canvas and draw a selection box around both squares. Open **Commands** at the top left and choose **Subtract** under **Combine**. The top square covers the right half of the one below, so only the left half of the lower square remains. Its right edge is a straight cut.

The two squares are the *operands*, the shapes used to calculate the outline. With the result selected, use **Operation** under **Boolean** on the right. **Intersect** keeps only the overlap in the middle. **Union** keeps the entire area covered by the two squares together. The squares stay the same size and in the same positions. Set **Operation** back to **Subtract** before moving on.

<div data-article-experience></div>

## Move the top square

With the Boolean shape still selected, click **Edit operands** on the right. Select the original top square and drag it down by about a quarter of its side length, keeping its horizontal position. This exposes the upper right corner of the lower square and turns the straight cut into a notch at the lower right. The outline changes as you drag. Press Esc to leave operand editing and return to the whole Boolean shape.

The Boolean shape stores both squares and the operation. The editor uses them to calculate the outline it displays. The project keeps the top square’s position and size even when the final drawing shows only the cut outline. You can move, scale or rotate either square to change the result, and you can open **Edit operands** again to see which shapes made it. Live Boolean operations in Illustrator and Boolean groups in Figma also keep their source shapes.

## Flatten the result to edit its anchor points

To move a corner of the notch directly or adjust a curve’s Bézier handle, select the whole Boolean shape and choose **Flatten** from **Edit** in the **Commands** menu. Then click **Edit nodes** on the right to drag individual anchor points. Flattening keeps the current outline and removes its connection to the original squares. If you still need to place the notch, keep editing the operands. To keep both versions, use **Save project** to save a `.kvec.svg` copy before flattening. The usual **Undo** command also works on Boolean edits.

Boolean operations work on areas enclosed by closed outlines. They can cut away part of a shape, punch a hole or join shapes to make an irregular outline. To change the shape of a line you drew by hand, edit that line directly. Outline text before using it in an operation. A closed region filled with the paint bucket can also take part in an operation. In a drawing with several nested operations, flattening the parts that are already settled leaves fewer levels to check. Keep a project copy for parts you may need to adjust later.

Kannmu Vector runs in the browser and saves the draft in that browser so you can return to it after refreshing. You can also install it as a web app (PWA) and use it offline. If the editor reports a local save failure, use **Save project** to save the current draft to a file.
