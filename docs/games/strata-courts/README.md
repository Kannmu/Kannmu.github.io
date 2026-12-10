# Strata Courts / 叠庭之城

First-person exploration at `/games/strata-courts/` and `/games/strata-courts/zh/`. The title is the live game camera, not an image or a separate scene. Click it to walk; drag to look when pointer lock is unavailable. WebGPU is required. No external model, triangle mesh or surface texture is downloaded. The social/catalog covers are not runtime assets. General site requirements: [game guide](../../../scripts/games/README.md).

## Where the architecture comes from

- **Bulk material:** the [macro field](../../../public/games/strata-courts/world-native-macro.js) samples four channels of seed-hashed, domain-warped 3D gradient noise (28, 56, 112 m). Enclosure, verticality, hydro and axiality influence the local wave. Exterior relief is a continuous watershed, not a tiled courtyard plan. A completely empty origin page is legal.
- **Construction:** Each [canonical bay](../../../public/games/strata-courts/kit-catalog.js) declares four horizontal interfaces and two vertical interfaces, route lanes and support. Outside faces can resolve to blind masonry, a guarded terrace, a narrow arch, or a coupled two-storey loggia. Joining two upper empty bays is distinct from exposing a walkway to a drop. D4 turns/reflections expand them. [Rules](../../../public/games/strata-courts/world-native-rules.js) compile compatibility and check safe completion witnesses. [Region ownership](../../../public/games/strata-courts/world-native.js) fixes corners, edges and faces before solving the volume; reciprocal sockets constrain flights, portals and tall rooms. Buildings are not instantiated after collapse.
- **Bounded solving:** weighted search is the usual path. A boundary may only export requests for which the next region has a compatible completion. When search runs out of retries, that region uses the certified module table, keeps the already-owned cells, and checks its original domains and internal faces before publishing. The diagnostic JSON reports `generation.certifiedCompletions`; a nonzero count is not an empty or skipped page.
- **Coordinates:** a chunk is 8³ cells, 32 m on each side. Each 4 m cell is *centred* on its lattice coordinate; cell zero starts at −2 m, not zero. Each 16-bit word encodes prototype, quarter turn, mirror and local variation. Zero denotes air. Workers transfer the 1 KiB tile volume, occupied indices and an octant mask. [Streaming](../../../public/games/strata-courts/stream-native.js) prioritizes collision pages and measures the distance to missing pages on all three axes.
- **Geometry:** the [kit compiler](../../../public/games/strata-courts/sdf-kit.js) interns two-`vec4f` instructions. The [GPU scene](../../../public/games/strata-courts/sdf-scene.wgsl) and [CPU intersector](../../../public/games/strata-courts/spatial-native.js) use the same coefficient table: solid slabs, carved arch walls, barrel and groin vaults, coffers, piers, optical water and separate stair/parapet sections. Open hall sockets do not add supports. Two adjoining flights each rise 2 m in 4 m of run. Water is not solid; the pool bed and banks are. The plan reads the same oriented sockets as navigation.
- **Arrival and sound:** [spawn survey](../../../public/games/strata-courts/world-native-spawn.js) ranks connected dry stands, checks the floor and standing capsule, then measures central, oblique and overhead sightlines. An uninhabitable page causes a deterministic [outward search](../../../public/games/strata-courts/district-native-job.js), not a change to the world. [Soundscape](../../../public/games/strata-courts/soundscape.js) traces six rays and blends short, hall and shaft stereo impulse responses; audio starts only on a user gesture.

## Light transport and reconstruction

Six *logical stages*, not six dispatches. Pass order, actual allocation sizes, internal resolution and the adapter's timing support are available in diagnostics. The [lighting kernels](../../../public/games/strata-courts/sdf-light.wgsl), [frame kernels](../../../public/games/strata-courts/sdf-frame.wgsl) and [compute scheduler](../../../public/games/strata-courts/sdf-gpu.js) have no raster fallback. The last compute dispatch writes a storage texture. Daylight enters through polygon-free vault openings: in the pool's three-level oculus chain both the shaft neck and the crown are groin shells with an axial cut, not flat rings. A long nave owns half an archivolt at each axial joint; two adjacent halves make one transverse frame rather than two rows of interior posts.

