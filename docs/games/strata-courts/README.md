# Strata Courts / 叠庭之城

First-person exploration at `/games/strata-courts/` and `/games/strata-courts/zh/`. The title is the live game camera, not an image or a separate scene. Click it to walk; drag to look when pointer lock is unavailable. WebGPU is required. No external model, triangle mesh or surface texture is downloaded. The directory entry uses a shared SVG motif; the game renderer does not load catalog artwork. General site requirements: [game guide](../../../scripts/games/README.md).

## Where the architecture comes from

The survey is in metres. Two warped, signed axes define unequal plots. Neighbours own one shared wall per boundary and agree on public sills. Within each 4–6 by 4–6 plot catchment a keyed selection without replacement reserves a dry axis, drum, water nave and stepped basin. Local proportions and a slower watershed field govern the other sites. These are constraints on spans and water levels, not room assets or a list of scenes to cycle through. Try `0` or `sun-court` for the coffered entrance, `cistern` for a rotunda, `terrace` for a water nave and `lantern` for a stepped court.

[The generator](../../../public/games/strata-courts/court-world.js) lays out the stair spine, landings, light wells and bridge first. The longer stair wing can open through several levels, with the decks widening around the void. A wall station shares its cuts with the gallery, clerestory and vault above it. The upper walk steps back into terraces, slotted barrels and lanterns. Only the public thresholds are aligned, not the final roof heights. Never clip the upper page at 30 m: `lantern` plot (221, 495) has an entire crown rib above this boundary.

Five return flights link six elevations. On a dry axis, pass from the coffered hall into the stair court. A long side stair reaches the lowest chambers without going around the main stair tower. The underground crossing and shoreline are independent: the same crossing can overlook water or a dry stone forecourt. Long banks have space for a separate stair behind a double-height opening. The depth of the upper basins constrains the headroom of these returns. Darkness and the view back up the steps come from the openings, not a lighting switch.

The 32 m streaming pages index geometry in 4 m bins. A wall or vault crossing a bin retains its complete cross-section. The worker transfers local shape rows and per-bin ranges. The shader and walking capsule evaluate the same oriented arch, annulus, stair tread and water surface. [CPU intersections](../../../public/games/strata-courts/spatial-native.js) · [WebGPU intersections](../../../public/games/strata-courts/sdf-scene.wgsl)

Arrival is on dry stone in the generated estate. Water and footfalls are synthesized after a player gesture. Water direction, distance and obstruction come from the resident geometry. Six axial rays measure the enclosure; four upward diagonals distinguish an oculus from an open terrace. Water is located on the actual shore, excluding submerged supports, and filtered through obstructions. Wet treads alter the footfall spectrum and leave five progressively drier steps. [Soundscape](../../../public/games/strata-courts/soundscape.js)

## Light transport and reconstruction

Six *logical stages*, not six dispatches. Pass order, actual allocation sizes, internal resolution and the adapter's timing support are available in diagnostics. The [lighting kernels](../../../public/games/strata-courts/sdf-light.wgsl), [frame kernels](../../../public/games/strata-courts/sdf-frame.wgsl) and [compute scheduler](../../../public/games/strata-courts/sdf-gpu.js) have no raster fallback. The last compute dispatch writes a storage texture. Daylight enters through the oculus, open courts and vault slots. Two band-limited scales of solid limestone grain modulate stone albedo, roughness and the shading normal. The noise gradient is evaluated from the same eight mineral samples as its value, in page-relative coordinates. The water surface refracts towards the submerged bed, reflects the resident architecture and contributes caustics at its own elevation.

| Stage | What it produces |
| --- | --- |
| Primary | Jittered camera hit, `r32float` ray distance (−1 for a miss) and octahedral surface normal, from chunk/octant/cell traversal. |
| Surface cache | A bounded set of visible surface points updates a 4-way, 262,144-entry world-space table. A key combines 1 m position and dominant normal orientation. Keys and aged estimates are published only after the previous field has been read. |
| Transport | Independent area-sun visibility and a cosine-sampled indirect path, with secondary sunlight and cache return. Still water reflects the scene, transmits light to the bed and attenuates it by depth. |
| SVGF | Reprojected direct/indirect scalar radiance, second moment and age. Three edge-stopped à-trous scales (four at high quality when still) smooth GI; direct light is filtered only at the two smallest scales. |
| HDR | Sky visibility at the end of miss rays, a three-level highlight pyramid and a 16×16 log-average light meter. |
| Resolve | Reprojected, neighbourhood-clamped temporal antialiasing, soft bloom, exposure and a neutral photographic shoulder with sRGB encoding. |

