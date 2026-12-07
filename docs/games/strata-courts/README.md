# Strata Courts / 叠庭之城

First-person exploration at `/games/strata-courts/` and `/games/strata-courts/zh/`. The title is the live game camera, not an image or a separate scene. Click it to walk; drag to look when pointer lock is unavailable. WebGPU is required. No external model, triangle mesh or surface texture is downloaded. The social/catalog covers are not runtime assets. General site requirements: [game guide](../../../scripts/games/README.md).

## Where the architecture comes from

- **Bulk material:** the [macro field](world-native-macro.js) carves a horizontally unbounded stone volume with warped 3D Voronoi courts. Jittered sites on a rotated, smoothly sheared covering bound the horizontal distance to a daylight throat; the broad part of each court is 3–7 storeys deep. The narrower throat continues to the foundation. The vertical playable band is finite: the foundation is solid, and there is real sky above the roof. Horizontal proximity to a well is **not** a guarantee that a given room sees the sun. Wet bays follow connected contours on common horizontal water levels; the [water audit](dual-audit.js) checks the oriented optical surfaces, not just adjacent wet labels.
- **Construction:** Each [canonical bay](kit-catalog.js) declares four horizontal interfaces and two vertical interfaces, route lanes and support. Outside faces can resolve to blind masonry, a guarded terrace, a narrow arch, or a coupled two-storey loggia. Joining two upper empty bays is distinct from exposing a walkway to a drop. D4 turns/reflections expand them. [Rules](world-native-rules.js) compile compatibility and check safe completion witnesses. [Region ownership](world-native.js) fixes corners, edges and faces before solving the volume; reciprocal sockets constrain flights, portals and tall rooms. Buildings are not instantiated after collapse.
- **Bounded solving:** weighted search is the usual path. A boundary may only export requests for which the next region has a compatible completion. When search runs out of retries, that region uses the certified module table, keeps the already-owned cells, and checks its original domains and internal faces before publishing. The diagnostic JSON reports `generation.certifiedCompletions`; a nonzero count is not an empty or skipped page.
- **Coordinates:** a chunk is 8³ cells, 32 m on each side. Each 4 m cell is *centred* on its lattice coordinate; cell zero starts at −2 m, not zero. Each 16-bit word encodes prototype, quarter turn, mirror and local variation. Zero denotes air. Workers transfer the 1 KiB tile volume, occupied indices and an octant mask. [Streaming](stream-native.js) prioritizes collision pages and measures the distance to missing pages on all three axes.
- **Geometry:** the [kit compiler](sdf-kit.js) interns two-`vec4f` instructions. The [GPU scene](sdf-scene.wgsl) and [CPU intersector](spatial-native.js) consume identical sphere, cylinder, arch, plane and stair coefficients. The catalog includes closed and oculus domes, load-bearing arched bridge understructures, recessed blind arches, two-storey loggias, slit skylights and paired wide flights. Water is optical, while its banks and bed are solid. Physical ray tests include rotated and mirrored seams, as well as standing and walking the full 24 risers.
- **Arrival and sound:** [spawn survey](world-native-spawn.js) ranks connected dry stands, checks the floor and standing capsule, then measures central, oblique and overhead sightlines. An uninhabitable page causes a deterministic [outward search](district-native-job.js), not a change to the world. [Soundscape](soundscape.js) traces ten head-relative directions up to 32 m; its six nearest measured walls drive panned, filtered delay taps. Four stereo reverberators range from 0.45 to 4.20 s. Water sources require a measured optical surface. Walking covers 1.85 m/s at 0.96 m/step, with six drying footsteps after leaving water. Only a player gesture starts audio; pausing detaches the old wet tail.

## Light transport and reconstruction

Six *logical stages*, not six dispatches. Pass order, actual allocation sizes, internal resolution and the adapter's timing support are available in diagnostics. The [lighting kernels](sdf-light.wgsl), [frame kernels](sdf-frame.wgsl) and [compute scheduler](sdf-gpu.js) have no raster fallback. The last compute dispatch writes a storage texture. Daylight enters through polygon-free vault openings: in the pool's three-level oculus chain both the shaft neck and the crown are groin shells with an axial cut, not flat rings. A long nave owns half an archivolt at each axial joint; two adjacent halves make one transverse frame rather than two rows of interior posts.

