# WFCSpatialGym

WFCSpatialGym is a browser-local reinforcement-learning environment for spatial navigation and reasoning. Humans and agents walk the same continuous, collision-checked building. A seed and curriculum generate the architecture; each step returns observations for the policy and separate diagnostics for the trainer.

## Start locally

From the repository root:

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open the [automation runner](runner.html) on that server at `http://127.0.0.1:8000/gyms/wfc-spatial/runner.html`. This entry needs only a static HTTP server. For the [English Studio](index.html) and [Chinese Studio](zh/index.html) with the site's navigation and theme, build the Jekyll site into a temporary directory, then serve that directory with the same command. WebGL2 is required for images, but the environment can run with `channels: []` for logic-only rollouts.

In the Studio, focus the camera, use **W/A/S/D** to walk, drag or click the pointer-lock control to look around, use **Space** to slow down or **Shift** to sprint, and press **B** to drop a beacon. The instrument panel shows a layered floor plan, the path to the next goal, reward components, and assertions. Configure your own curriculum or pick a preset; pause human input to drive the same episode from a script. Import/export a trace as JSON or JSONL and resume from a running frame.

## Train a policy

Run in the browser or via `page.evaluate`:

```js
const gym = window.WFCSpatialGym;
gym.configure({ task: 'goal_navigation', reward_spec: 'dense_pbrs', channels: ['rgb'] });
let { observation } = gym.reset({ seed: '18446744073709551631' });
const checkpoint = gym.saveState();
const a = gym.step({ type: 'MOVE_AND_LOOK', yaw: 30, distance: 1 });
gym.loadState(checkpoint);
const b = gym.step({ type: 'LOOK_AT', angles: [-45, 0, 45] });
```

Feed `observation` to the policy. Keep `reward`, `telemetry`, checkpoints, and trace files on the trainer side. This source is not a security boundary: use an external harness to isolate a policy from trainer-only browser state.

Python 3.10+:

```sh
python -m pip install playwright
python -m playwright install chromium
python docs/gyms/wfc-spatial/sdk/wfc_spatial_gym.py http://127.0.0.1:8000/gyms/wfc-spatial/runner.html --rgb --vector
```

The [Python SDK](sdk/wfc_spatial_gym.py) uses Gymnasium-style reset and step tuples without a Gymnasium dependency. Its example collects a seeded rollout, tests save/restore and an alternate branch, prints terminal assertions, and can sample three concurrent tabs. See the [complete protocol](llms.txt), [JSON Schema](spec/schema.json), and [repository tests](../../../scripts/gyms/README.md).