When the camera, projection and loaded geometry are identical, the resolve integrates jittered coverage at the same pixel. This keeps thin piers and far arches from flickering between light and black. Camera movement or a page change immediately returns to geometry-checked reprojection. In reduced GI modes, water reflection and bed rays use a rotating 2×2 footprint; shoreline coverage stays at the primary resolution and donors on a different water plane are rejected. The last motion tier rotates diffuse samples over 3×3 footprints without allocating another history. Stopping restores 2×2 GI at that tier.

Streaming a district in or out updates coverage without clearing the radiance cache or restarting otherwise valid temporal history. The rank tile is permuted per dispatch tile, including when GI runs at reduced resolution, rather than repeating the same samples every 16 pixels.

A cache is an approximation to repeated diffuse transport, not proof of unlimited exact bounces or of zero leakage for every geometry. The first quality reduction subsamples **GI only**. More expensive scenes can trigger smaller internal sizes. Do not equate adaptive output, queue latency or a single captured frame with full-resolution 60 FPS.

## Inspect and capture

`?seed=sun-court&debug=1` enables the debug HUD, plan and generation timings. Pause → **Sample center** compares an unjittered GPU hit with the resident CPU word. **Export JSON** records the camera, selected cell, topology, stream state and last frame. An unchecked face is not a mismatch. The English and Chinese entries use one [mode catalog](../../../src/data/site/strata-courts.yml); `B` / `Shift+B` cycles and `V` compares with lit.

- `geometry`, `normals`, `cells`, `zebra`, `modules`, `solids`, `depth`, `weld`, `entry` isolate geometry; `coverage` distinguishes missing from loaded space; `traversal` (`inspect=steps` alias) shows ray traversal cost.
- `direct`, `indirect`, `radiance-cache`, `raw-gi`, `variance` separate lighting estimation, storage and filtering. Dark regions in `raw-gi` are **not** necessarily dark after convergence. Diagnostic false colours are not used in gameplay.
- `column-assembly` and `column-quadrants` show ownership and base/shaft/capital. Metric page exports include the selected bin’s complete shape rows, collision clearance and streaming status.

The [capture CLI](../../../scripts/games/strata-courts/strata-courts-capture.py) accepts a built site (`--site`) or a base URL and automatically adds `debug=1&capture=1&no-pointer-lock`. Install Playwright, a WebGPU-capable Chromium and Pillow for browser checks. `--chromium` chooses a local executable. Run from the repository root:

```sh
python -B scripts/games/strata-courts/strata-courts-capture.py --site <built-site> --list-modes
python -B scripts/games/strata-courts/strata-courts-capture.py --site <built-site> --seed sun-court --modes lit,direct,indirect,radiance-cache,raw-gi,variance,geometry,normals --frames 32 --inspect --out <empty-directory>
```

`prepare({camera, width, height, radius, frames, ...})` pins immutable pages and a fixed pose. `frames` is 1–128 (default 32) for transport convergence. Use `--radius 0..2` or repeat `--district CX CY CZ` for explicit coverage; `--position X Y Z --look-at X Y Z` uses metres; `--vertex` and `--cell` use lattice coordinates. `--mobile` selects reduced GI, `--source live` freezes current residency and `--replay` reads a saved pose and settings. The CLI writes a manifest, optional audit JSON and one UI-free PNG per mode into a **new or empty** directory. A failed run has no completed manifest.

For batches use `--batch` with `{"schemaVersion":1,"scenarios":[{"name":"entry","seed":"sun-court"},{"name":"alternative","seed":"cistern"}]}`; scenario fields override shared flags. To survey the coffered entrance, daylight stair, undercroft, roofscape and wet courts in two generated neighbourhoods (no test blueprints), run `node scripts/games/strata-courts/strata-courts-views.mjs sun-court cistern > <batch-file>` and pass that file to the CLI. For direct automation wait for `#game[data-state=ready]` and `window.strataCourtsDiagnostics`. Its `describe`, `prepare`, `capture({sceneId,mode})`, `inspect({sceneId})`, `inspectLive` and `close` operations do not change the player's camera. Call `close()` after the last readback.

## Cursor-safe QA / 防抢鼠标

**Headless is not desktop isolation.** Playwright events can be trusted browser events. The [entry](../../../public/games/strata-courts/app.js) skips native pointer lock for WebDriver, localhost, loopback, `file:` and `?no-pointer-lock`. All automation must additionally disable `Element.prototype.requestPointerLock` with a **context init script before navigation** and fail on an attempted lock. Never mask `navigator.webdriver`, hook the desktop mouse or test real lock on the host. Use a separate VM or Linux virtual display for real pointer-lock testing. Keyboard/drag and [shared input](../../../public/games/shared/navigation.js) still work.

