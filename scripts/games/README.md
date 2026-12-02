# Kannmu Games / 涵无游戏

Games and Tools are separate catalogs. Add a native game under `docs/games/<id>/` and register it in `docs/_data/games.yml` without a `tool_id`. Cross-listed tools keep their existing URLs.

## Strata Courts / 叠庭之城

First-person exploration at `/games/foldlight/` and `/games/foldlight/zh/`. The cover pans the live city from the spawn; Start hands the same camera and canvas to the player. There are no imported models or surface textures. The static WebP is a social preview, not a runtime asset. Use **Pause → Mesh inspection** to see nearby triangles and mark back-facing triangles in red. `?seed=sun-court` reproduces the test world. `?seed=sun-court&debug=1` shows block and player coordinates, streaming requests, draws, triangle counts and WFC decisions.

### Add a module / 扩展模块

1. Define the canonical 4 m module, ports, contact patches and load footprint in the [catalog](../../docs/games/foldlight/kit-catalog.js). The [macro wave](../../docs/games/foldlight/world-native-macro.js) observes five states at 32 m spacing. Its probabilities influence the [structural and trim observations](../../docs/games/foldlight/world-native.js); the macro wave does not place rooms.
2. Extend the [six-direction rules](../../docs/games/foldlight/world-native-rules.js) and test the [dependency-ordered wave](../../docs/games/foldlight/world-native-support.js). Every observation must admit a completion at its neighbors. Do not retry a failing district, impose a tile count, or reserve an entrance at a chunk boundary. One 32 m chunk contains 512 little-endian 16-bit cells: asset ID, turn and microstate. Zero is air.
3. Use the [offline model builder](foldlight-author/) to create a closed solid for each LOD. Bake the GPU vertex/index atlases, meshlet table and 32³ signed-distance bricks from the same shapes. Add physical floors and obstacle sections in [kit-navigation.js](../../docs/games/foldlight/kit-navigation.js). Rebuild and validate the assets with `npm ci`, `npm run bake` and `npm test` in the authoring directory. No modeling library runs in the browser.
4. Verify the [native renderer](../../docs/games/foldlight/city-view.js) and [probe/lighting pass](../../docs/games/foldlight/gpu-light.js) with real pixels and GPU readback. Test all rotation classes, negative coordinates, both stair mouths, and old vs. newly installed tiles. Mesh inspection should show face edges, never an opening through a solid.

The HTML starts the district worker and device request in parallel. The first raster submission uses the real home district. The full-detail atlas, distance field, lighting and surrounding districts arrive independently. [Streaming](../../docs/games/foldlight/stream-native.js) prioritizes collision at XYZ joins. The plan and [soundscape](../../docs/games/foldlight/soundscape.js) read the same modules as the GPU. Sound starts only after a player gesture. `foldlight-origin-ready`, `foldlight-first-submit` and `foldlight-first-gpu-frame` distinguish worker completion, submission and GPU completion in browser performance traces.

### Cursor-safe QA / 浏览器测试防抢鼠标

On 2026-12-01, background Chromium tests for Foldlight locked the real Windows cursor inside their hidden 1280×800 and 1440×900 viewports. Playwright clicks can pass `isTrusted`, and `headless` is not desktop isolation.

- [Shared input](../../docs/games/foldlight/navigation.js) skips native Pointer Lock in WebDriver, on loopback or file previews, and on any game URL with `?no-pointer-lock` (use `&no-pointer-lock` after a seed). Use drag-to-look or the keyboard. Regular players on the live site still get native mouse look.
- [Controls](foldlight-fps-smoke.py) and [scene](foldlight-scene-smoke.py) smoke tests block the API with a context init script **before navigation** and fail if the game calls it. Apply the same guard to ad hoc screenshots and tests, especially when using older builds, a LAN preview, or a browser attached over CDP. Do not mask `navigator.webdriver`, hook the desktop mouse, or exercise native lock on the host desktop.
- [Input unit tests](foldlight-input.test.mjs) cover acquire, release, and fallback with mocks. Run real Pointer Lock checks only on a separate VM or Linux virtual display, not on the active Windows desktop.

2026-12-01：后台浏览器测试曾把真实光标困在隐藏的测试窗口里，无法跨屏。后续本机测试用键盘或拖拽转视角；自写测试在打开页面前屏蔽原生锁鼠 API。需要验证真实锁鼠时，只在独立虚拟机或虚拟显示环境里运行。

### Build and Check / 编译与检查

The checked-in static bundles need no build on the hosting service. Rebuild all four modules and refresh their shared fingerprint after changing the game, shaders or kit:

```sh
python -B scripts/games/foldlight-bundles.py --write
python -B scripts/asset-versions.py --write
python -B scripts/games/foldlight-bundles.py --check
node --test scripts/games/*.test.mjs
python -B scripts/games/foldlight-gpu-light-test.py
jekyll build --source docs --destination "${TMPDIR:-/tmp}/foldlight-site" --disable-disk-cache
python -m http.server 44198 --bind 127.0.0.1 --directory "${TMPDIR:-/tmp}/foldlight-site"
# In another terminal, with Playwright, Chromium and Pillow installed:
python -B scripts/games/foldlight-smoke.py http://127.0.0.1:44198
python -B scripts/games/foldlight-scene-smoke.py http://127.0.0.1:44198 --context-loss
```

The scene test verifies live cover pixels, Start pose continuity, frame-ordered resize, audio, plan trails, generated routes, mobile resolution and the no-Worker path. Keep viewport, resolution scale, scene pose and adapter fixed when comparing performance. The previous generator and its regression fixtures are not part of Foldlight's browser bundles; some of their helper modules are also used by Infinite Castle.

## Infinite Castle / 无限城

Shared boundary observations reconcile neighboring districts. The circulation wave collapses compatible door masks and prunes states that would separate required exits. The architecture wave collapses structural forms, finishes and dressing; its catalog defines sockets and module-local geometry, not world positions. Near and distant meshes share the solved modules. Each solver step remains deterministic for a seed and XYZ district, and obsolete worker jobs yield to cancellation; hiding or pausing the page also cancels in-flight work. The title preview requests only a small nearby neighborhood, while play expands to the full movement and collision budget.

The visible title starts the renderer and district worker together. Enter hands the same camera pose, canvas and streamed scene to the player. The worker bundle also runs as a time-sliced fallback on the main thread. The social preview image is not loaded by the game page itself. Resize work is queued and applied immediately before its matching draw, avoiding a cleared WebGL buffer between paints. Castle-specific tests cover shared sockets, preview budget, resize order, worker cancellation and deterministic packed output.

Rebuild the three published bundles from the repository root after changing the game or its shared runtime. Run these commands in Bash (Git Bash on Windows):

```sh
bash scripts/games/infinite-castle-bundles.sh --write
python -B scripts/asset-versions.py --write
```

Use `bash scripts/games/infinite-castle-bundles.sh --check` to run the same byte-for-byte comparison as CI without changing the published files.
