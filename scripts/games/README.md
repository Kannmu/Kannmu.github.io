# Kannmu Games / 涵无游戏

Games and Tools are separate catalogs. Add a native game under `docs/games/<id>/` and register it in `docs/_data/games.yml` without a `tool_id`. Cross-listed tools keep their existing URLs.

## Strata Courts / 叠庭之城

First-person exploration at `/games/foldlight/` and `/games/foldlight/zh/`. The scene is geometry and light: no imported models, surface textures or player-facing location names. Horizontal regions and underground bands are streamed as needed. The top core terminates inside a roofed landing; there are no suspended roads above it. Use **Pause → Mesh inspection** to see nearby triangles and mark back-facing triangles in red. The static WebP is a social preview, not a runtime asset. `?seed=sun-court` reproduces the test world. `?seed=sun-court&debug=1` shows block and player coordinates, streaming requests, draws, triangle counts and WFC decisions.

### Add a module / 扩展模块

1. Define walkable shapes and their ports in [world-grammar.js](../../docs/games/foldlight/world-grammar.js). Expose weighted options in [world-plan.js](../../docs/games/foldlight/world-plan.js) (grade) or [world-stratum.js](../../docs/games/foldlight/world-stratum.js) (other bands). The planner supplies a deterministic recovery candidate, validated against the same contracts as a solved layout. For visual variety within an existing module, keep the same sockets and profile. `corners` is an optional NW/NE/SE/SW mask in world order. Its 16 combinations do not create extra WFC states.
2. [world-wfc.js](../../docs/games/foldlight/world-wfc.js) validates six faces: four horizontal port masks and optional aperture profiles, plus two structural faces for support/stacking. Domains use 32-bit words. Equivalent profiles share support rows and compatibility tables while preserving the original weights. Both normal and recovery layouts must have reciprocal routes from the spawn; a disconnected collapse backtracks. The grade core is part of the wave.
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
node --test scripts/games/*.test.mjs
node scripts/games/foldlight-world-audit.mjs sun-court 0 0 0
jekyll build --source docs --destination "${TMPDIR:-/tmp}/foldlight-site" --disable-disk-cache
python -m http.server 44198 --bind 127.0.0.1 --directory "${TMPDIR:-/tmp}/foldlight-site"
# In another terminal, with Playwright, Chromium and Pillow installed:
python -B scripts/games/foldlight-smoke.py http://127.0.0.1:44198
python -B scripts/games/foldlight-scene-smoke.py http://127.0.0.1:44198 --profile-only
```

The scene test walks a deep folded route, B1/L2 joins and a B3/B2 stair tower, then checks mobile pixels and the no-Worker fallback. The profile uses two fixed seeded street crossings. Compare on the same renderer, viewport and resolution scale; `--angle d3d11` uses supported hardware on Windows. Use `--shots DIRECTORY` for review captures outside the repository. Three.js is distributed under the [MIT license](../../docs/games/foldlight/THREE-LICENSE.txt).
