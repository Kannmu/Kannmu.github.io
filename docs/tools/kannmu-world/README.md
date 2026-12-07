# Kannmu World

The [English](index.html) and [Chinese](zh/index.html) routes share the [site shell](../../_includes/static-tools/shells/kannmu-world.html), [navigation styles](shell.css) and one engine. The GPU starts on navigation. Enter/Space enables audio and roaming; H toggles a **non-modal** drawer, WASD moves, Q dives and E rises. Clock speed changes the ephemeris and tide, not the wave integration step. All terrain, cloud volumes, waves and sounds are synthesized locally.

## Build and stage

The engine and its locked dependencies live in `local/tools/kannmu-world/` (intentionally not committed to the site repository). From there:

```powershell
npm ci
npm test
npm run build
node scripts/audit.mjs
# Target the current TASK worktree, not the main publishing worktree.
$env:KANNMU_SITE_ROOT='D:/path/to/task-worktree'
npm run stage:site
```

The build generates both standalone routes, the worker and its content-addressed offline cache. The staging script installs only the engine assets and worker metadata and updates the existing Liquid shell references. It must not replace the two Jekyll routes, WebMCP adapter, or this guide. Run `python -B scripts/site/release/asset-versions.py --write` from the site root after shell CSS changes. Use the [tool publishing guide](../../../scripts/tools/README.md) for site checks.

## Headless acceptance

The [interaction check](../../../scripts/tools/kannmu-world/accept.py) and [GPU benchmark](../../../scripts/tools/kannmu-world/benchmark.py) require installed Chrome, Python Playwright, Pillow and the local tool checkout. No visible browser is opened. From the task worktree:

```powershell
$env:KANNMU_LOCAL_ROOT='D:/path/to/main-worktree/local'
python -B scripts/tools/kannmu-world/accept.py --screens
python -B scripts/tools/kannmu-world/benchmark.py --quality high
# After a Jekyll build, repeat on the mounted site, not just standalone HTML:
python -B scripts/tools/kannmu-world/accept.py --root D:/path/to/built-site --route tools/kannmu-world/
```

- Before any gesture, check that the live canvas fills the viewport, the title is visible and audio is still locked. Exercise drawer focus, 3600× and pause, weather presets, quality swaps, manual lightning, Q/E, both offline routes and the no-WebGPU fallback.
- `window.__worldStats` times are relative to navigation: `firstLightMs` is a low-resolution worker raycast, **not an FFT frame**; `firstFrameMs` is the first WebGPU submission and `firstGpuDoneMs` its queue completion. `cloudsVisibleMs` and `cloudsFullMs` time the volume fade. `fps` is a smoothed animation-frame rate, not a pure GPU benchmark. Report the adapter, canvas scale, quality and sample window alongside timing results.
- For actual FFT variance, atlas seams and camera probe agreement, use the local `tests/gpu_physics.py` and `tests/gpu_ocean_atlas.py`. The optional numerical FFT unit test is enabled with `KANNMU_HEADLESS_WEBGPU=1`. For audio use the production Worklet regression (propagation delay, storm masking and stereo-linked limiting); do not infer listening quality from FPS or mix peaks.
- All test captures belong in system TEMP. Do not copy test audio, reference renders or textures into the tool. The catalog cover is separate site navigation content and is never loaded or cached by the tool.

### Measured acceptance snapshot (2026-12-07)

Headless Chrome 158, RTX 3050 Ti Laptop GPU (hardware adapter, not fallback), 1920×1080. On the final mounted site, navigation to dynamic worker preview was **245 ms**; GPU device ready **540 ms**, first FFT frame submitted **1,029 ms**, completed **1,068 ms**. Clouds started to appear at **1,245 ms**, reached full opacity at **1,844 ms**, and deferred architectural pipelines finished at **2,545 ms**. The <400 ms *full WebGPU* and 1.2 s *full cloud* targets were **not** met. Startup depends on driver/cache state. The first-light worker is a reduced-resolution scene approximation, not the finished renderer.

At auto quality the stable coast sample was **60.03 FPS**, scale 1, frame interval p50 **16.7 ms**, p95 **16.8 ms**. With both builds fixed at 256², timestamp-query medians for the FFT were **0.852 → 0.131 ms** (17 → 2 passes); evolve + FFT + post were **0.983 → 0.262 ms**. These measurements do not include rendering, atlas transfer or audio. A full numerical run passed 37 tests including both GPU DFT comparisons. The final site interaction pass compiled 24 modules across quality changes without shader or uncaptured WebGPU errors. The standalone audit was **76,138 gzip bytes**, and the built Jekyll tool directory **81,095 gzip bytes** (no binary media in either).

Extreme-weather Worklet regression (48 kHz, non-HRTF): a 599.03 m strike arrived after **1.74650 s**. Thunder peaked at −5.70 dBFS vs −19.46 dBFS ambient RMS (ambient peak −7.82 dBFS); final mix peak −4.98 dBFS at full volume. The stereo limiter stopped a separate overload at −1.00 dBFS. These are waveform measurements, not a headphone listening test. Wet sand is an analytical replay of recent swash, not a persistent wetness texture; mobile hardware and Apple Silicon performance were not benchmarked.