| Stage | What it produces |
| --- | --- |
| Primary | Jittered camera hit, `r32float` ray distance (−1 for a miss) and octahedral surface normal, from chunk/octant/cell traversal. |
| Surface cache | A bounded set of visible surface points updates a 4-way, 262,144-entry world-space table. A key combines 1 m position and dominant normal orientation. Keys and aged estimates are published only after the previous field has been read. |
| Transport | Independent area-sun visibility and a cosine-sampled indirect path, with secondary sunlight and cache return. Still water reflects the scene, transmits light to the bed and attenuates it by depth. |
| SVGF | Reprojected direct/indirect scalar radiance, second moment and age. Three edge-stopped à-trous scales smooth GI; direct light is filtered only at the two smallest scales. |
| HDR | Distance/coverage fade, a three-level highlight pyramid and a 16×16 log-average light meter. |
| Resolve | Reprojected, neighbourhood-clamped temporal antialiasing, soft bloom, exposure and a neutral AgX/sRGB output. |

Streaming a district in or out updates coverage without clearing the radiance cache or restarting otherwise valid temporal history. The rank tile is permuted per dispatch tile, including when GI runs at reduced resolution, rather than repeating the same samples every 16 pixels.

A cache is an approximation to repeated diffuse transport, not proof of unlimited exact bounces or of zero leakage for every geometry. The first quality reduction subsamples **GI only**. More expensive scenes can trigger smaller internal sizes. Do not equate adaptive output, queue latency or a single captured frame with full-resolution 60 FPS.

## Inspect and capture

`?seed=sun-court&debug=1` enables the debug HUD, plan and generation timings. Pause → **Sample center** compares an unjittered GPU hit with the resident CPU word. **Export JSON** records the camera, selected cell, topology, stream state and last frame. An unchecked face is not a mismatch. The English and Chinese entries use one [mode catalog](../../../src/data/site/strata-courts.yml); `B` / `Shift+B` cycles and `V` compares with lit.

- `geometry`, `normals`, `cells`, `zebra`, `modules`, `solids`, `depth`, `weld`, `entry` isolate geometry; `coverage` distinguishes missing from loaded space; `traversal` (`inspect=steps` alias) shows ray traversal cost.
- `direct`, `indirect`, `radiance-cache`, `raw-gi`, `variance` separate lighting estimation, storage and filtering. Dark regions in `raw-gi` are **not** necessarily dark after convergence. Diagnostic false colours are not used in gameplay.
- `column-assembly` and `column-quadrants` show ownership and base/shaft/capital. The World panel checks the loaded face sockets, coupled bays, support and connectivity.

The [capture CLI](../../../scripts/games/strata-courts/strata-courts-capture.py) accepts a built site (`--site`) or a base URL and automatically adds `debug=1&capture=1&no-pointer-lock`. Install Playwright, a WebGPU-capable Chromium and Pillow for browser checks. `--chromium` chooses a local executable. Run from the repository root:

```sh
python -B scripts/games/strata-courts/strata-courts-capture.py --site <built-site> --list-modes
python -B scripts/games/strata-courts/strata-courts-capture.py --site <built-site> --seed sun-court --modes lit,direct,indirect,radiance-cache,raw-gi,variance,geometry,normals --frames 32 --inspect --out <empty-directory>
```

`prepare({camera, width, height, radius, frames, ...})` pins immutable pages and a fixed pose. `frames` is 1–128 (default 32) for transport convergence. Use `--radius 0..2` or repeat `--district CX CY CZ` for explicit coverage; `--position X Y Z --look-at X Y Z` uses metres; `--vertex` and `--cell` use lattice coordinates. `--mobile` selects reduced GI, `--source live` freezes current residency and `--replay` reads a saved pose and settings. The CLI writes a manifest, optional audit JSON and one UI-free PNG per mode into a **new or empty** directory. A failed run has no completed manifest.

