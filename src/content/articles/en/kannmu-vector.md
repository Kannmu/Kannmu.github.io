---
title: "Cut a notch without losing the original shapes"
lang: "en"
date: "2026-12-31"
permalink: "/en/kannmu-vector/"
translation_key: "kannmu-vector"
project_page: "/tools/kannmu-vector/"
original_post: "/zh/2026/12/31/kannmu-vector/"
---

Draw two squares of the same size. Move the upper square right by half its width, keeping their top edges aligned. Select both and choose **Combine**, then **Subtract**. The visible shape is the left half of the lower square. **Intersect** on those same operands would show the middle overlap instead; **Union** would keep the whole silhouette.

## Leave room for revisions

A Boolean result can look like a single shape while still holding the original squares. Choose **Edit operands** and move the upper one down as well as right to turn the straight cut into a corner notch. The result updates with the operands. Once you need to move an anchor on the resulting outline itself, **Flatten** converts the result into paths and stops it from tracking those original squares.
