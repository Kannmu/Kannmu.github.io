---
title: "What a photo score can tell you about a burst"
lang: "en"
date: "2026-12-31"
permalink: "/en/kannmu-culling/"
translation_key: "kannmu-culling"
project_page: "/tools/kannmu-culling/"
original_post: "/zh/2026/12/31/kannmu-culling/"
---

I come back from a shoot with four hundred frames from a burst and maybe forty worth keeping. Before I start culling I want to know which ones deserve a closer look, not which ones to delete. That is the whole premise of this tool: the score sorts, and I still decide.

## A folder into the page, one score at a time

Open the page and use **Add photos**, or drop a folder onto the box. Folder picking brings in nested photos too, where the browser supports it. Nothing leaves the machine: files go into an in-memory pool in the tab and stay there. Each photo is scored on its own and the card drops into the gallery in descending order as soon as its number is ready, so you are reading results while the queue is still moving. Pending and unreadable files sit below the ranked list.

A page shows up to 30 items, and thumbnails are decoded only for the page you are on, then kept while the card stays there. A wide burst is easier to handle as a rectangle: drag it with the mouse across the current page, layer Ctrl, Cmd or Shift on top, and the selection carries over pages. With something selected you can do two things — remove the selection from this session, or export a CSV of what has finished.

![Kannmu Culling screenshot](/img/articles/kannmu-culling/screenshot.webp)

## What the model actually sees

The model runs in the browser: a single-threaded CPU/WASM ONNX graph shipped with the site. Its filename carries the weight fingerprint, and the loader verifies exact byte length and SHA-256 before the session opens. The graph takes one `uint8[N,192,192,3]` tensor and returns one float, mapped monotonically onto a 0–100 range. Sorting uses the unrounded number, so two cards both showing 87 are still ordered relative to each other.

Before the tensor is built, the pipeline applies EXIF orientation, composites transparency on white, and fits the entire frame proportionally into a 192 × 192 square, padding the rest with a neutral grey. No crop, no stretch, no filenames or EXIF fields sent to the model. For a wide group shot that keeps everyone at the edges in frame, which I wanted; the price is that a single face may have very few pixels left in it.

Decoding involves a real trade-off. Large JPEGs get their header inspected first: if the one-eighth DCT size still covers the 192 px view, Chromium's native `ImageDecoder` does a scaled decode, which avoids materialising a full-resolution bitmap. Small JPEGs, PNG, WebP and unsupported colour profiles fall back to a complete native decode. I did not ship a custom JPEG WASM decoder. The native path is good enough, and a second decoder would only make the first load heavier.

## Where the number stops being useful

Back to those two group photos half a second apart: someone blinked in the first, everyone looks at the lens in the second. The output is an aesthetic score for the whole frame, with no separate judgement for expression, closed eyes or focus, so a frame with half a face can still score well. Once the two scores are in, open the previews and compare. The preview is the original file, not the 192 px square.

For the same reason a high score is not a deletion instruction. **Remove selected** and Delete only touch the in-memory pool for this session, including photos still waiting for inference; originals on disk are untouched. Pause stops the outstanding photos, and resume or retry only picks up the ones without a result. If you export a CSV mid-run, remember it is a snapshot: completed scores and issues so far, nothing pending.

Photos that never get a number appear in the skipped list. The limits are 32 MiB and 50 million pixels per photo, no side over 16,384 px, and JPEG, PNG or still WebP only.

## What I would add next

Two things are deliberately absent. One is a face-crop pass fed in alongside the full frame, which would shift the score from "whole-frame appeal" toward "portrait usability". The other is grouping near duplicates inside the page with a perceptual hash, so a burst collapses into clusters instead of a flat ranking. Neither exists yet; I would rather keep the sort-and-discard step solid first.

The same scoring code is also exposed as a WebMCP action, `kannmu_culling_rank`, taking up to 12 base64 images and given no access to your selection, your filesystem or external URLs. Native tool discovery is optional — the ordinary picker works either way.
