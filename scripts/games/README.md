# Kannmu Games / 涵无游戏

Games and Tools are separate catalogs. Add a native game under `docs/games/<id>/` and register it in `docs/_data/games.yml` without a `tool_id`. Cross-listed tools keep their existing URLs.

## Strata Courts / 叠庭之城

First-person exploration at `/games/foldlight/` and `/games/foldlight/zh/`. The cover pans the live city from the spawn; Start hands the same camera and canvas to the player. There are no imported models or surface textures. The static WebP is a social preview, not a runtime asset. Use **Pause → Mesh inspection** to see nearby triangles and mark back-facing triangles in red. `?seed=sun-court` reproduces the test world. `?seed=sun-court&debug=1` shows block and player coordinates, streaming requests, draws, triangle counts and WFC decisions.

### Add a module / 扩展模块

1. Define shapes, ports and regional weights in [world-grammar.js](../../docs/games/foldlight/world-grammar.js). [The grade planner](../../docs/games/foldlight/world-plan.js) observes legal orientations and footprints for reusable bays, bridges, plazas and stair approaches. Weighted routing connects the shared exits. [Underground bands](../../docs/games/foldlight/world-stratum.js) use the same local contracts with folded galleries. These stages supply domains and a deterministic recovery candidate, not maps of world coordinates. Socket-neutral details such as the 16 `corners` masks do not increase the structural search space.
2. [The volume wave](../../docs/games/foldlight/world-wfc.js) validates four lateral and two vertical faces using shared bitset rows. A collapse must maintain reciprocal routes from the spawn and pass [the load-path check](../../docs/games/foldlight/world-support.js). A failed candidate backtracks, and a budget-limited recovery must pass the same contracts. Grounding and a walking port are separate rules: a bridge needs two rooted abutments and a bounded span.
3. In [kit.js](../../docs/games/foldlight/kit.js) and [kit-stratum.js](../../docs/games/foldlight/kit-stratum.js), emit near/far shapes from common floor, wall and aperture datums. Assign one owner to touching faces. Use [kit-mesh.js](../../docs/games/foldlight/kit-mesh.js) for closed treads, risers, sides and underside from the same profile as the collision slope. A wide approach owns both protective wings when joining a narrower stair; add the visual solid and collider together. Keep purely decorative detail out of collision.
4. Extend [solid tests](foldlight-kit-solids.test.mjs), [face ownership tests](strata-surfaces.test.mjs) and [movement tests](foldlight-navigation.test.mjs) with the failing seed and pose. Audit isolated watertight solids by welding packed coordinates and checking oriented edge pairs. Audit assembled blocks with shared ports intact: cast front-facing rays at floors and walls, and sweep the player near unsupported edges against the surrounding generated blocks.

The worker retains a small LRU of solved blueprints, not full mesh packets. Near and far output share the blueprint; positions use signed 16-bit integers at 4 mm per step, normals use signed bytes, and ambient visibility is one normalized byte. Bounds and collision are in meters. [district-stream.js](../../docs/games/foldlight/district-stream.js) reserves up to eight detailed blocks at an XYZ corner before visual work. [spatial.js](../../docs/games/foldlight/spatial.js) uses transferable packed tile bins; unknown collision stops the player at the join until adjoining blocks cover the full body. Large grade meshes share one set of GPU buffers across four [draw regions](../../docs/games/foldlight/mesh-sections.js) so [the renderer](../../docs/games/foldlight/city-view.js) can reject each region independently in the eye and shadow passes. Camera and shadow origins are rebased in XYZ. Explicit face contracts make generation independent of load order and do not tile a fixed world map.

### Cursor-safe QA / 浏览器测试防抢鼠标

On 2026-12-01, background Chromium tests for Foldlight locked the real Windows cursor inside their hidden 1280×800 and 1440×900 viewports. Playwright clicks can pass `isTrusted`, and `headless` is not desktop isolation.

- [Shared input](../../docs/games/foldlight/navigation.js) skips native Pointer Lock in WebDriver, on loopback or file previews, and on any game URL with `?no-pointer-lock` (use `&no-pointer-lock` after a seed). Use drag-to-look or the keyboard. Regular players on the live site still get native mouse look.
- [Controls](foldlight-fps-smoke.py) and [scene](foldlight-scene-smoke.py) smoke tests block the API with a context init script **before navigation** and fail if the game calls it. Apply the same guard to ad hoc screenshots and tests, especially when using older builds, a LAN preview, or a browser attached over CDP. Do not mask `navigator.webdriver`, hook the desktop mouse, or exercise native lock on the host desktop.
- [Input unit tests](foldlight-input.test.mjs) cover acquire, release, and fallback with mocks. Run real Pointer Lock checks only on a separate VM or Linux virtual display, not on the active Windows desktop.

