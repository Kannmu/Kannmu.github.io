# Strata Courts / 叠庭之城

Open `/games/strata-courts/` in English or `/games/strata-courts/zh/` in Simplified Chinese. The scene behind the title is the view you start from. Wait for it to load, then click **Enter**. Use `WASD` or the arrow keys to walk. If the mouse is unlocked, drag on the scene to look around. To enter a different layout, press `Esc`, enter a **World seed**, and choose **Open**.

The game needs a browser with WebGPU. The renderer builds the scene without downloading an external model, triangle mesh or surface texture. The directory entry uses a shared SVG motif. The game renderer does not load catalog artwork. General site requirements: [game guide](../../../scripts/games/README.md).

The architecture and lighting notes below describe the earlier build shown in the cover art. The current game accepts the same seed strings, but their starting layouts can differ. The current pause menu includes **Exposure** and **Footsteps**.

## Where the architecture comes from

The survey is in metres. Two warped, signed axes define unequal plots. Neighbours own one shared wall per boundary and agree on public sills. Within each 4–6 by 4–6 plot catchment a keyed selection without replacement reserves a dry axis, drum, water nave and stepped basin. Local proportions and a slower watershed field govern the other sites. These are constraints on spans and water levels, not room assets or a list of scenes to cycle through. Try `0` or `sun-court` for the coffered entrance, `cistern` for a rotunda, `terrace` for a water nave and `lantern` for a stepped court.

[The generator](../../../public/games/strata-courts/court-world.js) lays out the stair spine, landings, light wells and bridge first. The longer stair wing can open through several levels, with the decks widening around the void. A wall station shares its cuts with the gallery, clerestory and vault above it. The upper walk steps back into terraces, slotted barrels and lanterns. Only the public thresholds are aligned, not the final roof heights. Never clip the upper page at 30 m: `lantern` plot (221, 495) has an entire crown rib above this boundary.

Five return flights link six elevations. On a dry axis, pass from the coffered hall into the stair court. A long side stair reaches the lowest chambers without going around the main stair tower. The underground crossing and shoreline are independent: the same crossing can overlook water or a dry stone forecourt. Long banks have space for a separate stair behind a double-height opening. The depth of the upper basins constrains the headroom of these returns. Darkness and the view back up the steps come from the openings, not a lighting switch.

The 32 m streaming pages index geometry in 4 m bins. A wall or vault crossing a bin retains its complete cross-section. The worker transfers local shape rows and per-bin ranges. The shader and walking capsule evaluate the same oriented arch, annulus, stair tread and water surface. [CPU intersections](../../../public/games/strata-courts/spatial-native.js) · [WebGPU intersections](../../../public/games/strata-courts/sdf-scene.wgsl)

Arrival is on dry stone in the generated estate. Water and footfalls are synthesized after a player gesture. Water direction, distance and obstruction come from the resident geometry. Six axial rays measure the enclosure; four upward diagonals distinguish an oculus from an open terrace. Water is located on the actual shore, excluding submerged supports, and filtered through obstructions. Wet treads alter the footfall spectrum and leave five progressively drier steps. [Soundscape](../../../public/games/strata-courts/soundscape.js)

## Light transport and reconstruction

The game integrates **one linear radiance**, not RGB converted to grey at the end. In an achromatic world every interface multiplies the same scalar in all three channels. Integrating a path once and broadcasting the display value is therefore exact for that colour model. Vector components in the light buffers denote statistics or separate optical paths, never colour. Only diagnostic palettes use hue. [Lighting](../../../public/games/strata-courts/sdf-light.wgsl) · [Frame](../../../public/games/strata-courts/sdf-frame.wgsl) · [Scheduler](../../../public/games/strata-courts/sdf-gpu.js)

