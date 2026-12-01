# Kannmu Games / 涵无游戏

Games and Tools are separate catalogs. Add a native game under `docs/games/<id>/` and register it in `docs/_data/games.yml` without a `tool_id`. The directory, search, links and catalog JSON are shared templates. Keep the original URL for an existing cross-listed tool.

游戏与工具各有自己的目录。独立游戏使用 `game_id`；已经列入两个目录的工具继续使用原地址。

## Strata Courts / 叠庭之城

The existing `/games/foldlight/` URL opens the live city. Walk down into a vault, cross a district on a skybridge, or switch to flight to see the skyline. The plan follows the player or shows a selected level. A `seed` query parameter reproduces a world without a save file. There are no missions, collectibles or edits.

- [`world-plan.js`](../../docs/games/foldlight/world-plan.js) lays out courts and connects the street, B1 and L2 routes in the grade band. [`world-stratum.js`](../../docs/games/foldlight/world-stratum.js) generates the underground arcades and elevated skyways above and below it. A shared, seeded face contract fixes each crossing and vertical stair footprint without consulting a neighbor. Each 2×2 group of districts has one continuous stair tower.
- [`world-folds.js`](../../docs/games/foldlight/world-folds.js) makes local overlooks and two-flight loops from clear footprints. WFC can open crosslinks and a whole second fold without creating isolated landings. Boundary floors stay level across districts; local stairs change the interior elevation.
- [`world-wfc.js`](../../docs/games/foldlight/world-wfc.js) collapses weighted options in a 9×8×9 region. It checks all six faces, including external sockets; the planner keeps required routes and supplies a legal fallback. The resolved walking graph is checked before meshing. Coordinates can extend in X, Y and Z without a fixed world boundary or a stored world file.
- [`kit.js`](../../docs/games/foldlight/kit.js) assigns one owner to touching wall, slab, canal and inlay surfaces, then produces one indexed mesh per region. [`kit-stratum.js`](../../docs/games/foldlight/kit-stratum.js) builds walkable switchbacks, narrow skyway straights, corners and junctions, and supported roof pavilions from the same floor datums as their colliders. [`kit-terrain.js`](../../docs/games/foldlight/kit-terrain.js) adds gardens, rockeries and rain pools to clear corners. Geometry and materials are procedural at both detail levels.
- [`district-stream.js`](../../docs/games/foldlight/district-stream.js) prefetches in all three axes and retains detail near an upcoming landing. The first worker generates the origin while the renderer loads. Later workers build geometry and collision in bounded batches; the fallback yields between batches. [`city-view.js`](../../docs/games/foldlight/city-view.js) rebases coordinates in XYZ and avoids casting shadows from deep bands.
- [`navigation.js`](../../docs/games/foldlight/navigation.js) supports keyboard, drag, pointer lock, touch and standard gamepads. [`spatial.js`](../../docs/games/foldlight/spatial.js) sweeps the player's body through nearby geometry and checks floors, walls and ceilings. The plan follows the player's global level and marks stair towers with double arrows.

Design references: [Marian Kleineberg's infinite WFC city](https://marian42.de/article/infinite-wfc/) for generation-order independence and [Saltline](https://github.com/ThinHeader/saltline-mp/tree/main/src/render) for compact browser rendering with separately managed lighting. Strata Courts uses shared edge contracts and a generated route network instead of a tiled base map or imported meshes.

### Render bundle

The renderer is bundled from the readable game sources and the site's shared Three.js files. The built module is checked in so that Jekyll and GitHub Pages do not need to run a JavaScript build. Regenerate it from the repository root after changing the renderer, shared grid constants, or Three.js:

```sh
npx --yes esbuild@0.27.3 docs/games/foldlight/city-view.js --bundle --minify --target=es2022 --format=esm --legal-comments=eof --outfile=docs/games/foldlight/city-render.min.js
```

Three.js is distributed under the [MIT license](../../docs/games/foldlight/THREE-LICENSE.txt).

### Checks / 检查

From the repository root / 从仓库根目录运行：

```sh
node --test scripts/games/*.test.mjs
jekyll build --source docs --destination "${TMPDIR:-/tmp}/foldlight-site" --disable-disk-cache
python -m http.server 4198 --bind 127.0.0.1 --directory "${TMPDIR:-/tmp}/foldlight-site"
# In another terminal, with Playwright and Pillow installed:
python scripts/games/foldlight-fps-smoke.py http://127.0.0.1:4198
python scripts/games/foldlight-scene-smoke.py http://127.0.0.1:4198 --shots "${TMPDIR:-/tmp}/foldlight-shots"
```

The controls check covers pointer lock, the pause menu, touch and gamepads. The scene check walks complete skyway and vault folds, crosses B1/L2 and a vertical district join, captures desktop/mobile pixels, and measures continuous flight. Both accept `--chromium PATH` and `--shots DIRECTORY`; the scene check also accepts `--angle d3d11` for hardware rendering on Windows.

Each packed worker position uses 16 bits at 4 mm per step. The visible and shadow shaders decode the same mesh; collision and bounds are still in meters. The live game does not fetch models or scene textures.
