# WFC-Spatial

WFC-Spatial generates a building with several floors from a seed. The tasks use rings around numbered stones and the starting point, S. You can walk the routes at the keyboard or send actions through the runner API. Both use the same building and movement rules.

## Open the building in a browser

Build and serve the site from the repository root:

```sh
npm run build
python scripts/site/preview/serve-site.py dist --port 8000
```

Open [the building](http://127.0.0.1:8000/gyms/wfc-spatial/) or [中文入口](http://127.0.0.1:8000/gyms/wfc-spatial/zh/). Click the view and use **W A S D** to move. Look around with the mouse and press **Esc** to release the pointer. If the browser cannot lock the pointer, drag within the view to look around. Images require WebGL2. If the host serves `.js` with the wrong MIME type, serve the built site with `python scripts/site/preview/serve-site.py`.

| Task | How to finish |
| --- | --- |
| **Find** | Enter the ring around **1**. At complexity 4 or 5, continue to **2**. |
| **Return** | Visit **1**, then walk back through the **S** ring. Try a shorter way home. |
| **Relocalize** | Explore until you are moved to somewhere you visited. Find **S** again, or give your estimated pose. |

Open **Inspector** with the button in the view or with `?inspect=1`. It contains the reward breakdown, floor map, camera channels, API examples and trace replay. For a walk without a map, keep it closed until the episode ends. Then click **View trajectory** to open **Map** and pick a level under **Floor** to compare the route you walked with the shortest route. Use the [agent protocol](../../../public/gyms/wfc-spatial/llms.txt) for coordinates, signal definitions, termination rules and camera decoding.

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

Use `sensors: []` to skip GPU readback while still running ray-based verification and physical movement. A warm restore reuses the geometry already in the tab. Restoring in a fresh tab, reading pixels, handling longer histories and generating a new chunk can take more time. In optional unbounded mode, movement through a portal is continuous, though generating the next section can delay a step. A vector batch uses independent tabs in one browser and returns results in action order. Reset explicitly after an episode ends. Keep the environment object, Inspector, verifier, traces and checkpoints outside the policy process. A browser global does not enforce this isolation.

## How the building fits together

The seed places the atrium, viewing platforms, bridge landings and ramps. The solver chooses a module for each cell in the building. Its six faces have sockets that must match the adjoining cells, so openings can connect rooms sideways or give a view through the floor above. When a choice removes incompatible options from nearby cells, the solver continues with the cell that has the fewest options left. The resulting collision graph needs a walkable loop between floors and paths from the entrance to both rings. If a building fails these checks, the generator retries in a fixed order. There is a tested fallback route plan for each combination of complexity and extent.

The mesh builder clips overlapping faces in the same plane, then uses a half-metre grid of occupied space to calculate occlusion at the vertices. The same slabs, rails and ramps support capsule collision checks and a 3D navigation graph checked for clearance. The RGB view reuses cached directional depth shadows when the camera turns. Camera-space normals, semantic classes and depth in metres come from a separate framebuffer.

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
