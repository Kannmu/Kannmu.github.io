# Kannmu Games / 涵无游戏

Games and Tools are separate catalogs. Add a native game under `docs/games/<id>/` and register it in `docs/_data/games.yml` without a `tool_id`. The directory, search, links and catalog JSON are shared templates. Keep the original URL for an existing cross-listed tool.

游戏与工具各有自己的目录。独立游戏使用 `game_id`；已经列入两个目录的工具继续使用原地址。

## Strata Courts / 叠庭之城

The existing `/games/foldlight/` URL opens the live city. Walk down into a vault, cross a district on a skybridge, or switch to flight to see the skyline. The plan follows the player or shows a selected level. A `seed` query parameter reproduces a world without a save file. There are no missions, collectibles or edits.

- [`world-plan.js`](../../docs/games/foldlight/world-plan.js) lays out a garden, water court, light well, or ridge street in each 9 by 9 district. Connected routes join districts at B1, street level and L2. The layout uses smooth regional fields to vary how much of the ground becomes court or enclosed space.
- [`world-wfc.js`](../../docs/games/foldlight/world-wfc.js) collapses weighted module choices across six faces. Doors, bridge clearance, support, stairs and optional underground and elevated annexes constrain each other. Failed solves return a validated layout with the same district crossings. X/Z can keep expanding, and walkable Y levels range from B2 to L4.
- [`kit.js`](../../docs/games/foldlight/kit.js) draws the same boundaries used for collision. [`kit-shell.js`](../../docs/games/foldlight/kit-shell.js) builds retaining walls and ceilings around excavated spaces and preserves intentional light wells. Roofs include seven profiles. [`kit-terrain.js`](../../docs/games/foldlight/kit-terrain.js) builds irregular rock gardens, planted islands and rain pools around clear walking routes. Geometry and materials are procedural.
- [`district-stream.js`](../../docs/games/foldlight/district-stream.js) prefetches along the player's movement, keeps recent neighbors around the loading boundary and publishes at most one district change per frame. Workers build geometry, bounds and collision indexes. The local fallback yields between small batches. [`city-view.js`](../../docs/games/foldlight/city-view.js) keeps coordinates local and uses the same silhouette and shadow policy for both detail levels.
- [`navigation.js`](../../docs/games/foldlight/navigation.js) supports keyboard, drag, pointer lock, touch and standard gamepads. [`spatial.js`](../../docs/games/foldlight/spatial.js) sweeps the player's body through nearby geometry and checks which floors, walls and ceilings it crosses. An unloaded district stops walking at its edge until its collision data arrives.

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

The controls check covers pointer lock, the pause menu, touch and gamepads. The scene check walks a basement stair and crosses B1 and L2 with real keyboard input, captures rendered pixels on desktop and mobile, and measures a continuous flight through two district boundaries. Both accept `--chromium PATH` and `--shots DIRECTORY`.