For batches use `--batch` with `{"schemaVersion":1,"scenarios":[{"name":"entry","seed":"sun-court"},{"name":"alternative","seed":"cistern"}]}`; scenario fields override shared flags. To survey actual pool, court and nave poses in two generated neighbourhoods (no test blueprints), run `node scripts/games/strata-courts/strata-courts-views.mjs sun-court cistern > <batch-file>` and pass that file to the CLI. For direct automation wait for `#game[data-state=ready]` and `window.strataCourtsDiagnostics`. Its `describe`, `prepare`, `capture({sceneId,mode})`, `inspect({sceneId})`, `inspectLive` and `close` operations do not change the player's camera. Call `close()` after the last readback.

## Cursor-safe QA / 防抢鼠标

**Headless is not desktop isolation.** Playwright events can be trusted browser events. The [entry](../../../public/games/strata-courts/app.js) skips native pointer lock for WebDriver, localhost, loopback, `file:` and `?no-pointer-lock`. All automation must additionally disable `Element.prototype.requestPointerLock` with a **context init script before navigation** and fail on an attempted lock. Never mask `navigator.webdriver`, hook the desktop mouse or test real lock on the host. Use a separate VM or Linux virtual display for real pointer-lock testing. Keyboard/drag and [shared input](../../../public/games/shared/navigation.js) still work.

## Measured limits (RTX 3050 Ti Laptop, D3D12 581.29)

**Native 1080p with full-resolution GI does not meet the 12 ms target.** At `sun-court` spawn with 27 resident pages, a 48 m primary limit and a slow pan (32 warm frames + 60 measured), GPU timestamp p50/p95 were **25.36/26.87 ms**. Primary was 1.77 ms, cache update 0.13 ms, direct 1.25 ms and full-resolution GI 17.50 ms (pass medians). The two G-buffers use 49,766,400 bytes total; the surface table uses 4,194,304 bytes, plus 524,288 bytes of cache work storage. The full-frame renderer owns 4,805,404 buffer bytes and 177,662,160 texture bytes, excluding the presentation target and driver overhead.

| Primary / GI | GPU p50 / p95 | Queue completion p50 / p95 |
| --- | ---: | ---: |
| 1920×1080 / 1920×1080 | 25.36 / 26.87 ms | 25.63 / 98.54 ms |
| 1920×1080 / 960×540 | 13.24 / 13.96 ms | 13.32 / 14.12 ms |
| 1612×907 / 806×454 | 9.50 / 10.35 ms | 9.77 / 10.65 ms |

Separately, the [guarded live test](../../../scripts/games/strata-courts/strata-courts-live-profile.py) held actual turn input at a 1920×1080 browser viewport. The last 120 completed frames averaged **60.03 submissions/s at 1459×820 internal resolution**, with a 17.0 ms p95 interval and an 11.4 ms p95 queue completion. This is the adaptive result, not a native 1080p claim. Longer runs, other seeds and mobile GPUs require their own measurements. In very dark interiors convergence is slow; sparse cache coverage can still produce local brightness variation in reflections. Checking many views is not a proof of artifact-free transport everywhere.

## Build and verification

Hosting serves four fingerprinted ESM files. The app, district worker and compute renderer are separate; detailed diagnostics loads on demand. The [builder](../../../scripts/games/strata-courts/strata-courts-bundles.py) embeds the same three WGSL sources used in development as a gzip packet, verifies byte-for-byte browser-native decompression at build time, rejects raster stages and checks the published payload. It bundles [shared capture helpers](../../../public/games/shared/frame-capture.mjs) without adding a network request. The renderer copies mapped RGBA bytes; DOM canvas PNG encoding, the Base64 return format and the [shared file download](../../../public/tools/shared/runtime.js) for diagnostic JSON remain in lazy diagnostics.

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
