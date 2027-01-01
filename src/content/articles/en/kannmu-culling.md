---
title: "Kannmu Culling: Scoring and reviewing burst photos"
lang: "en"
date: "2026-12-31"
permalink: "/en/kannmu-culling/"
translation_key: "kannmu-culling"
project_page: "/tools/kannmu-culling/"
original_post: "/zh/2026/12/31/kannmu-culling/"
---

If a shoot leaves you with more than 400 photos and you expect to keep around 40, Kannmu Culling can put them in order so you can choose which ones to open first. The steps below show how to add a batch of about 200 frames, read the scores, and export the results. You can follow them with any set of photos. The browser processes the files locally without uploading them.

## Add photos and watch the results come in

Click **Add photos** to pick files, or drop the photos into the box shown below. If your browser supports folder selection, click **Add folder** to include the photos in its subfolders as well. You can add photos in several batches. They all go into the same list. The tool accepts JPEG, PNG, and still WebP. Each photo can be up to 32 MiB and 50 million pixels, with neither side longer than 16,384 px.

![The Kannmu Culling import area in Chinese, with the Add photos and Add folder buttons](/img/articles/kannmu-culling/screenshot.webp)

The tool scores one photo at a time. As soon as a score is ready, the photo goes into the list in score order, highest first. Photos still in the queue and files the browser cannot read sit below the scored items. Each page shows up to 30 items. The browser decodes thumbnails for the current page and releases them when their cards leave that page. Open **Files without a score** below the list to see which files were skipped and why.

## How the whole frame is scored

The browser loads a single-threaded CPU/WASM ONNX model from this site. Its filename contains a fingerprint of the weights, and the loader checks the exact byte length and SHA-256. The model takes a `uint8[N,192,192,3]` tensor. Each call sends one 192 × 192 image with three colour channels. The model returns a floating-point score from 0 to 100. Sorting uses the unrounded value, so two photos that both display 87.0 can still be placed in order.

To prepare that small image, the browser sets the photo upright using its EXIF orientation, puts white behind any transparent parts, and fits the entire frame proportionally inside a 192 × 192 square. The space left in the square is filled with neutral grey. There is no cropping or stretching, and the model receives only pixels. Filenames and EXIF fields stay out of its input. People at the ends of a wide group photo stay in the frame, though each face may take up very few pixels after resizing.

For a large JPEG, the tool checks the file header first. If the JPEG is eligible and decoding at one eighth of its original width and height still gives enough pixels for the scoring image, the tool tries Chromium's built-in `ImageDecoder` at the smaller size. This avoids decoding the full-size bitmap into memory. Small JPEGs, PNGs, WebPs, and JPEGs that cannot use this path, for example because of their headers or colour profiles, use a full browser decode. The page ships no separate JPEG WASM decoder.

## Open similar frames to compare them

Suppose two group photos were taken half a second apart. Someone blinked in the first, and everyone is looking at the camera in the second. They can score much the same because the model rates the whole frame and gives no separate mark for expressions, closed eyes, or focus. Even a photo with half a face visible can score well. Once both frames have scores, click each one to open its preview. The preview uses the original file, so you can check the eyes and focus there.

To select several photos, tick their checkboxes or drag a box around them on the current page. Hold Ctrl, Cmd, or Shift as you drag to add to your existing selection. The selection carries over when you turn the page. Click **Remove selected**, or press Delete while focused in the results, to take the chosen items out of this session. This works for queued photos too and leaves the originals on disk untouched. The page has no separate face score or automatic grouping of similar frames.

## Pause scoring and download the CSV

Click **Stop scoring** if you want to look through the results that are ready. When you want to carry on, click **Resume scoring**. If scoring stopped because of an error, follow the message and use **Retry scoring**. Both continue with photos that do not have a result yet. **Download CSV** saves the scores and issues available at that point. Photos still in the queue are left out, so wait for the queue to finish if you need the results for the whole batch.

For agents, the browser's WebMCP action `kannmu_culling_rank` uses the same scoring steps and accepts up to 12 images supplied as base64 per call. It can only read the data in that call and has no access to the visitor's selected photos, local paths, or external URLs. The ordinary photo picker still works without WebMCP support.
