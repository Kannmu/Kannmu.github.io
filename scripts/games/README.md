# Kannmu Games / 涵无游戏

Games and Tools are separate catalogs. Add a native game under `docs/games/<id>/` and register it in `docs/_data/games.yml` without a `tool_id`. Cross-listed tools keep their existing URLs.

## Strata Courts / 叠庭之城

First-person exploration at `/games/foldlight/` and `/games/foldlight/zh/`. The scene is geometry and light: no imported models, surface textures or player-facing location names. Horizontal regions and underground bands are streamed as needed. The top core terminates inside a roofed landing; there are no suspended roads above it. Use **Pause → Mesh inspection** to see nearby triangles and mark back-facing triangles in red. The static WebP is a social preview, not a runtime asset. `?seed=sun-court` reproduces the test world. `?seed=sun-court&debug=1` shows block and player coordinates, streaming requests, draws, triangle counts and WFC decisions.

### Add a module / 扩展模块

1. Define the walkable shape and its ports in [world-grammar.js](../../docs/games/foldlight/world-grammar.js) and expose the options in [world-plan.js](../../docs/games/foldlight/world-plan.js) (grade) or [world-stratum.js](../../docs/games/foldlight/world-stratum.js) (other bands). The first matching choice in each domain is the legal fallback scaffold. Put decorations and alternate shapes behind the same contract whenever possible.
2. [world-wfc.js](../../docs/games/foldlight/world-wfc.js) validates six faces: four horizontal port masks and optional aperture profiles, plus two structural faces for support/stacking. Domains use 32-bit words. Larger domains share support rows for equivalent sockets, while observations use each variant's original weight. The indexed entropy queue updates only changed slots. Bounded backtracking returns a validated scaffold if budgets run out. [world.js](../../docs/games/foldlight/world.js) validates the solved layout and reachability before meshing; errors include the seed and block.
3. In [kit.js](../../docs/games/foldlight/kit.js) and [kit-stratum.js](../../docs/games/foldlight/kit-stratum.js), emit near/far shapes from common floor, wall and aperture datums. Assign one owner to touching faces, not one face per side of a join. Use [kit-mesh.js](../../docs/games/foldlight/kit-mesh.js) for closed treads, risers, sides and underside from the same profile as the collision slope. Keep collision out of purely decorative detail.
4. Extend [the mesh audit](foldlight-mesh-quality.test.mjs), [face ownership tests](strata-surfaces.test.mjs), and [movement tests](foldlight-navigation.test.mjs) with the failing seed and pose. Audit isolated watertight solids by welding packed coordinates and checking oriented edge pairs; whole blocks have intentional open sockets and are tested for valid triangles and matching joining surfaces.

The worker retains a small LRU of solved blueprints, not full mesh packets. Near and far output share the blueprint; positions use signed 16-bit integers at 4 mm per step, normals use signed bytes, and ambient visibility is one normalized byte. Bounds and collision are in meters. [district-stream.js](../../docs/games/foldlight/district-stream.js) reserves up to eight detailed blocks at an XYZ corner before visual work. [spatial.js](../../docs/games/foldlight/spatial.js) uses transferable packed tile bins; unknown collision stops the player at the join and movement resumes when detail arrives. [city-view.js](../../docs/games/foldlight/city-view.js) rebases the camera in XYZ, culls fully fogged blocks and caches stable shadow maps. Explicit face contracts make generation independent of load order and do not tile a fixed world map.

### Build and Check / 编译与检查

The checked-in static bundles need no Node build on GitHub Pages or Cloudflare. Rebuild both and update their shared fingerprint after runtime changes:

```sh
npx --yes esbuild@0.27.3 docs/games/foldlight/city-view.js --bundle --minify --target=es2022 --format=esm --legal-comments=eof --outfile=docs/games/foldlight/city-render.min.js
npx --yes esbuild@0.27.3 docs/games/foldlight/district.worker.js --bundle --minify --target=es2022 --format=esm --legal-comments=eof --outfile=docs/games/foldlight/district.worker.min.js
python -B scripts/asset-versions.py --write
node --test scripts/games/*.test.mjs
jekyll build --source docs --destination "${TMPDIR:-/tmp}/foldlight-site" --disable-disk-cache
python -m http.server 44198 --bind 127.0.0.1 --directory "${TMPDIR:-/tmp}/foldlight-site"
# In another terminal, with Playwright, Chromium and Pillow installed:
python -B scripts/games/foldlight-smoke.py http://127.0.0.1:44198
python -B scripts/games/foldlight-scene-smoke.py http://127.0.0.1:44198 --profile-only
```

The scene test walks a deep folded route, B1/L2 joins and a B3/B2 stair tower, then checks mobile pixels and the no-Worker fallback. The profile uses two fixed seeded street crossings. Compare on the same renderer, viewport and resolution scale; `--angle d3d11` uses supported hardware on Windows. Use `--shots DIRECTORY` for review captures outside the repository. Three.js is distributed under the [MIT license](../../docs/games/foldlight/THREE-LICENSE.txt).
