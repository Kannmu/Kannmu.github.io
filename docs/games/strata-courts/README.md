# Strata Courts / 叠庭之城

通用要求见[游戏开发指南](../../../scripts/games/README.md)。以下为本游戏专项说明。

First-person exploration at `/games/strata-courts/` and `/games/strata-courts/zh/`. The title overlays the stationary live spawn view; clicking hands the same camera and canvas to the player. There are no imported models or surface textures. The static WebP is a social preview, not a runtime asset. `?seed=sun-court` reproduces the test world.

## Diagnostics / 诊断

- **Render view** groups geometry, assembly, world and lighting views. Press `B` / `Shift+B` to cycle, or `V` to compare with lit. Use stable `inspect=` values, for example `weld` (actual analytic join status), `coverage` (missing districts vs. clear rays) or `edges` (the gameplay supersample mask). The existing `geometry`, `normals`, `cells`, `zebra`, `modules`, `solids` and `depth` values still work. Lighting views isolate the named term rather than applying the final image's tone map.
- **Diagnostics** in Pause or `?seed=sun-court&debug=1` enables the compact HUD and detailed audit. Aim, pause, and select **Sample center** to read the renderer's actual ray hit and compare the GPU and CPU tile words. **Export JSON** records the camera pose, seed, view and audits. Unloaded faces are unchecked, not mismatches. Generation timings are available only for new jobs while diagnostics is enabled; use the URL flag to measure the spawn district. Queue completion includes queueing and callback time, not just GPU execution.
- **Column owners** (`inspect=column-assembly`) colors each entire column by its owner cell. **Column section** (`inspect=column-quadrants`) separates base, shaft and capital. The Columns pane reads the same analytic recipe as the renderer. The World pane checks resident face sockets, coupled stair and tall-bay pairs, bearing contacts and vertical gravity. Missing neighbours remain unverified.

## Fixed-pose capture / 固定视角采集

The [capture CLI](../../../scripts/games/strata-courts/strata-courts-capture.py) runs on Python 3.9+ with Playwright and WebGPU-capable Chromium. Run it from the repo root. Use a URL with capture support or `--site <built-site>` to serve a Jekyll build privately on loopback. `--chromium <exe>` selects a local browser executable.

```sh
python -m pip install playwright
python -m playwright install chromium
python -B scripts/games/strata-courts/strata-courts-capture.py https://kannmu.top --list-modes
python -B scripts/games/strata-courts/strata-courts-capture.py https://kannmu.top --seed sun-court --modes column-assembly,column-quadrants,weld --out <new-dir>
python -B scripts/games/strata-courts/strata-courts-capture.py --site <built-site> --seed sun-court --inspect-only --vertex 3 0 5 --out <new-dir>
```

All modes are captured unless `--modes` selects a subset. The default pose is the seed's spawn. Use `--position X Y Z --yaw RAD --pitch RAD`, `--position X Y Z --look-at X Y Z`, or `--replay <diagnostics.json>` to restore the saved seed, camera and available render settings. World positions are in meters. `--inspect` adds a JSON report, and `--inspect-only` skips PNGs. `--vertex VX GY VZ` and `--cell GX GY GZ` are 4 m lattice coordinates; either adds an inspection. `--radius 0`, `1`, or `2` sets 32 m district coverage per axis around the camera. Repeat `--district CX CY CZ` for an explicit list. Use `--width`, `--height`, `--far` and `--mobile` to pin render settings. `--source seed` (default) generates a deterministic scene; `--source live` instead freezes resident districts from the currently open game (spawn only at a fresh CLI entry).

Output goes to a new or empty local directory. Each `<scenario>/<mode>.png` is an independent image without UI; `<scenario>/inspect.json` holds requested diagnostics. On success, the command prints the absolute path to `manifest.json`, which maps relative paths to builds, settings, camera poses and per-image render data. An unsuccessful run has no completed manifest and may leave partial files; use another empty directory on retry.

