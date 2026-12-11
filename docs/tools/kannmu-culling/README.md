# Kannmu Culling maintenance

The English and Chinese routes share the site shell, [UI](../../../src/render/kannmu-culling.js), browser worker, decoder, scorer and WebMCP action. Do not use the generic tool publisher to replace this managed shell.

## Photo and model contract

The scoring worker reads JPEG, PNG and still WebP in sRGB with EXIF orientation. It composites transparency on white and fits the entire frame proportionally into a neutral-padded 192×192 square (padding `RGB(124,116,104)`). It does not crop, stretch, or send filenames or EXIF fields to the model. The original file is kept for preview.

[JPEG decoding](../../../public/tools/kannmu-culling/practical-preprocess.mjs) inspects the header first. JPEG files whose one-eighth DCT size still covers the 192 px view use Chromium's native `ImageDecoder` scaled decode, which avoids materialising a full-resolution bitmap; small JPEGs, PNG, WebP and unsupported profiles take a complete native decode. No custom JPEG WASM is shipped. The same module produces the uint8 RGB tensor for both the page and the WebMCP action, so both routes share one pixel pipeline.

[model.mjs](../../../public/tools/kannmu-culling/model.mjs) loads one same-origin, single-thread CPU/WASM ONNX graph with exactly one `uint8[N,192,192,3]` input and one `float32[N]` score output. The graph owns normalization and the monotone 0–100 mapping, so ranking uses that unrounded value. The loader checks the manifest, exact byte length, SHA-256 through the [shared helper](../../../public/tools/shared/sha256.mjs), tensor names and shape, and disables wasm threading and nested proxies. A high score is not a deletion instruction.

The [shared file intake](../../../public/tools/shared/file-intake.mjs) wires the native picker and local drop zone. Both append files to one in-memory photo pool. The folder picker includes nested photos when supported. Each photo is limited to 32 MiB, 50 million pixels and 16,384 px per edge. The worker scores one file at a time; the gallery inserts each completed score into descending order and shows queued and unreadable files below it. A page contains up to 30 items; thumbnails are decoded separately for that page and retained while a card stays on the page.

Use the [shared marquee](../../../public/tools/shared/marquee-selection.mjs) or native checkboxes to select photos. The mouse rectangle hits items on the current page; Ctrl, Cmd or Shift adds to the selection, and selection persists across pages. Layout order stays fixed while the rectangle is active and catches up on release or cancellation. Remove selected (or Delete while focused in the results) removes any selected pool items, including photos waiting for inference. Stop pauses outstanding photos; resume or retry processes only those without a result. CSV is a snapshot of completed scores and issues, not of pending photos. These actions never modify or delete originals.

The WebMCP action `kannmu_culling_rank` uses the same scoring code, accepts up to 12 explicit base64 images, and has no access to the visitor's selections, filesystems, or external URLs. Browser-native tool discovery is optional; the ordinary picker works without it. See the [machine contract](llms.txt).

## Build and release

The normal Astro build serves the single ONNX artifact named in [model.json](../../../public/tools/kannmu-culling/model.json) on both routes. The filename is keyed to the weight fingerprint so a new manifest cannot silently select an old model from cache. When replacing the model, update the manifest and [evaluation report](../../../public/tools/kannmu-culling/model-report.json) in the same commit, remove the outgoing artifact, and preserve the score mapping and provenance of the selected run. Do not copy raw images, annotation rows or checkpoints into the site.

Build Astro to a task directory outside the repo, then use the [site preview server](../../../scripts/site/preview/serve-site.py) to check the built English and Chinese routes. Training code, detailed run logs and source manifests remain on Niu-Lab; [source notices](../../../public/tools/kannmu-culling/model-license.txt) and aggregate metrics accompany the download.

The directory cover shows scores rendered by the released model for four site-portfolio photos: [DSC4967](../../../public/img/Photography/Landscape/DSC4967.jpg), [DSC5505](../../../public/img/Photography/Landscape/DSC5505.jpg), [DSC5507](../../../public/img/Photography/Landscape/DSC5507.jpg), and [DSC5534](../../../public/img/Photography/Landscape/DSC5534.jpg).

## Acceptance

- Run [scorer tests](../../../scripts/tools/kannmu-culling/kannmu-culling.test.mjs). The tests exercise the manifest contract, WASM session loading, tensor validation, the shared worker/document pixel path, WebMCP paging and the packaged artifact digest without network access. Set `CULLING_PARITY` to Python tensor fixtures to check browser score parity against the exported model.
- Run the [Chromium checks](../../../scripts/tools/kannmu-culling/browser.mjs) with the built site and an empty QA output directory. Set `PLAYWRIGHT_ROOT` to a Playwright install; set `CULLING_NATIVE=1` to verify Chrome's native WebMCP. Set `CULLING_PERF_DIR` to representative original photos to measure warm decode plus scoring and isolated tensor inference separately. Do not infer this latency applies across browsers or devices.