- **Intersection.** Metric pages have already placed and oriented the solids. At upload, pack the first row and count minus one into 20+12 bits per 4 m cell; zero is empty. The `COURT` specialization steps integer cells with a torus offset per page. Recompute boundary times from integer faces, advance all ties and stop at the first missing page. Stepped openings are the union of three nested extrusions. Normals follow the active constraints, not six extra field evaluations. The D4 catalogue is supplied only by test fixtures. Primary depth stays `r32float`. One `r32uint` holds the signed octahedral normal (11+11), primitive code (7) and microstate (3); a miss reuses the low bits for the known distance.
- **Daylight.** `SUN_POWER` is direct normal irradiance. A uniformly bright disk of angular radius α has radiance `SUN_POWER / (π sin² α)`. Sample its visibility separately from diffuse directions; only primary and specular paths see the disk itself. The sky integrates single scattering in a plane-parallel atmosphere. Two band-limited scales of solid limestone use the analytic gradient of the same eight mineral samples per scale. Grain modulates diffuse albedo and microfacet roughness, not exposure.
- **Diffuse transport.** Sample with density `cos(θ)/π`; it cancels the Lambertian cosine and π. Every 4×4 block stratifies the cosine disk in two equal-area rings and eight azimuths. A fixed per-8×8 scramble and a common R2 rotation let neighbouring lanes trace related directions without rotating the same coordinate twice. Evaluate a real secondary solar segment even on a cache miss. Cache irradiance divided by π, not a second copy of local direct sunlight. A bounded cohort follows path vertices off camera. Four-way election and publication separate readers and writers. The 262,144-entry table distinguishes parallel treads, wet and dry surfaces, tangent slopes and plane offsets. A valid zero is not an empty slot. Incomplete paths can illuminate the current view provisionally but cannot publish an uncertified sample.
- **Water.** Trace reflection and Snell transmission independently. Reuse only the diffuse estimate at a confirmed reflected hit; recompute the directional BRDF. Both submerged legs obey the same Beer extinction per metre. Account for projected area on entry and the index-squared radiance change on exit. For diffuse receivers cache the cosine moment of outgoing water radiance using Fresnel branch sampling. A separate image ray locates the first pool under a receiver, checks the solar segment and estimates first-order wave focusing from the ray-map Jacobian.
- **Reconstruction.** Reproject only matching geometry. Merge weighted means and centered variances using the between-means term `t(1−t)(μ₁−μ₂)²`, avoiding cancellation in binary16. Share a 20×12 tile including halo per 16×8 filter group. Feed only the first geometry-guided diffuse scale back into history. Its sparse stride crosses the rotating footprint into another phase. Larger scales also weight by variance. Bootstrap direct penumbrae separately. Stable projections integrate subpixel coverage in place; movement or streaming changes trigger checked reprojection.
- **Storage and resolve.** Reuse the current history, filter, HDR and TAA targets in disjoint dispatches. Changing GI sampling density does not allocate textures. Reduced modes rotate 2×2 water samples with full-resolution shoreline checks, and 2×2 or 3×3 diffuse samples. HDR and TAA are scalar `r32float`. A 16×16 log-average meter adapts in stops, then the resolve applies bloom, a photographic shoulder and sRGB encoding once before writing equal R, G and B.

This is finite-range, sampled transport. The diffuse cache, single scattering, wave focusing and temporal reconstruction are approximations. The visible boundary of incomplete geometry uses an overhead test and a lower-hemisphere diffuse sky response only for primary misses. It is not a light source in the solver. Very dark rooms can show sampling noise during convergence. Use `--radius 2` to inspect distant openings; the renderer never draws resident islands through unknown pages.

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

RTX 3050 Ti Laptop, Dawn D3D12 driver 32.0.15.8129. Each row pins the **primary** at 1920×1080, a deterministic pan, 27 pages, 48 m far limit, one diffuse ray per GI sample, three spatial passes, 12 warm-up frames and 48 measured frames. Before/after pairs used identical page SHA-256, pose, budgets and hardware. Times are GPU timestamps in ms, not queue completion or presented frames.

| Seed | GI grid | Previous median | Median | p95 |
| --- | --- | ---: | ---: | ---: |
| `sun-court` | 960×540 | 23.07 | 12.19 | 14.02 |
| `cistern` | 960×540 | 35.06 | 16.97 | 18.55 |
| `terrace` | 960×540 | 31.65 | 15.99 | 17.76 |
| `lantern` | 960×540 | 26.41 | 13.89 | 15.60 |
| `sun-court` | 1920×1080 | 53.08 | 18.94 | 20.64 |

Explicit buffer and texture allocations including timestamp buffers fell from 187,433,964 to 133,157,700 bytes with half GI. Full GI uses the same storage. Without timing buffers, 2,304 page uploads over 8.19 km held at 133,156,676 bytes; this excludes driver allocations. Cold browser shader compilation can take several seconds.

Separate Chromium runs at 1920×1080 viewport, DPR 1, measured the last 120 canvas **submissions** while running and turning. The adaptive controller used a 2×2 diffuse footprint for both seeds. `sun-court` used 1459×764 internal pixels, 60.02 / 60.03 submissions/s and 17.2 / 17.3 ms p95 intervals. `cistern` used 1056×553 pixels, 60.02 / 60.01 submissions/s and 17.2 / 17.2 ms p95. This is not a guarantee of native 1080p at 60 FPS.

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

For native WGSL readbacks and the repeatable 1080p benchmark, point `STRATA_DAWN` at the ESM URL of a separately installed `webgpu` package (`file:///.../node_modules/webgpu/index.js`). This is **test-only**. Run `node scripts/games/strata-courts/strata-courts-benchmark.mjs --frames 48` on otherwise idle hardware. It reports adapter identity, resolution, verified passes, allocation bytes and a distribution of queue completion and GPU timestamp durations. Use `--half-gi` for the first four rows, `--max-ms` for an optional p95 gate and `--replay <inspect.json>` to keep camera, loaded districts and far limit fixed; its page checksum also distinguishes changes to the generated world. An unavailable timestamp is `null`, not zero. The test target is an RTX 3050 Ti, not a software adapter.
