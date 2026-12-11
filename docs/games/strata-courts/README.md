# Strata Courts / 叠庭之城

First-person exploration at `/games/strata-courts/` and `/games/strata-courts/zh/`. The title is the live game camera, not an image or a separate scene. Click it to walk; drag to look when pointer lock is unavailable. WebGPU is required. No external model, triangle mesh or surface texture is downloaded. The directory entry uses a shared SVG motif; the game renderer does not load catalog artwork. General site requirements: [game guide](../../../scripts/games/README.md).

## Where the architecture comes from

Plots are surveyed in metres. A broad catchment field and the proportions of the local site determine whether its main floor is dry or carries water. A dry axis runs from a coffered vestibule, past side chambers, into an open stair court. In a wet district the same public galleries can overlook a column-ringed drum, a barrel-roofed canal or a stepped basin. These are survey descriptions, not loaded room assets. Try `sun-court` for a processional interior, `cistern` for a rotunda, `terrace` for a water nave and `lantern` for a terraced court.

Five return flights connect six walking elevations. Neighbours share sills, not identical floor plates: some mezzanines end behind a giant arch, the highest walk steps back, and the outer curves of the roof vaults remain visible from above. The dry court has a second stair down through two floors to the undercroft. At the bottom a stepped cistern sits under a crossing vault. Real openings, not depth-dependent light or a mood switch, separate the darkest chambers from the daylit return. [Metric generator](../../../public/games/strata-courts/court-world.js)

The 32 m streaming pages index geometry in 4 m bins. A wall or vault crossing a bin retains its complete cross-section. The worker transfers local shape rows and per-bin ranges. The shader and walking capsule evaluate the same oriented arch, annulus, stair tread and water surface. [CPU intersections](../../../public/games/strata-courts/spatial-native.js) · [WebGPU intersections](../../../public/games/strata-courts/sdf-scene.wgsl)

Arrival is on dry stone in the generated estate. Water and footfalls are synthesized after a player gesture. Water direction, distance and obstruction come from the resident geometry. Six acoustic rays control the stereo reverberation sends. Wet treads alter the footfall spectrum and leave five progressively drier steps. [Soundscape](../../../public/games/strata-courts/soundscape.js)

## Light transport and reconstruction

Six *logical stages*, not six dispatches. Pass order, actual allocation sizes, internal resolution and the adapter's timing support are available in diagnostics. The [lighting kernels](../../../public/games/strata-courts/sdf-light.wgsl), [frame kernels](../../../public/games/strata-courts/sdf-frame.wgsl) and [compute scheduler](../../../public/games/strata-courts/sdf-gpu.js) have no raster fallback. The last compute dispatch writes a storage texture. Daylight enters through the oculus, open courts and vault slots. Two band-limited scales of solid limestone grain modulate stone albedo, roughness and the shading normal. The noise gradient is evaluated from the same eight mineral samples as its value, in page-relative coordinates. The water surface refracts towards the submerged bed, reflects the resident architecture and contributes caustics at its own elevation.

| Stage | What it produces |
| --- | --- |
| Primary | Jittered camera hit, `r32float` ray distance (−1 for a miss) and octahedral surface normal, from chunk/octant/cell traversal. |
| Surface cache | A bounded set of visible surface points updates a 4-way, 262,144-entry world-space table. A key combines 1 m position and dominant normal orientation. Keys and aged estimates are published only after the previous field has been read. |
| Transport | Independent area-sun visibility and a cosine-sampled indirect path, with secondary sunlight and cache return. Still water reflects the scene, transmits light to the bed and attenuates it by depth. |
| SVGF | Reprojected direct/indirect scalar radiance, second moment and age. Three edge-stopped à-trous scales smooth GI; direct light is filtered only at the two smallest scales. |
| HDR | Sky visibility at the end of miss rays, a three-level highlight pyramid and a 16×16 log-average light meter. |
| Resolve | Reprojected, neighbourhood-clamped temporal antialiasing, soft bloom, exposure and a neutral AgX/sRGB output. |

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

Real browser run, 1920×1080 viewport, DPR 1, RTX 3050 Ti Laptop (driver reports **8192 MiB**). The canvas shares the viewport with the site header. During the measured 120-frame running and turning windows the renderer used 1056×553 pixels. These are canvas **submission** rates, not native-1080p GPU times or proof about every presented frame.

| Arrival seed | Running / turning submissions/s | p95 interval, running / turning |
| --- | --- | --- |
| `sun-court` (19.55 m of sideways travel across a page seam) | 60.04 / 60.03 | 17.3 / 17.3 ms |
| `cistern` | 60.03 / 60.02 | 17.2 / 17.3 ms |
| `terrace` | 60.04 / 60.04 | 17.0 / 17.1 ms |

At a pinned 1920×1080 with half-resolution GI, the `sun-court` benchmark measured 21.30 ms median and 22.74 ms p95 GPU time over 24 frames. This does **not** sustain native-resolution 60 FPS. A Dawn test streamed 1,536 real pages over 8.19 km with 187,432,940 bytes of explicit buffers and textures. Driver residency, long-duration presentation pacing and the 4 GB hardware configuration still require independent measurement. Cold browser shader compilation can take several seconds.

```sh
python -B scripts/games/strata-courts/strata-courts-live-profile.py <url> --run --seed sun-court
```

## Build and verification

Hosting serves four fingerprinted ESM files. The app, district worker and compute renderer are separate; detailed diagnostics loads on demand. The [builder](../../../scripts/games/strata-courts/strata-courts-bundles.py) embeds the same three WGSL sources used in development as a gzip packet, verifies byte-for-byte browser-native decompression at build time, rejects raster stages and checks the published payload. It bundles [shared capture helpers](../../../public/games/shared/frame-capture.mjs) without adding a network request. The renderer copies mapped RGBA bytes; DOM canvas PNG encoding, the Base64 return format and the [shared file download](../../../public/games/shared/game-runtime.mjs) for diagnostic JSON remain in lazy diagnostics.

```sh
python -B scripts/games/strata-courts/strata-courts-bundles.py --write
python -B scripts/site/release/asset-versions.py --write
python -B scripts/games/strata-courts/strata-courts-bundles.py --check
python -B scripts/site/release/asset-versions.py
node --test scripts/games/strata-courts/*.test.mjs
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
