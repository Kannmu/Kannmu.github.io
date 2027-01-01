# Kannmu Culling maintenance

The English and Chinese routes share the site shell, [UI](../../../src/render/kannmu-culling.js), browser worker, decoder, scorer and WebMCP action. Do not use the generic tool publisher to replace this managed shell.

## Photo and model contract

The scoring worker reads JPEG, PNG and still WebP in sRGB with EXIF orientation. It composites transparency on white and fits the entire frame proportionally into a neutral-padded 192×192 square (padding `RGB(124,116,104)`). It does not crop, stretch, or send filenames or EXIF fields to the model. The original file is kept for preview.

The [JPEG decoder setup](../../../public/tools/kannmu-culling/practical-preprocess.mjs) checks the file header first. For an eligible JPEG, if decoding at one eighth of the original width and height still gives enough pixels for the scoring image, the browser tries Chromium's `ImageDecoder` at the smaller size. That saves decoding the full-size bitmap into memory. Small JPEGs, PNGs, WebPs and JPEGs that cannot use this path go through a full browser decode. The page ships no custom JPEG WASM decoder. The same module prepares the uint8 RGB tensor for the page and the WebMCP action.

[model.mjs](../../../public/tools/kannmu-culling/model.mjs) loads one same-origin, single-thread CPU/WASM ONNX graph with exactly one `uint8[N,192,192,3]` input and one `float32[N]` score output. The graph owns normalization and the monotone 0–100 mapping, so ranking uses that unrounded value. The loader checks the manifest, exact byte length, SHA-256 through the [shared helper](../../../public/tools/shared/sha256.mjs), and the tensor names and shapes. It disables WASM threading and nested proxies.

The [shared file intake](../../../public/tools/shared/file-intake.mjs) handles the file picker and the drop area. Click **Add photos** or drop files into the box. If the browser supports the folder picker, **Add folder** also includes photos in subfolders. Each photo can be up to 32 MiB and 50 million pixels, with no side longer than 16,384 px. The worker scores one file at a time and the list updates in score order, highest first. Files that are still queued or cannot be read appear after the scored photos. Each page contains up to 30 items. The browser decodes thumbnails for the current page and keeps them while their cards are on that page.

Drag a [selection box](../../../public/tools/shared/marquee-selection.mjs) around photos on the current page or tick their checkboxes. Hold Ctrl, Cmd or Shift while drawing the box to add to your selection. Turning the page keeps the selection. The layout stays fixed while you draw and updates when you release or cancel the box. Click **Remove selected** or press Delete while focused in the results to remove selected items from the list, including any photos still in the queue. The original files stay untouched.

Click **Stop scoring** to pause the queue. **Resume scoring** after a pause or **Retry scoring** after an error will continue with the photos that do not have a result yet. **Download CSV** saves the scores and issues already found and leaves out photos still in the queue.

The WebMCP action `kannmu_culling_rank` uses the same scoring code, accepts up to 12 explicit base64 images, and has no access to the visitor's selections, filesystems, or external URLs. Browser-native tool discovery is optional; the ordinary picker works without it. See the [machine contract](llms.txt).

## Build and release

The normal Astro build serves the single ONNX artifact named in [model.json](../../../public/tools/kannmu-culling/model.json) on both routes. The filename is keyed to the weight fingerprint so a new manifest cannot silently select an old model from cache. When replacing the model, update the manifest and [evaluation report](../../../public/tools/kannmu-culling/model-report.json) in the same commit, remove the outgoing artifact, and preserve the score mapping and provenance of the selected run. Do not copy raw images, annotation rows or checkpoints into the site.

Build Astro to a task directory outside the repo, then use the [site preview server](../../../scripts/site/preview/serve-site.py) to check the built English and Chinese routes. Training code, detailed run logs and source manifests remain on Niu-Lab; [source notices](../../../public/tools/kannmu-culling/model-license.txt) and aggregate metrics accompany the download.

The directory cover shows scores rendered by the released model for four site-portfolio photos: [DSC4967](../../../public/img/Photography/Landscape/DSC4967.jpg), [DSC5505](../../../public/img/Photography/Landscape/DSC5505.jpg), [DSC5507](../../../public/img/Photography/Landscape/DSC5507.jpg), and [DSC5534](../../../public/img/Photography/Landscape/DSC5534.jpg).

## Acceptance

- Run [scorer tests](../../../scripts/tools/kannmu-culling/kannmu-culling.test.mjs). The tests exercise the manifest contract, WASM session loading, tensor validation, the shared worker/document pixel path, WebMCP paging and the packaged artifact digest without network access. Set `CULLING_PARITY` to Python tensor fixtures to check browser score parity against the exported model.
- Run the [Chromium checks](../../../scripts/tools/kannmu-culling/browser.mjs) with the built site and an empty QA output directory. Set `PLAYWRIGHT_ROOT` to a Playwright install; set `CULLING_NATIVE=1` to verify Chrome's native WebMCP. Set `CULLING_PERF_DIR` to representative original photos to measure warm decode plus scoring and isolated tensor inference separately. Do not infer this latency applies across browsers or devices.
