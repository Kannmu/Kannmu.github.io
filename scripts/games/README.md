# Kannmu Games / 涵无游戏

Games and Tools are separate catalogs. Add a native game under `docs/games/<id>/` and register it in `docs/_data/games.yml` without a `tool_id`. The directory, search, links and catalog JSON are shared templates. Keep the original URL for an existing cross-listed tool.

游戏与工具各有自己的目录。独立游戏使用 `game_id`；已经列入两个目录的工具继续使用原地址。

## Foldlight / 折光之城

**One shared corner, many faces. 一个角，几面石。** A named world starts with WFC World's deterministic solver, supported corner-mask dictionary, boundary conditions and marching surfaces. The browser-native modules in `core/` come from the reference project's `src/core/`; there is no runtime dependency on that checkout. The game shares the site's local Three.js modules and needs no separate bundler, CDN or game server.

相邻方块共用角点。折动一个角时，所有碰到它的方块一起变。折叠必须符合承重规则，也不能把玩家封进石头里。地面、碰撞和拓印都读取同一份形状，地图只记录实际到过的区域。

- `land.js`: density, standable faces, safe reversible edits, mesh data.
- `stone.worker.js` + `stream.js`: nearest-first generation, transferable buffers, bounded chunk residency. With workers unavailable, generate one chunk at a time on the main thread.
- `scene.js` + `walk.js`: textured stone, cached sunlight, adaptive resolution and fixed-step walking. Pause stops the frame loop; a still view needs no new draw calls.
- `notebook.js` + `atlas.js`: 13 visible supported shape families, named return points, local progress per seed. A shared link recreates the unedited starting city; it does not contain the visitor's book. UI text and the short guide have English and Simplified Chinese versions.

### Checks / 检查

From the repository root / 从仓库根目录运行：

```sh
node --test scripts/games/foldlight.test.mjs
# Point this at a built Jekyll preview, not the Liquid source files.
python scripts/games/foldlight-smoke.py http://127.0.0.1:4188
```

The browser check accepts `--chromium PATH` and `--shots DIRECTORY`. It checks actual rendered pixels, keyboard and two-finger input, folding and undo, saved places, both languages, distinct worlds, and graphics/worker fallbacks.
