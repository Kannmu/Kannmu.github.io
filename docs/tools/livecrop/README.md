# LiveCrop Lite maintenance

The English and Simplified Chinese pages share the [Astro workspace](../../../src/render/livecrop.js) and [browser entry](../../../public/tools/livecrop/app.mjs). Build the site with Astro and check `/tools/livecrop/` plus `/tools/livecrop/zh/` using the [site preview server](../../../scripts/site/preview/serve-site.py). Update the entry fingerprint with [asset-versions.py](../../../scripts/site/release/asset-versions.py) when changing it or its versioned [file intake module](../../../public/tools/shared/file-intake.mjs) or [SHA-256 helper](../../../public/tools/shared/sha256.mjs). The helper is imported by the worker-side model loaders and keeps their download, retry and format contracts separate.

## Choosing and exporting crops

Use **Choose photos** or drop local JPEG, PNG or still WebP images into the workspace. A batch holds up to 64 photos. Each image is limited to 32 MiB, 50 megapixels and 16,384 px on either side. The importer skips files that exceed the size limits and continues through the batch. If you click **Stop**, it finishes the current photo and leaves the rest unread.

Pick one preview per photo. **Save image** exports the choice for the current photo. **Download ZIP** writes a stored ZIP with the chosen result for each processed photo and a `livecrop.json` file. Photos stay on the device. The crop search runs in a worker when possible, with the page as a fallback. The transform uses WebGPU when available and the CPU otherwise. Keep the [machine contract](https://kannmu.com/tools/livecrop/llms.txt) and the [public model report](../../../public/tools/livecrop/auto-model.json) in step with the tool. Its WebMCP actions accept explicit input and cannot read the page’s selected files.

## Maintenance checks

Run `node --test scripts/tools/livecrop/*.test.mjs` and the [browser intake check](../../../scripts/tools/shared/file-intake-smoke.py) against the built site. Check native selection, repeated files, dropped files, rejection of unsupported inputs, the crop choices, and ZIP contents. The directory card uses the shared crop-vector motif; the shipped [example photo](../../../public/tools/livecrop/stream.webp) remains a functional test fixture, not catalog artwork.