| Stage | What it produces |
| --- | --- |
| Primary | Jittered camera hit, `r32float` ray distance (−1 for a miss) and octahedral surface normal, from chunk/octant/cell traversal. |
| Surface cache | A 6 MiB, four-way, normal-keyed cache (0.5 m inside 24 m; 1 m coarse/fallback). Before publishing new keys, each elected update starts four cosine paths and samples the solar disk twice. Based on the old field, at most **one** path continues for up to 12 segments, with at most one extra, probability-weighted solar test. This cache-only work discovers diffuse light beyond the first corner. Missing pages lower confidence; immutable page arrivals and evictions do not clear the table or reset frame history. |
| Transport | Native-resolution primary and area-sun rays; alternating 2-phase or 4-phase native GI. A 24 m diffuse hit reads outgoing light through tangent-plane-compatible cache taps rather than tracing a secondary sun ray. Compact temporal/spatial path candidates are rechecked against current geometry. Water has separate reflected and refracted paths. |
| SVGF | Independent direct and indirect temporal means, variances and sample counts. Untraced pixels reuse valid history; new surfaces use same-plane donors. Each wavelet scale prefilters variance over 3×3; first-scale filtered radiance feeds the next frame, separately from the raw-sample statistics. |
| HDR | Distance/coverage fade, a three-level highlight pyramid and a 16×16 meter. It discards the outer 10% at either end of the filtered HDR log-luminance distribution before adapting. |
| Resolve | Reprojected, neighbourhood-clamped temporal antialiasing, soft bloom, exposure and a neutral AgX/sRGB output. |

A cache is an approximation to repeated diffuse transport, not proof of unlimited exact bounces or of zero leakage for every geometry. The first quality reduction subsamples **GI only**. More expensive scenes can trigger smaller internal sizes. Do not equate adaptive output, queue latency or a single captured frame with full-resolution 60 FPS.

## Inspect and capture

`?seed=sun-court&debug=1` enables the debug HUD, plan and generation timings. Pause → **Sample center** compares an unjittered GPU hit with the resident CPU word. **Export JSON** records the camera, selected cell, topology, stream state and last frame. An unchecked face is not a mismatch. The English and Chinese entries use one [mode catalog](../../_data/strata-courts.yml); `B` / `Shift+B` cycles and `V` compares with lit.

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

**Headless is not desktop isolation.** Playwright events can be trusted browser events. The [entry](app.js) skips native pointer lock for WebDriver, localhost, loopback, `file:` and `?no-pointer-lock`. All automation must additionally disable `Element.prototype.requestPointerLock` with a **context init script before navigation** and fail on an attempted lock. Never mask `navigator.webdriver`, hook the desktop mouse or test real lock on the host. Use a separate VM or Linux virtual display for real pointer-lock testing. Keyboard/drag and [shared input](../shared/navigation.js) still work.

## Measured limits

The reference run is the generated `sun-court` spawn, 27 pages, 48 m primary limit, slow pan, 32 warm frames and 60 measured frames. Both native GI patterns keep the primary, direct, SVGF and TAA at 1920×1080. The sample grid is compact storage, **not** a downscaled camera. Times are p50 / p95 milliseconds from real D3D12 query timestamps.

| Physical adapter | Native GI phases | GPU p50 / p95 | Result |
| --- | ---: | ---: | --- |
| RTX 3050 Ti Laptop, NVIDIA 581.29 | 2 | 11.21 / 12.58 | Above the 10.5 / 12 ms target. |
| Same RTX, weak preset | 4 | 9.24 / 10.81 | Above the 6 ms target. |
| Intel UHD Graphics 770, driver 32.0.101.7088 | 4 | 130.29 / 137.17 | Not native 1080p60. |

