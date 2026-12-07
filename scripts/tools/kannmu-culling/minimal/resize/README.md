# Native resize alignment (§1.2)

`pixel_reference.py` is the Pillow reference; `native-resize.mjs` is the browser implementation used by the probe and available to the scorer worker. Both fit the complete oriented frame into 252×252 without distortion or cropping, using integer nearest-half-up on the short edge, floor centering, and RGB (123,117,104). Pillow opens, fully loads, EXIF-transposes, composites alpha on white and converts embedded ICC to sRGB. Chromium decodes the complete image with default ICC conversion and EXIF orientation; the Canvas is sRGB. JPEGs go directly from bitmap to resized Canvas, with no full-size copy. PNG/WebP may contain alpha and take a native-sized white compositing pass first. Native color-management/compositing arithmetic is not expected to match at the byte level.

## Run once on Niu-Lab

All fixture bytes and intermediate RGB tensors stay in a private `preflight` scratch directory and are removed after the process. The archive input is the pinned **Unsplash-only positive inventory** in `existing_data.py`, not a path to any blind dataset. The report is written atomically and an existing lock is never overwritten.

```sh
export EX="$HOME/Work/KannmuCulling/aesthetic-minimal"
export OLD="$HOME/Work/KannmuCulling/aesthetic-end2end"
PY="$HOME/miniconda3/envs/livecrop/bin/python"
NODE="$HOME/.nvm/versions/node/v22.22.0/bin/node"
"$PY" -B scripts/tools/kannmu-culling/minimal/resize/probe_resize.py \
  --archive-code "$OLD/code" --node "$NODE" \
  --playwright "$OLD/browser-tools/node_modules/playwright" \
  --chromium "$OLD/browser-tools/chromium/chrome-linux64/chrome" \
  --output "$EX/preflight/resize_parity_lock.json"
```

The `resize_parity_lock.json` keys consumed by Python/browser are `python_resampling`, `canvas_quality`, `side` and `padding_rgb`. For every candidate and image the lock records RGB hashes, geometry, byte-error histogram, mismatching pixels/channels and first mismatch. Every downsampled image has equal weight in the kernel choice, including the seeded sample of two verified archival Unsplash JPEGs per aspect bucket. Native-size and upscale results are controls, not part of kernel selection. The full-image MAE including letterbox and the archival Unsplash-only MAE are both retained. Browser timing uses sequential calls in a dedicated worker with software Canvas, excluding disk I/O, Playwright serialization and any model. It is not L1 or L2. Final cross-end score parity is P2, not this probe.

## Freeze Stage A original JPEG fixtures

After the private positive eligibility inventory exists, run on Niu-Lab:

```sh
"$PY" -B scripts/tools/kannmu-culling/minimal/resize/qa_originals.py "$EX"
```

This is independent of the resize probe. It fixes 61 IDs by the verified positive aspect buckets and seed 43537 before accessing the original, query-free URLs in the pinned Unsplash Lite table. The deterministic roles are 58 timed originals and three disjoint warm-ups. No camera file is resized, recompressed, or dropped because of size or timing. Source failures are recorded in the download receipts before any same-bucket replacement, and mismatches against declared geometry are recorded separately. P2 uses 50 original published JPEGs with portrait, landscape, naturally nontrivial EXIF orientation, and wide-gamut ICC; a small published, unmodified metadata supplement is used only when needed. WebKit color-demo source JPEGs are P2-only. The encoded bytes stay private, and `qa/original_inventory.json` is written only after the fixed candidates pass a SHA-only zero-intersection check. This step neither scores photographs nor tests model latency.

After that inventory is frozen, run the same command with `--q1` to lock 300 additional unchanged originals using seed 43640 and two transport workers by default (up to six only if requested). This pool excludes the entire first inventory by ID and encoded SHA-256 and has its own zero-intersection receipt. The acquisition does not classify sharpness; the verifier uses these source bytes to apply the prescribed blur before reducing the resolution.