2026-12-01：后台浏览器测试曾把真实光标困在隐藏的测试窗口里，无法跨屏。后续本机测试用键盘或拖拽转视角；自写测试在打开页面前屏蔽原生锁鼠 API。需要验证真实锁鼠时，只在独立虚拟机或虚拟显示环境里运行。

### Build and Check / 编译与检查

The checked-in static bundles need no Node build on GitHub Pages or Cloudflare. Rebuild both and update their shared fingerprint after runtime changes:

```sh
npx --yes esbuild@0.27.3 docs/games/foldlight/city-view.js --bundle --minify --target=es2022 --format=esm --legal-comments=eof --outfile=docs/games/foldlight/city-render.min.js
npx --yes esbuild@0.27.3 docs/games/foldlight/district.worker.js --bundle --minify --target=es2022 --format=esm --legal-comments=eof --outfile=docs/games/foldlight/district.worker.min.js
python -B scripts/asset-versions.py --write
node --test scripts/games/foldlight*.test.mjs scripts/games/strata-world.test.mjs
node scripts/games/foldlight-world-audit.mjs --support-sample 20000
node scripts/games/foldlight-world-audit.mjs sun-court 0 0 0
jekyll build --source docs --destination "${TMPDIR:-/tmp}/foldlight-site" --disable-disk-cache
python -m http.server 44198 --bind 127.0.0.1 --directory "${TMPDIR:-/tmp}/foldlight-site"
# In another terminal, with Playwright, Chromium and Pillow installed:
python -B scripts/games/foldlight-smoke.py http://127.0.0.1:44198
python -B scripts/games/foldlight-scene-smoke.py http://127.0.0.1:44198 --context-loss
```

The support sample builds one grade and one underground district per seed and reports exact seed/XYZ on a failure. The full audit also probes packed near/far geometry for floor and wall surfaces, planted details, and guarded drops.

The scene test verifies live cover pixels, Start pose continuity, and that each buffer resize and resulting draw occur in the same animation callback. It also walks real generated routes, checks the mobile pixel budget and tests the no-Worker path. Use `--profile-only` for two seeded street crossings, `--angle d3d11` for supported Windows hardware, and `--shots DIRECTORY` for captures outside the repository. Compare on the same renderer, viewport and resolution scale. Three.js is distributed under the [MIT license](../../docs/games/foldlight/THREE-LICENSE.txt).

## Infinite Castle / 无限城

Shared boundary observations reconcile neighboring districts. The circulation wave collapses compatible door masks and prunes states that would separate required exits. The architecture wave collapses structural forms, finishes and dressing; its catalog defines sockets and module-local geometry, not world positions. Near and distant meshes share the solved modules. Each solver step remains deterministic for a seed and XYZ district, and obsolete worker jobs yield to cancellation; hiding or pausing the page also cancels in-flight work. The title preview requests only a small nearby neighborhood, while play expands to the full movement and collision budget.

The visible title starts the renderer and district worker together. Enter hands the same camera pose, canvas and streamed scene to the player. The worker bundle also runs as a time-sliced fallback on the main thread. The social preview image is not loaded by the game page itself. Resize work is queued and applied immediately before its matching draw, avoiding a cleared WebGL buffer between paints. Castle-specific tests cover shared sockets, preview budget, resize order, worker cancellation and deterministic packed output.

Rebuild the three published bundles from the repository root after changing the game or its shared runtime. CI rebuilds them in a temporary directory and checks byte-for-byte equality with the published bundles:

```sh
npx --yes esbuild@0.28.2 docs/games/infinite-castle/app.js --bundle --minify --target=es2022 --format=esm --legal-comments=eof --outfile=docs/games/infinite-castle/app.min.js
npx --yes esbuild@0.28.2 docs/games/infinite-castle/view.js --bundle --minify --target=es2022 --format=esm --legal-comments=eof --outfile=docs/games/infinite-castle/view.min.js
npx --yes esbuild@0.28.2 docs/games/infinite-castle/district.js --bundle --minify --target=es2022 --format=esm --legal-comments=eof --outfile=docs/games/infinite-castle/district.worker.min.js
python -B scripts/asset-versions.py --write
```