The 6 MiB world atlas is only one part of the footprint: the native reference preset owns 7,551,248 bytes of buffers and 235,722,960 bytes of textures excluding the presentation target and driver overhead. On the Intel adapter, **537×302 internal** with the four-phase low-budget preset measured 11.93 / 12.52 ms. That is a different image resolution, not evidence for the native target. A separate [cursor-safe live profile](../../../scripts/games/strata-courts/strata-courts-live-profile.py) on NVIDIA recorded 60.03 completed-canvas submissions/s over the last 120 frames of a 360-frame turn at **1766×993 internal**, not native 1080p. A low-power browser preference still selected NVIDIA; the Intel number above is from explicit Dawn adapter selection.

Streaming the cross-page route did not clear the atlas or invalidate frame history. All five frozen motion captures passed the 1/16 spatial and reprojected residual tests; at 1080p the strongest eight-frame ratios were 2.091 and 1.912 respectively (threshold 4). This does **not** establish artifact-free transport. Some naturally generated deep halls remain underlit versus the [independent multi-bounce reference](../../../scripts/games/strata-courts/strata-courts-reference.mjs). A route without enough measurable shadow edges does not certify stable shadows; the additional `cistern` route also contained a measured displacement above the preset threshold. Never infer zero flicker in every scene from a static image or one successful route.

## Build and verification

Hosting serves four fingerprinted ESM files. The app, district worker and compute renderer are separate; detailed diagnostics loads on demand. The [builder](../../../scripts/games/strata-courts/strata-courts-bundles.py) packages compute WGSL and the **module alphabet**, not generated districts. It round-trips the shader packet, verifies all GPU addresses, masks and coefficients byte-for-byte against the development compiler, rejects raster stages and enforces the published-size limits. The deterministic gzip encoder is a release dependency, not a dependency of the game or its development modules.

```sh
python -m pip install --only-binary=:all: zopfli==0.2.3.post1
python -B scripts/games/strata-courts/strata-courts-bundles.py --write
python -B scripts/site/release/asset-versions.py --write
python -B scripts/games/strata-courts/strata-courts-bundles.py --check
python -B scripts/site/release/asset-versions.py
node --test scripts/games/strata-courts/*.test.mjs
python -B scripts/games/strata-courts/strata-courts-capture-test.py --browser
jekyll build --source docs --destination <built-site> --disable-disk-cache
python -u -B scripts/site/preview/serve-site.py <built-site> --port 0
# In another shell, with the printed loopback URL:
python -B scripts/games/strata-courts/strata-courts-smoke.py <url>
python -B scripts/games/strata-courts/strata-courts-joints-smoke.py <url>
```

For native WGSL readbacks, set `STRATA_DAWN` to the ESM URL of a separately installed test-only `webgpu` package (`file:///.../node_modules/webgpu/index.js`); `STRATA_GPU_BACKEND=d3d12` selects Dawn on Windows. Do not count skipped GPU tests as successful verification. On otherwise idle hardware:

```sh
node scripts/games/strata-courts/strata-courts-benchmark.mjs --accept native --warmup 32 --frames 60
node scripts/games/strata-courts/strata-courts-benchmark.mjs --accept weak --warmup 32 --frames 60
node scripts/games/strata-courts/strata-courts-benchmark.mjs --adapter 'Intel(R) UHD Graphics 770' --half-gi --warmup 32 --frames 60
node scripts/games/strata-courts/strata-courts-roam.mjs --out <new-directory> --width 1920 --height 1080
python -B scripts/games/strata-courts/strata-courts-motion-metrics.py <new-directory>
python -B scripts/games/strata-courts/strata-courts-sound-offline-test.py
```

The first two runs pin the same RTX adapter and the same page set. The third explicitly selects a different physical adapter. The report includes raw per-frame GPU timestamps and per-pass distributions; queue completion is reported separately. An unavailable timestamp is `null`, not zero. The [motion audit](../../../scripts/games/strata-courts/strata-courts-motion-metrics.py) requires NumPy, SciPy and Pillow. It tests framebuffer luminance, real residency changes, exposure, same-surface shadow-edge displacement and 2D FFT power at 1/16 versus neighbouring bins and a phase-shuffled null. A lack of visible shadow edges is **not** a measurement of zero jitter.
