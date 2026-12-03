# Kannmu Games / 涵无游戏

Games and Tools are separate catalogs. Add a native game under `docs/games/<id>/` and register it in `docs/_data/games.yml` without a `tool_id`. Cross-listed tools keep their existing URLs.

## Strata Courts / 叠庭之城

First-person exploration at `/games/strata-courts/` and `/games/strata-courts/zh/`. The title overlays the stationary live spawn view; clicking hands the same camera and canvas to the player. There are no imported models or surface textures. The static WebP is a social preview, not a runtime asset. Use **Pause → Mesh inspection** to see nearby triangles and mark back-facing triangles in red. `?seed=sun-court` reproduces the test world. `?seed=sun-court&debug=1` shows block and player coordinates, streaming requests, draws, triangle counts and WFC decisions.

### Add a module / 扩展模块

1. Define the canonical 4 m module, ports, contact patches and load footprint in the [catalog](../../docs/games/strata-courts/kit-catalog.js). The [macro wave](../../docs/games/strata-courts/world-native-macro.js) observes five states at 32 m spacing. Its probabilities influence the [structural observations](../../docs/games/strata-courts/world-native.js); the macro wave does not place rooms.
2. Extend the [six-direction rules](../../docs/games/strata-courts/world-native-rules.js) and test the [dependency-ordered wave](../../docs/games/strata-courts/world-native-support.js). Every observation must admit a completion at its neighbors. Do not retry a failing district, impose a tile count, or reserve an entrance at a chunk boundary. One 32 m chunk contains 512 little-endian 16-bit cells: asset ID, turn and microstate. Zero is air.
3. Use the [offline model builder](strata-courts-author/) to create a closed solid for each LOD. Bake the GPU vertex/index atlases, meshlet table and 32³ signed-distance bricks from the same shapes. Add physical floors and obstacle sections in [kit-navigation.js](../../docs/games/strata-courts/kit-navigation.js). Rebuild and validate the assets with `npm ci`, `npm run bake` and `npm test` in the authoring directory. No modeling library runs in the browser.
4. Verify the [native renderer](../../docs/games/strata-courts/city-view.js) and [hybrid lighting passes](../../docs/games/strata-courts/gpu-light.js) with real pixels and GPU readback. Test all rotation classes, negative coordinates, both stair mouths, and old vs. newly installed tiles. Mesh inspection should show face edges, never an opening through a solid.

The HTML starts the district worker and device request in parallel. The first raster submission uses the real home district. A single geometry stream delivers the skyline LOD first and then both finer LODs. Lighting loads its distance fields and prototype BVHs separately. [Streaming](../../docs/games/strata-courts/stream-native.js) prioritizes collision at XYZ joins. The plan and [soundscape](../../docs/games/strata-courts/soundscape.js) read the same modules as the GPU. Sound starts only after a player gesture. `strata-courts-origin-ready`, `strata-courts-first-submit` and `strata-courts-first-gpu-frame` distinguish worker completion, submission and GPU completion in browser performance traces.

### Cursor-safe QA / 浏览器测试防抢鼠标

On 2026-12-01, background Chromium tests for Strata Courts locked the real Windows cursor inside their hidden 1280×800 and 1440×900 viewports. Playwright clicks can pass `isTrusted`, and `headless` is not desktop isolation.

- [Input](../../docs/games/strata-courts/navigation.js) skips native Pointer Lock in WebDriver, on loopback or file previews, and on any game URL with `?no-pointer-lock` (use `&no-pointer-lock` after a seed). Use drag-to-look or the keyboard. Regular players on the live site still get native mouse look.
- [Controls](strata-courts-fps-smoke.py) and [scene](strata-courts-scene-smoke.py) smoke tests block the API with a context init script **before navigation** and fail if the game calls it. Apply the same guard to ad hoc screenshots and tests, especially when using older builds, a LAN preview, or a browser attached over CDP. Do not mask `navigator.webdriver`, hook the desktop mouse, or exercise native lock on the host desktop.
- [Input unit tests](strata-courts-input.test.mjs) cover acquire, release, and fallback with mocks. Run real Pointer Lock checks only on a separate VM or Linux virtual display, not on the active Windows desktop.

2026-12-01：后台浏览器测试曾把真实光标困在隐藏的测试窗口里，无法跨屏。后续本机测试用键盘或拖拽转视角；自写测试在打开页面前屏蔽原生锁鼠 API。需要验证真实锁鼠时，只在独立虚拟机或虚拟显示环境里运行。

### Build and Check / 编译与检查

The checked-in static bundles need no build on the hosting service. Rebuild all four modules and refresh their shared fingerprint after changing the game, shaders or kit:

```sh
python -B scripts/games/strata-courts-bundles.py --write
python -B scripts/asset-versions.py --write
python -B scripts/games/strata-courts-bundles.py --check
node --test scripts/games/strata-courts*.test.mjs
python -B scripts/games/strata-courts-gpu-light-test.py
jekyll build --source docs --destination "${TMPDIR:-/tmp}/strata-courts-site" --disable-disk-cache
python -m http.server 44198 --bind 127.0.0.1 --directory "${TMPDIR:-/tmp}/strata-courts-site"
# In another terminal, with Playwright, Chromium and Pillow installed:
python -B scripts/games/strata-courts-smoke.py http://127.0.0.1:44198
python -B scripts/games/strata-courts-scene-smoke.py http://127.0.0.1:44198 --context-loss
```

Routine GitHub Actions only runs the affected games' deterministic bundle and engine tests. Run GPU first-frame, screenshot and performance checks locally or on a machine with a known graphics backend; hosted software rendering is not a release baseline.

The scene test verifies live cover pixels, Start pose continuity, frame-ordered resize, audio, plan trails, generated routes, mobile resolution and the no-Worker path. Keep viewport, resolution scale, scene pose and adapter fixed when comparing performance. Strata Courts owns its input, physics, world solver, renderer and baked assets under its own game directory.

## Infinite Castle / 无限城

Shared boundary observations reconcile neighboring districts. The circulation wave collapses compatible door masks and prunes states that would separate required exits. The architecture wave collapses structural forms, finishes and dressing; its catalog defines sockets and module-local geometry, not world positions. Near and distant meshes share the solved modules. Each solver step remains deterministic for a seed and XYZ district, and obsolete worker jobs yield to cancellation; hiding or pausing the page also cancels in-flight work. The title preview requests only a small nearby neighborhood, while play expands to the full movement and collision budget.

The visible title starts the renderer and district worker together. Enter hands the same camera pose, canvas and streamed scene to the player. The worker bundle also runs as a time-sliced fallback on the main thread. The social preview image is not loaded by the game page itself. Resize work is queued and applied immediately before its matching draw, avoiding a cleared WebGL buffer between paints. Castle-specific tests cover shared sockets, preview budget, resize order, worker cancellation and deterministic packed output.

Infinite Castle owns its input, physics, generator and renderer. Rebuild its four published bundles from the repository root after changing its runtime. Run these commands in Bash (Git Bash on Windows):

```sh
node --test scripts/games/infinite-castle*.test.mjs
bash scripts/games/infinite-castle-bundles.sh --write
python -B scripts/asset-versions.py --write
```

Use `bash scripts/games/infinite-castle-bundles.sh --check` to run the same byte-for-byte comparison as CI without changing the published files.
Run the [browser smoke test](infinite-castle-smoke.py) against a local site preview to validate real rendering and controls.