For several poses or seeds in one invocation, use `--batch <config.json>` instead of repeating the command. Names must be unique lowercase ASCII names (up to 64 characters, letters or digits first, with optional `-` and `_`). Scenarios run in the listed order and their fields override shared flags. A scenario can use `camera: {"position": [X,Y,Z], "yaw": RAD, "pitch": RAD}` instead of `position` and `lookAt`.

```json
{
  "schemaVersion": 1,
  "scenarios": [
    {"name": "spawn", "seed": "sun-court", "modes": ["column-assembly", "weld"], "inspect": true},
    {"name": "side", "seed": "sun-court", "position": [14, 2, 20], "lookAt": [12, 2, 20],
     "radius": 1, "width": 640, "height": 480, "inspectOnly": true, "vertex": [3, 0, 5]}
  ]
}
```

在同一个固定视角下，每种模式各存一张 PNG。`--list-modes` 列出当前版本的模式，`--inspect-only` 只导出诊断，`--batch` 可一次采集多个种子或视角。`--out` 需指向新建或空目录。

For browser automation, open `?debug=1&capture=1&no-pointer-lock` and wait for `#game[data-state=ready]` and `window.strataCourtsDiagnostics`. `describe()` lists mode keys and the current camera. `prepare({camera, width, height, radius, ...})` resolves and pins a scene; pass its `sceneId` to `capture({sceneId, mode})` or `inspect({sceneId, vertex, cell})`. Only the latest prepared scene is retained. The renderer uses the gameplay shaders and a fixed projection and probe field, with no transient player ripples or HUD. `inspectLive()` reads the paused game's actual streaming and collision data. Call `close()` to free the detached renderer. The file paths are chosen by the local CLI, not the browser.

Run the [CLI tests](../../../scripts/games/strata-courts/strata-courts-capture-test.py) with `python -B scripts/games/strata-courts/strata-courts-capture-test.py`. Add `--browser` to verify the Playwright flow against a mock page without needing WebGPU.

## Add a module / 扩展模块

1. Declare the canonical 4 m bay's volume, six face sockets (N/E/S/W/up/down), walk ports and bearing contacts in the [catalog](kit-catalog.js). The deterministic [volume field](world-native-macro.js) selects the bulk material; the fine wave chooses architecture. A shared landing has one arrival socket, one departure socket and two independent open faces.
2. Extend the [six-direction rules](world-native-rules.js) and test the [boundary-first wave](world-native-support.js). Do not impose a quota or reserve an entrance at a chunk boundary. A 32 m chunk contains 512 little-endian 16-bit words: prototype, quarter turn, reflection and local variant. Zero is outdoor air. Cell `(i,j,k)` is centered at `(4i,4j,4k)` metres on every axis.
3. Keep the CPU [distance function](sdf-kit.js) and [shader](sdf-scene.wgsl) in agreement. The physics and renderer share compact primitive, instruction and module tables.

The HTML starts the district worker and device request in parallel. [Streaming](stream-native.js) prioritizes collision at XYZ joins. The plan and [soundscape](soundscape.js) read the same modules as the GPU. Sound starts only after a player gesture. `strata-courts-origin-ready`, `strata-courts-first-submit` and `strata-courts-first-gpu-frame` distinguish worker completion, submission and GPU completion in browser performance traces.

## Compute-only rendering / 纯计算渲染

Primary and secondary rays intersect analytic fields directly, with chunk and octant skipping. No tessellation, triangle BVH, vertex/index buffers, depth attachment, raster shadow maps or fullscreen draw are part of the world renderer. The last compute pass writes to the canvas storage texture. Prototype data and light probes are lookup data, not surface texture maps. The 2D plan and HTML controls are separate from the 3D image.

The first desktop quality step reduces only the AO, bounce and shadow field; depth, silhouette and geometric normals stay full resolution. The light field is reprojected and reconstructed with normal/depth-aware filtering. Subsequent steps can reduce the primary resolution too. The governor measures submission-to-completion during movement, not the display's refresh interval.

