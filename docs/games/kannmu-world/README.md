# Kannmu World

The [English](https://kannmu.com/games/kannmu-world/) and [Chinese](https://kannmu.com/games/kannmu-world/zh/) routes share the [site shell](../../../src/render/static-games/shells/kannmu-world.js) and one engine. The browser starts the GPU work as soon as the page opens. Press Enter or Space, or click **Enter the world**, to move around and enable sound.

On a desktop, use WASD to move, hold Shift to move faster, press Space or E to rise, and press Q or C to descend. Press H to open or close the controls while keeping the scene visible. Press Esc to release the pointer and click the scene to lock it again. You can also hold and drag to look while the pointer is free. On a touch screen, drag to look and hold the movement buttons to move.

Under **Audio & View**, change **Look sensitivity** to save it in the current browser. **More** contains **Invert vertical look** and **Copy snapshot link**. Select **Pause** under **Time speed** before copying if you want the recipient to open the scene at the same solar time.

## Build and stage

The engine and its locked dependencies live in `local/games/kannmu-world/`. From that directory:

```powershell
$env:KANNMU_SITE_ROOT='D:/path/to/task-worktree' # Shared input source and staging destination
npm ci
$env:KANNMU_HEADLESS_WEBGPU='1' # Requires Python Playwright and installed Chrome
npm test
npm run build
node scripts/audit.mjs
node scripts/offline.mjs
npm run stage:site
```

Vite generates both routes and a content-addressed offline cache. The staging script installs only the engine assets and offline metadata and updates the Liquid shell references. The [game publishing guide](../../../scripts/games/README.md) covers site validation.

## Hardware acceptance

The [interaction check](../../../scripts/games/kannmu-world/accept.py) and [GPU benchmark](../../../scripts/games/kannmu-world/benchmark.py) use installed Chrome, Python Playwright, Pillow and the local game project. Both run headless. Interaction tests exercise trusted keyboard and mouse gestures with a modeled Pointer Lock result. Use an isolated VM or Linux virtual display for physical pointer capture tests.

```powershell
$env:KANNMU_LOCAL_ROOT='D:/path/to/main-worktree/local'
python -B scripts/games/kannmu-world/accept.py --screens
python -B scripts/games/kannmu-world/benchmark.py --quality auto --terrain beach
python -B scripts/games/kannmu-world/benchmark.py --quality high --terrain pool
python -B scripts/games/kannmu-world/accept.py --root D:/path/to/built-site --route games/kannmu-world/
```

From the game project, `python -B tests/gpu_physics.py` checks the production dispersion and Eulerian probes. `python -B tests/gpu_ocean_atlas.py` reads the independent mip chains and verifies averaging of the slope moments. `node tests/pool-gpu.mjs` exercises the actual solver and box mask, verifies the reflecting boundaries against a mirrored reference, and measures a single damped wave substep with timestamp queries. The Worklet test renders production PCM at 48 kHz and checks finite levels, arrival, spectrum, stereo and decay. Captures and profiles belong in the system temporary directory. The directory uses the shared SVG motif; no catalog screenshot is a runtime asset.

### Observations, 2026-12-07

On Chrome 158 with the RTX 3050 Ti Laptop GPU, the standalone 1080p samples (300 frames each, scale 1, 256² FFT) measured about 60 FPS at the coast, in the white pool and in the salt flats. The rocky shore measured 53.60 FPS at High in the captured preset. Runtime `shaderErrors` was zero across these presets and the mounted interaction run. In that run the first-light worker appeared at 317 ms, the first GPU frame completed at 2.30 s, and the cloud fade finished at 3.22 s. Complex pipeline compile times depend on the driver cache. `firstLightMs` times the CPU preview, `firstFrameMs` times the first GPU submission, and `firstGpuDoneMs` times its completion.

The FFT still uses two shared-memory transforms. The FFT alone measured 0.131 ms median, with a further 0.066 ms for mipmaps and about 0.131 ms for coast foam. Pool substep timing excludes caustics, geometry and mask bakes. The reef uses a 48-sample proxy march and a vertical collision projection. Programmable fragment depth leaves early-depth optimization to the driver. Broad surfaces use filtered mips, and water near the reef uses the simpler coastal refraction model. The pool grid aligns to the solid boxes at the full preset weight. Intermediate terrain blends use the interpolated box depth test. Brine thickness varies over a shallow shelf. Coastal changes use a local shoaling approximation and persistent foam. Wet sand replays the recent wave envelopes.

The 599 m storm fixture reached the Worklet’s PCM threshold in 1.74681 s (geometry 1.74645 s), with the full mix limited to −1 dBFS and RT60 of 5.53 s for the separate stereo tail fixture. The 64 arc-length windows overlap a receding channel’s causal arrivals. A 1 km radial channel spans 2.915 s, so individual cell intervals can reach 45.55 ms. The thunder uses directional stereo cues with the sound arrival clock evaluated at the initial listener position. Listening quality and mobile or Metal GPU performance remain unmeasured.
