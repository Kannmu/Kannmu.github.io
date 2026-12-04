# Kannmu Games / 涵无游戏

Games and Tools are separate catalogs. Add a native game under `docs/games/<id>/` and register it in `docs/_data/games.yml` without a `tool_id`. Cross-listed tools keep their existing URLs.

## Strata Courts / 叠庭之城

First-person exploration at `/games/strata-courts/` and `/games/strata-courts/zh/`. The title overlays the stationary live spawn view; clicking hands the same camera and canvas to the player. There are no imported models or surface textures. The static WebP is a social preview, not a runtime asset. `?seed=sun-court` reproduces the test world.

### Diagnostics / 诊断

- **Render view** groups geometry, assembly, world and lighting views. Press `B` / `Shift+B` to cycle, or `V` to compare with lit. Use stable `inspect=` values, for example `weld` (actual analytic join status), `coverage` (missing districts vs. clear rays) or `edges` (the gameplay supersample mask). The existing `geometry`, `normals`, `cells`, `zebra`, `modules`, `solids` and `depth` values still work. Lighting views isolate the named term rather than applying the final image's tone map.
- **Diagnostics** in Pause or `?seed=sun-court&debug=1` enables the compact HUD and detailed audit. Aim, pause, and select **Sample center** to read the renderer's actual ray hit and compare the GPU and CPU tile words. **Export JSON** records the camera pose, seed, view and audits. Unloaded faces are unchecked, not mismatches. Generation timings are available only for new jobs while diagnostics is enabled; use the URL flag to measure the spawn district. Queue completion includes queueing and callback time, not just GPU execution.

### Add a module / 扩展模块

1. Define the canonical 4 m module, ports, contact patches and load footprint in the [catalog](../../docs/games/strata-courts/kit-catalog.js). The [macro wave](../../docs/games/strata-courts/world-native-macro.js) observes five states at 32 m spacing. Its probabilities influence the [structural observations](../../docs/games/strata-courts/world-native.js); the macro wave does not place rooms.
2. Extend the [six-direction rules](../../docs/games/strata-courts/world-native-rules.js) and test the [dependency-ordered wave](../../docs/games/strata-courts/world-native-support.js). Every observation must admit a completion at its neighbors. Do not retry a failing district, impose a tile count, or reserve an entrance at a chunk boundary. One 32 m chunk contains 512 little-endian 16-bit cells: asset ID, turn and microstate. Zero is air.
3. Update the [SDF shader](../../docs/games/strata-courts/sdf-gpu.js) and [navigation profile](../../docs/games/strata-courts/kit-navigation.js) together when changing a module. The browser does not load a baked architecture archive.

The HTML starts the district worker and device request in parallel. [Streaming](../../docs/games/strata-courts/stream-native.js) prioritizes collision at XYZ joins. The plan and [soundscape](../../docs/games/strata-courts/soundscape.js) read the same modules as the GPU. Sound starts only after a player gesture. `strata-courts-origin-ready`, `strata-courts-first-submit` and `strata-courts-first-gpu-frame` distinguish worker completion, submission and GPU completion in browser performance traces.

### Cursor-safe QA / 浏览器测试防抢鼠标

On 2026-12-01, background Chromium tests for Strata Courts locked the real Windows cursor inside their hidden 1280×800 and 1440×900 viewports. Playwright clicks can pass `isTrusted`, and `headless` is not desktop isolation.

- [Input](../../docs/games/strata-courts/navigation.js) skips native Pointer Lock in WebDriver, on loopback or file previews, and on any game URL with `?no-pointer-lock` (use `&no-pointer-lock` after a seed). Use drag-to-look or the keyboard. Regular players on the live site still get native mouse look.
- [Controls](strata-courts-fps-smoke.py) and [scene](strata-courts-scene-smoke.py) smoke tests block the API with a context init script **before navigation** and fail if the game calls it. Apply the same guard to ad hoc screenshots and tests, especially when using older builds, a LAN preview, or a browser attached over CDP. Do not mask `navigator.webdriver`, hook the desktop mouse, or exercise native lock on the host desktop.
- [Input unit tests](strata-courts-input.test.mjs) cover acquire, release, and fallback with mocks. Run real Pointer Lock checks only on a separate VM or Linux virtual display, not on the active Windows desktop.

2026-12-01：后台浏览器测试曾把真实光标困在隐藏的测试窗口里，无法跨屏。后续本机测试用键盘或拖拽转视角；自写测试在打开页面前屏蔽原生锁鼠 API。需要验证真实锁鼠时，只在独立虚拟机或虚拟显示环境里运行。

### Build and Check / 编译与检查

The checked-in static bundles need no build on the hosting service. Rebuild the four ESM bundles and refresh their shared fingerprint after changing the game or shaders. The diagnostics bundle is imported only when its panel is opened. External `sdf-*.wgsl` files are served unchanged; their URLs are relative to the renderer bundle and use the same fingerprint.

