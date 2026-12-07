# Kannmu Culling maintenance

The English and Chinese routes share the site shell, [UI](../../_includes/kannmu-culling.html), browser worker, decoder, scorer and WebMCP action. Do not use the generic tool publisher to replace this managed shell.

## Photo and model contract

The worker decodes JPEG, PNG and still WebP in sRGB with EXIF orientation. It composites transparency on white and fits the entire frame proportionally into a neutral-padded square. It does not crop, stretch, derive handcrafted appearance features, or send filenames or EXIF fields to the model. The same [MobileNet image scorer](model.mjs) consumes uint8 RGB pixels on either route. Its same-origin, single-thread CPU/WASM runtime loads on demand; see [runtime provenance](runtime/README.txt). The loader checks type, shape, length and SHA-256. A monotonic mapping produces the displayed 0–100 score, while rankings use unrounded logits. Neither the number nor a high rank is a deletion instruction.

The manual picker and drag/drop accept individual files or, via the folder picker, directories including nested photos. Where the browser has no folder picker, use multi-file selection. Each photo is limited to 32 MiB, 50 million pixels and 16,384 px per edge. The worker scores one file at a time; the gallery renders 30 ranks per page and decodes only that page's thumbnails. Stop preserves completed results; retry after a load or inference failure uses the chosen batch without reopening the picker. Preview and CSV export do not modify originals.

The WebMCP action `kannmu_culling_rank` uses the same scoring code, accepts up to 12 explicit base64 images, and has no access to the visitor's selections, filesystems, or external URLs. Browser-native tool discovery is optional; the ordinary picker works without it. See the [machine contract](llms.txt).

## Build and release

The normal Jekyll build serves the single ONNX artifact named in [model.json](model.json) on both routes. The filename is keyed to the weight fingerprint so a new manifest cannot silently select an old model from cache. When replacing the model, update the manifest and [evaluation report](model-report.json) in the same commit, remove the outgoing artifact, and preserve the score mapping and provenance of the selected run. Do not copy raw images, annotation rows or checkpoints into the site.

Build Jekyll to a task directory outside the repo, then use the [site preview server](../../../scripts/site/preview/serve-site.py) to check the built English and Chinese routes. Training code, detailed run logs and source manifests remain on Niu-Lab; [source notices](model-license.txt) and aggregate metrics accompany the download.

## Acceptance

- Run [scorer tests](../../../scripts/tools/kannmu-culling/kannmu-culling.test.mjs). On Niu-Lab, set `CULLING_PARITY` to the PyTorch tensor fixtures to check browser score parity against the exported model. Run the site WebMCP and discovery checks and `node scripts/tools/cli.mjs check`.
- Run the [Chromium checks](../../../scripts/tools/kannmu-culling/browser.mjs) with the built site and an empty QA output directory. Set `PLAYWRIGHT_ROOT` to a Playwright install; set `CULLING_NATIVE=1` to verify Chrome's native WebMCP. Set `CULLING_PERF_DIR` to representative original photos to measure warm decode plus scoring and isolated tensor inference separately. Do not infer this latency applies across browsers or devices.