## Measured performance

Chromium, 1920×1080 viewport, DPR 1, RTX 3050 Ti Laptop (driver reports **8192 MiB**). The canvas shares the viewport with the site header. The live title measures the motion budget before play without reducing its primary resolution. The two 120-frame windows below used 1056×553 internal pixels, with a 3×3 rotating diffuse footprint. These are measured canvas **submissions**, not native-1080p GPU times or proof about individual presented frames.

| Arrival seed | Travel in running window | Running / turning submissions/s | p95 interval, running / turning |
| --- | --- | --- | --- |
| `0` | 7.73 m | 59.98 / 60.04 | 17.3 / 17.2 ms |
| `sun-court` | 7.73 m | 60.04 / 60.03 | 17.3 / 17.1 ms |
| `cistern` | 5.57 m | 60.03 / 60.03 | 17.1 / 17.2 ms |
| `terrace` | 7.04 m | 60.03 / 60.03 | 17.3 / 17.1 ms |
| `lantern` | 7.57 m | 60.02 / 60.01 | 17.2 / 17.2 ms |

A separate continuous `sun-court` keyboard run covered 120.35 m and four signed pages from the coffered hall, through the stair court and down to the submerged floor. From the first movement it recorded 1,772 submissions at 60.03/s (17.2 ms p95, 17.8 ms maximum interval). This is one route, not a guarantee of a minimum across all paths.

At a pinned 1920×1080 with half-resolution GI, the `sun-court` benchmark measured 24.64 ms median and 27.85 ms p95 GPU time over 48 frames. This does **not** sustain native-resolution 60 FPS. The Dawn residency test uploaded 2,304 pages over 8.19 km with 187,432,940 bytes of explicit buffers and textures throughout. That test measures allocations, not a long-duration walk or total driver residency on a 4 GB machine. Cold browser shader compilation can take several seconds.

```sh
python -B scripts/games/strata-courts/strata-courts-live-profile.py <url> --run --forward --seed sun-court
python -B scripts/games/strata-courts/strata-courts-live-profile.py <url> --crypt
node scripts/games/strata-courts/strata-courts-benchmark.mjs --half-gi --width 1920 --height 1080 --frames 48 --seed sun-court
```

## Build and verification

Hosting serves four fingerprinted ESM files. The app, district worker and compute renderer are separate; detailed diagnostics loads on demand. The [builder](../../../scripts/games/strata-courts/strata-courts-bundles.py) embeds the same three WGSL sources used in development as a gzip packet, verifies byte-for-byte browser-native decompression at build time, rejects raster stages and checks the published payload. It bundles [shared capture helpers](../../../public/games/shared/frame-capture.mjs) without adding a network request. The renderer copies mapped RGBA bytes; DOM canvas PNG encoding, the Base64 return format and the [shared file download](../../../public/games/shared/game-runtime.mjs) for diagnostic JSON remain in lazy diagnostics.

```sh
python -B scripts/games/strata-courts/strata-courts-bundles.py --write
python -B scripts/site/release/asset-versions.py --write
python -B scripts/games/strata-courts/strata-courts-bundles.py --check
python -B scripts/site/release/asset-versions.py
node --test scripts/games/strata-courts/*.test.mjs scripts/site/reuse/world-hash.test.mjs
python -B scripts/games/strata-courts/strata-courts-capture-test.py --browser
npm run build -- --outDir <built-site>
python -u -B scripts/site/preview/serve-site.py <built-site> --port 0
# In another shell, with the printed loopback URL:
python -B scripts/games/strata-courts/strata-courts-smoke.py <url>
python -B scripts/games/strata-courts/strata-courts-joints-smoke.py <url>
# Focus on shipped desktop/mobile pages, JSON export and detached capture:
python -B scripts/games/strata-courts/strata-courts-joints-smoke.py <url> --game-only
```

For native WGSL readbacks and the repeatable 1080p benchmark, point `STRATA_DAWN` at the ESM URL of a separately installed `webgpu` package (`file:///.../node_modules/webgpu/index.js`). This is **test-only**. Run `node scripts/games/strata-courts/strata-courts-benchmark.mjs --frames 48 --max-ms 12` on otherwise idle hardware. It reports adapter identity, resolution, verified passes, allocation bytes and a distribution of queue completion and GPU timestamp durations. The benchmark accepts `--replay <inspect.json>` to keep camera, loaded districts and far limit fixed; its page checksum also distinguishes changes to the generated world. An unavailable timestamp is `null`, not zero. The test target is an RTX 3050 Ti, not a software adapter.