```sh
python -B scripts/games/strata-courts-bundles.py --write
python -B scripts/asset-versions.py --write
python -B scripts/games/strata-courts-bundles.py --check
python -B scripts/asset-versions.py
node --test scripts/games/strata-courts*.test.mjs
jekyll build --source docs --destination "${TMPDIR:-/tmp}/strata-courts-site" --disable-disk-cache
python -m http.server 44198 --bind 127.0.0.1 --directory "${TMPDIR:-/tmp}/strata-courts-site"
# In another terminal, with Playwright, Chromium and Pillow installed:
python -B scripts/games/strata-courts-smoke.py http://127.0.0.1:44198
python -B scripts/games/strata-courts-joints-smoke.py http://127.0.0.1:44198 --shots "${TMPDIR:-/tmp}/strata-courts-joints"
```

Routine GitHub Actions only runs the affected games' deterministic bundle and engine tests. Run GPU first-frame, screenshot and performance checks locally or on a machine with a known graphics backend; hosted software rendering is not a release baseline.

The scene test verifies live cover pixels, Start pose continuity, frame-ordered resize, audio, plan trails, generated routes, mobile resolution and the no-Worker path. Keep viewport, resolution scale, scene pose and adapter fixed when comparing performance. Strata Courts owns its input, physics, world solver, renderer and baked assets under its own game directory.

## Infinite Castle / 无限城

The English and Simplified Chinese entries load the same native ES modules. No Castle bundle is generated. After editing JavaScript, shaders, or CSS, refresh the fingerprints and run the non-visual checks from the repository root:

```powershell
python -B scripts/asset-versions.py --write
node --test scripts/games/infinite-castle-*.test.mjs
$preview = Join-Path $env:TEMP ('kannmu-castle-' + [guid]::NewGuid().ToString('N'))
jekyll build --source docs --destination $preview --disable-disk-cache
python -u -B scripts/serve-site.py $preview --port 0
```

The preview server prints `http://127.0.0.1:<port>` for the port it actually bound. Append `/games/infinite-castle/?seed=lantern-court&no-pointer-lock` or `/games/infinite-castle/zh/?seed=lantern-court&vista=well&no-pointer-lock` and open the URL in Chrome or Edge. Stop the server with Ctrl+C. Build again after changes and reload the page; the server serves the last Jekyll build.

Choose **Render view** from Pause, or cycle with `B` / `Shift+B`. Set `inspect=<view>` in a link (`inspect=1` still means `clay`), or omit it for the original game view. All 27 inspections use the gameplay intersection routine. They remove fog, bloom, camera jitter, and temporal accumulation; lighting views still execute the actual lighting pass.

| Investigate | Views |
| --- | --- |
| Surface and joinery | `clay`, `zebra`, `normals`, `parts` (winning primitive slot), `solids` (analytic primitive type), `facing` (back or grazing hits), `overlap` (same-module solids 15 mm either side), `atlas` (baked distance at the analytic hit) |
| Generation and assembly | `cells`, `modules` (family), `orientation` (assembly rotation), `variants` (cap/base), `sockets` (label and neighbor agreement near a face), `density` (generation prior, not occupancy), `degree` (walkable exits) |
| Ray traversal and shading | `depth`, `steps` (actual grid visits with empty-block skipping), `ray-end` (hit, unloaded, range or budget), `albedo`, `roughness`, `emission`, `occlusion`, `direct`, `indirect`, `specular`, `shadow`, `reconstruct` (bilateral tap weights) |

Open **Debug** with `G`, the HUD button or `?debug=1`. Aim at a surface, then press `O` or **Sample crosshair**. **Copy report** exports versioned JSON with the seed, entry, camera, selected view, GPU hit, CPU topology and rendering path. For example: `?seed=lantern-court&debug=1&inspect=sockets`. A sample stays frozen while its camera moves or the selected view changes. The world pane includes the focus-height page slice, queue states, worker solve time, dispatch-to-receipt time, WFC passes and exact neighbor socket inputs. Collision distance describes the sampled module's CPU hull; the atlas distance describes the separate bake used by the renderer. The latter can include disabled fixtures. An unloaded page is not an assembled void.

From another terminal, pass the printed origin to the browser smoke. The default run controls the engine factory for deterministic session and UI checks in both languages and separately loads the real worker and module graph. `--live` requires WebGPU and Pillow, reads actual GPU probe records, and checks that representative mode frames differ at the same camera pose. Both runs guard native Pointer Lock before navigation.

```powershell
python -B scripts/games/infinite-castle-smoke.py http://127.0.0.1:<port> --channel chrome
python -B scripts/games/infinite-castle-smoke.py http://127.0.0.1:<port> --channel msedge --live
```
