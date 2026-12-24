# WFC-Spatial

**Walk into the light around stone 1.** Across the atrium it may look close; getting there might mean finding a ramp to the gallery above. A person at the keyboard and a policy sending actions walk the same building.

## Open the doors

Build and serve the site from the repository root:

```sh
npm run build
python scripts/site/preview/serve-site.py dist --port 8000
```

Open [the building](http://127.0.0.1:8000/gyms/wfc-spatial/) or [中文入口](http://127.0.0.1:8000/gyms/wfc-spatial/zh/). Click the view, move with **W A S D**, look with the mouse, press **Esc** to release it. Drag to look if pointer lock is unavailable. WebGL2 is required for images. On a host serving `.js` with the wrong MIME type, use `python scripts/site/preview/serve-site.py` with the built site instead.

| Task | How to finish |
| --- | --- |
| **Find** | Enter the ring around **1**. At complexity 4 or 5, continue to **2**. |
| **Return** | Visit **1**, then walk back through the **S** ring. Try a shorter way home. |
| **Relocalize** | Explore until you are moved to somewhere you visited. Find **S** again, or give your estimated pose. |

**Inspector** (or `?inspect=1`) opens the reward breakdown, floor map, camera channels, API examples and trace replay. Keep it closed for unaided play. Follow the [agent protocol](../../../public/gyms/wfc-spatial/llms.txt) for coordinates, signal definitions, termination and camera decoding.

## Train a policy

Open the [runner](http://127.0.0.1:8000/gyms/wfc-spatial/runner.html). In its console:

```js
const gym = window.WFCSpatialGym;
let {observation} = gym.reset({seed: 'limestone', task: 'return', complexity: 2,
                               sensors: ['rgb'], reward: 'dense'});
const fork = gym.saveState();
const left = gym.step({type: 'ACT', forward: 1.5, yaw: -35});
gym.loadState(fork);
const right = gym.step({type: 'ACT', forward: 1.5, yaw: 35});
// Hand ONLY right.observation to the policy. Score using right.telemetry on the trainer.
```

Python 3.10+ requires only Playwright and its Chromium binary. Run the SDK self-check against the local server:

```sh
python -m pip install playwright
python -m playwright install chromium
python -B public/gyms/wfc-spatial/sdk/wfc_spatial_gym.py http://127.0.0.1:8000/gyms/wfc-spatial/runner.html --rgb
```

With the `sdk` directory on `PYTHONPATH`:

```python
from wfc_spatial_gym import WFCSpatialGym, AsyncVectorWFCSpatial

with WFCSpatialGym(config={'sensors': [], 'reward': {'geodesic_delta_m': .1}}) as env:
    obs, info = env.reset(seed=2**95 + 7, complexity=3)
    branch_point = env.save_state()
    obs, reward, terminated, truncated, info = env.step({'type': 'ACT', 'forward': 1})
    signals = info['telemetry']

async def compare(url, state):
    async with await AsyncVectorWFCSpatial.create(3, url) as pool:
        await pool.fork(state)
        return await pool.step([{'type': 'ACT', 'yaw': a, 'forward': 1} for a in (-60, 0, 60)])
```

`sensors: []` skips GPU readback; ray-based verification and physical movement still run. A warm checkpoint reuses the geometry already present in a tab. Cold restores, pixel readback, long histories and generation of a new chunk do not share that latency. In optional unbounded mode, crossing a portal is physically continuous, but generating the next building slice can pause a step. A vector batch uses one browser with independent tabs and returns results in action order. Nothing auto-resets a finished episode. Keep the environment object, Inspector, verifier, traces and checkpoints out of the policy's process; a browser global is not an access-control boundary.

## How the building fits together

A seed places the atrium, belvederes, bridge landings and inclined promenades. A six-face constraint solver then collapses the **whole volume**: an open face may merge rooms sideways or open a view through the floor above. The solver propagates incompatible socket removals before making its next minimum-domain choice. The baked collision graph must contain a usable cycle between storeys and paths from the entrance to both rings; rejected candidates are retried deterministically. Each complexity/extent combination has a tested fallback circulation plan.

The mesh builder clips overlapping coplanar faces before baking vertex occlusion in a half-metre occupancy grid. The same slabs, rails and inclines supply capsule collisions and the clearance-tested 3D navigation graph. RGB uses cached directional depth shadows; camera-space normals, semantic classes and metric depth are read from a separate framebuffer. Turning the camera does not rebuild the architectural shadow map.

## Verify changes

```sh
node --test scripts/gyms/wfc-spatial/*.test.mjs
python -m pip install jsonschema playwright
python -m playwright install chromium
python -B scripts/gyms/wfc-spatial/smoke.py
```

Tests run outside the published project. The browser check starts a local HTTP server; supply a site root URL to test deployed artifacts. The [JSON Schema](../../../public/gyms/wfc-spatial/spec/schema.json) is the machine contract. The native pages and the site's bilingual routes use the same ES modules, no asset build, remote textures, or parallel simulator.

## Human traces

The five files in `data/human/` are lossless gzip streams, one per complexity level. Use `gzip.open(path, 'rt', encoding='utf-8')` and parse each line as JSON. The browser and the scoring protocol do not load these recordings.
