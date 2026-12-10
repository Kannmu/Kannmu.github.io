# Infinite Castle / 无限城

通用要求见[游戏开发指南](../../../scripts/games/README.md)。以下为本游戏专项说明。

The English and Simplified Chinese entries load the same native ES modules. The shared [import-map template](../../../src/render/module-fingerprints.js) pins the engine, debug HUD, shared copy feedback, capture entry and shared capture helper to the page's runtime fingerprint. It does not preload the capture or copy feedback modules. No Castle bundle or scene mesh is generated. [Shared first-person input](../../../public/games/shared/navigation.js) handles focus, keys, Pointer Lock/drag, touch and gamepads; Castle still owns flight and renderer shortcuts. Run `node --test scripts/games/strata-courts/strata-courts-input.test.mjs` to check both input profiles. Geometry or transport changes require regenerating the small directional-light cache with `python -B scripts/games/infinite-castle/infinite-castle-bake-transport.py` on a WebGPU machine. After editing the runtime, refresh the fingerprints and run the non-visual checks from the repository root:

```powershell
python -B scripts/site/release/asset-versions.py --write
node --test scripts/games/infinite-castle/*.test.mjs
$preview = Join-Path $env:TEMP ('kannmu-castle-' + [guid]::NewGuid().ToString('N'))
npm run build -- --outDir $preview
python -u -B scripts/site/preview/serve-site.py $preview --port 0
```

The preview server prints `http://127.0.0.1:<port>` for the port it actually bound. Append `/games/infinite-castle/?seed=lantern-court&no-pointer-lock` or `/games/infinite-castle/zh/?seed=lantern-court&vista=well&no-pointer-lock` and open the URL in Chrome or Edge. Stop the server with Ctrl+C. Build again after changes and reload the page; the server serves the last Astro build.

Choose **Render view** from Pause, or cycle with `B` / `Shift+B`. Set `inspect=<view>` in a link (`inspect=1` still means `clay`), or omit it for the original game view. All 27 inspections use the gameplay intersection routine. They remove fog, bloom, camera jitter, and temporal accumulation; lighting views still execute the actual lighting pass.

| Investigate | Views |
| --- | --- |
| Surface and joinery | `clay`, `zebra`, `normals`, `parts` (winning primitive slot), `solids` (analytic primitive type), `facing` (back or grazing hits), `overlap` (buried hit or shared volume 3 mm inside the hit solid), `atlas` (baked distance at the analytic hit) |
| Generation and assembly | `cells`, `modules` (family), `orientation` (assembly rotation), `variants` (up/down floor joints), `sockets` (typed section and neighbor agreement near a face), `density` (generation prior, not occupancy), `degree` (walkable exits) |
| Ray traversal and shading | `depth`, `steps` (actual grid visits with empty-block skipping), `ray-end` (hit, unloaded, range or budget), `albedo`, `roughness`, `emission`, `occlusion`, `direct`, `indirect`, `specular`, `shadow`, `reconstruct` (bilateral tap weights) |

Open **Debug** with `G`, the HUD button or `?debug=1`. Aim at a surface, then press `O` or **Sample crosshair**. **Copy report** exports the seed, entry, camera, view, GPU hit, topology and render path. Debug opens the [shared copy feedback](../../../public/tools/shared/copy-feedback.mjs) in the background without delaying sampling; Copy becomes available after both the sample and helper are ready. If the helper or clipboard is unavailable, the exact report remains selectable in the panel. For example: `?seed=lantern-court&debug=1&inspect=sockets`. The world pane records one WFC solve per chunk, shared face contracts and any loaded-neighbor assertions. Sampling does not change the world. The collision reading uses the same analytic solid as the GPU. The separate filtered distance atlas can include disabled fixtures. An unloaded page is not an assembled void.

Run `node --test scripts/games/infinite-castle/infinite-castle-verify.test.mjs` for the full catalogue and multi-seed boundary audit. It compares occupied cross-sections and material in the shared plane, not distances from exterior points to unrelated interior details. It also checks component overlap and bounds, including CSG operands. The full audit rejects unresolved volume pairs. `python -B scripts/games/infinite-castle/infinite-castle-kernel-gpu.py` checks the CPU distances and known ray intersections directly on WebGPU.

## Batch capture / 批量截图

In **Debug → Save views**, choose a folder to save one PNG per view from the same camera pose. Without folder access, the browser downloads a ZIP containing the same PNGs and `manifest.json`. The [shared capture helpers](../../../public/games/shared/frame-capture.mjs) load only during capture, copy pixels before GPU unmapping, and use `OffscreenCanvas` when available (DOM canvas otherwise).

For agents and local scripts, install Playwright once (`python -m pip install playwright`, then `python -m playwright install chromium`). From the repository root:

```powershell
python -B scripts/games/infinite-castle/infinite-castle-capture.py --out "$env:TEMP/pc-castle"
python -B scripts/games/infinite-castle/infinite-castle-capture.py --out "$env:TEMP/pc-castle-joinery" --seed lantern-court --modes lit,parts,normals,sockets,atlas --size 1280x720
python -B scripts/games/infinite-castle/infinite-castle-capture.py --report "$env:TEMP/pc-castle-joinery/manifest.json" --out "$env:TEMP/pc-castle-replay"
python -B scripts/games/infinite-castle/infinite-castle-capture.py --list-modes
```

The default is the published site, the seed's entrance camera, all views, and 1280×720. Use `--local` to build the current checkout into a temporary Astro site, `--base http://127.0.0.1:<port>` for an existing preview, or `--channel msedge` for an installed Edge. Set `--vista well` to choose the well, or `--pose X Y Z YAW PITCH` for an exact pose in meters/radians. `--report` accepts either a capture manifest or a copied crosshair report; it restores the seed, entry, pose and available size. A capture manifest replays its recorded modes unless `--modes` overrides them. `--modes all` requests every view. Use a new output directory to avoid conflicts with existing PNGs or a manifest.

The command writes progress to stderr and one JSON result to stdout. The versioned manifest records the seed, camera, runtime fingerprint, dimensions, and output files in capture order. Every image uses the same fixed size and fully loaded page neighborhood. Formal lighting keeps bloom and tone mapping but disables camera jitter and temporal accumulation for alignment with the inspection views. Cross-adapter pixel identity is not assumed.

Browser automation can use the same API on a URL with `?capture=1` (and `&no-pointer-lock=1` for automation). No game entry click is required:

```js
const api = window.castleCapture; // version, modes, ready(), capture()
const { spawn } = await api.ready();
const manifest = await api.capture({ pose: spawn, modes: ['lit', 'parts'], width: 640, height: 360 },
  async (frame, pngBlob) => { /* Store frame.filename and pngBlob. */ });
```

From another terminal, pass the printed origin to the browser smoke. The default run controls the engine factory for deterministic session and UI checks in both languages and separately loads the real worker and module graph. `--live` requires WebGPU and Pillow, reads actual GPU probe records, and checks that representative mode frames differ at the same camera pose. Both runs guard native Pointer Lock before navigation.

```powershell
python -B scripts/games/infinite-castle/infinite-castle-smoke.py http://127.0.0.1:<port> --channel chrome
python -B scripts/games/infinite-castle/infinite-castle-smoke.py http://127.0.0.1:<port> --channel msedge --live
```