To separate a suspected geometry defect from lighting, replay the same camera in `normals`, `weld`, `entry`, `direct`, `indirect`, and `occlusion`. The browser scene smoke rejects raster pipelines, render passes, mesh buffers and draw calls before the game starts. For numerical history/visibility tests set `STRATA_DAWN` to the ESM URL of an installed standalone Dawn `webgpu` package; this is test-only and does not add a browser dependency.

## Cursor-safe QA / 浏览器测试防抢鼠标

On 2026-12-01, background Chromium tests for Strata Courts locked the real Windows cursor inside their hidden 1280×800 and 1440×900 viewports. Playwright clicks can pass `isTrusted`, and `headless` is not desktop isolation.

- [The game entry](app.js) uses [shared first-person input](../shared/navigation.js), keeping Strata's diagnostics shortcuts and pointer-end capture. The entry skips native Pointer Lock in WebDriver, on loopback or file previews, and on any game URL with `?no-pointer-lock` (use `&no-pointer-lock` after a seed). Use drag-to-look or the keyboard. Regular players on the live site still get native mouse look.
- [Controls](../../../scripts/games/strata-courts/strata-courts-fps-smoke.py) and [scene](../../../scripts/games/strata-courts/strata-courts-scene-smoke.py) smoke tests block the API with a context init script **before navigation** and fail if the game calls it. Apply the same guard to ad hoc screenshots and tests, especially when using older builds, a LAN preview, or a browser attached over CDP. Do not mask `navigator.webdriver`, hook the desktop mouse, or exercise native lock on the host desktop.
- [Input unit tests](../../../scripts/games/strata-courts/strata-courts-input.test.mjs) cover acquire, release, and fallback with mocks. Run real Pointer Lock checks only on a separate VM or Linux virtual display, not on the active Windows desktop.

2026-12-01：后台浏览器测试曾把真实光标困在隐藏的测试窗口里，无法跨屏。后续本机测试用键盘或拖拽转视角；自写测试在打开页面前屏蔽原生锁鼠 API。需要验证真实锁鼠时，只在独立虚拟机或虚拟显示环境里运行。

## Build and Check / 编译与检查

The checked-in static bundles need no build on the hosting service. Rebuild the four ESM bundles and refresh their shared fingerprint after changing the game or shaders. The diagnostics bundle is imported only when its panel is opened or browser automation is enabled. The renderer bundle embeds the WGSL; the source entry reads the three separate shaders for development and readback tests.

```sh
python -B scripts/games/strata-courts/strata-courts-bundles.py --write
python -B scripts/site/release/asset-versions.py --write
python -B scripts/games/strata-courts/strata-courts-bundles.py --check
python -B scripts/site/release/asset-versions.py
node --test scripts/games/strata-courts/*.test.mjs
jekyll build --source docs --destination "${TMPDIR:-/tmp}/strata-courts-site" --disable-disk-cache
python -m http.server 44198 --bind 127.0.0.1 --directory "${TMPDIR:-/tmp}/strata-courts-site"
# In another terminal, with Playwright, Chromium and Pillow installed:
python -B scripts/games/strata-courts/strata-courts-smoke.py http://127.0.0.1:44198
python -B scripts/games/strata-courts/strata-courts-joints-smoke.py http://127.0.0.1:44198 --shots "${TMPDIR:-/tmp}/strata-courts-joints"
```

Routine GitHub Actions only runs the affected games' deterministic bundle and engine tests. Run GPU first-frame, screenshot and performance checks locally or on a machine with a known graphics backend; hosted software rendering is not a release baseline.

The scene test verifies live cover pixels, Start pose continuity, frame-ordered resize, audio, plan trails, generated routes, mobile resolution and the no-Worker path. Keep viewport, resolution scale, scene pose and adapter fixed when comparing performance. Strata Courts owns its input, physics, world solver, renderer and baked assets under its own game directory.
