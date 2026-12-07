# Tactile Field · 触场

A share code generates a small machine: the initial parts, their connections, how they respond to touch, and what they sound like. The code **does not** save a pose, a recording or someone’s play history. The canvas, physics and synthesized audio run in the browser without an account.

## Play and share

- Try the gesture suggested by the machine. Tab to the canvas, then use arrows to select a part and Enter to press it. Hold Enter and use the arrows to drag. Up to four contacts can work parts independently.
- **Next toy / 换一个** (`Space` or a quick two-finger swipe to the left) chooses a structurally different machine. **Remix / 换变体** (`R`) changes its response, grafts a connection, adds a shared layer or couples parts symmetrically.
- **Saved / 收藏** (`F`) keeps favorites locally. Copy a link to share the starting blueprint. New codes look like `#X-4K9P2`. Older M/L/G/K/P/S prefixes still work through the same compiler; they do not select separate engines or reproduce a retired toy. Numeric portions accept five to seven Crockford Base32 digits fitting an unsigned 32-bit integer.
- The first trusted gesture unlocks sound. Fast taps of the same material within 120 ms brighten its attack and shorten its tail without transposing the fundamental. A sliding contact can produce a faint, speed-dependent grain sound. `M` mutes; Settings also offers Gentle motion.

Three reproducible play checks (use the same fragments on either language route):

| Code | Try this | What to look for |
| --- | --- | --- |
| `#X-0X5E7` | Turn the toothed wheel in the light court. | The silver strip on the wheel redirects the beam; the sensor reacts when the beam reaches it. |
| `#X-0DBC2` | Hold a cell in the sand tray. | Grains topple along neighboring cells; pulses advance the adjacent wheel, which returns motion through a crank. |
| `#X-0RJCJ` | Trace an arc across the Voronoi field. | Symmetric fronts propagate through a 119-cell instrument; cells recover before they can fire again. |

## Source and release

The maintained TypeScript/Vite project is `local/tools/tactile-field/`, outside Git. This directory contains the compiled release, **not** a second source tree. With Node.js 22.18+ and npm in that project:

```sh
npm ci
npm test
npm run build:site
npm run verify:dist
```

Set `TACTILE_FIELD_SITE_ROOT` to the isolated publishing worktree before running `build:site`. `npm run build` alone creates standalone `dist/`; it respects the relative default base or a fixed `VITE_BASE_PATH`. The standalone Chinese entry uses `?lang=zh-CN`; the site uses `/tools/tactile-field/` and `/tools/tactile-field/zh/`. The release step references **the same compiled JS and CSS** for all routes. A content fingerprint refreshes the scoped offline cache when its contents change. Source, dependencies, samples and source maps are not published.

`tool.json` supplies the source descriptions and guide; `public/info.json` and `public/llms.txt` supply the capability manifest and machine context. The publisher adjusts the Chinese entry for the site, includes the query contract, and installs the optional site-only WebMCP adapter. When changing the contract, also update the site’s tool, guide, interface and query registries under `docs/_data/`.

## Machine interface

Read `info.json` for the three spatial arrangements (singular object, deck, overlay), code format and controls. They are **not a count of playable machines**. The manifest retains its protocol `schema_version`, not a generator release number. `llms.txt` links to the routes and manifest.

The read-only WebMCP action `tactile_field_describe_seed` accepts `{ "code": "X-4K9P2" }` (omit `#`). It returns the canonical code, its prefix (`family`, retained for consumers of older codes), material, background color, `paradigm`, `symmetry`, `boundary`, `nodes`, `laws`, `transducers`, `wlHash` and `hint` (English, then Simplified Chinese). The topology hash is not a replay token. Invalid codes are errors; requesting a description does not instantiate a toy, play sound, alter storage or change the current URL. Ordinary play does not require WebMCP.

## Acceptance

- In the site worktree, `node --test scripts/tools/tactile-field/release.test.mjs` verifies the localized routes, registry, manifest, WebMCP projection, exact worker asset list and compressed budget using only the published files.
- The source project’s `npm test` includes the response curves and pitch mapping. `?diagnostics=1` enables `tactileField.metrics()`, `structure()`, `live()`, `audio()` and `audioStress()`. The last renders stereo PCM with OfflineAudioContext, including tests for repeat brightness, unchanged pitch, shorter decay, speed-sensitive friction, mute, voice limits and output ceiling. These are digital signal tests, not measurements of speaker or hardware latency.
- The pure compiler tests independently recompute cosine distance (without the graph-hash bonus) over 100 deterministic histories of 50 Next actions. Each 15-visit window must have distinct hashes. A separate reachability test counts more than 120,000 distinct rule graphs after discarding seeds, coordinates, counts, colors, sound and coefficients. This is a structural lower bound, not a count of perceptually distinguishable games.
- The runtime tests excite 500 cyclic machines and advance the actual physical states, not surrogate equations. Field tests check conserved liquid volume, local avalanche transfer, refractory steps and directional flow. Excitable fronts consume transmission energy: they can propagate after release, but do not form a permanently powered oscillator with no input. Shared-surface tests measure bead/string collisions, field back-reaction and moving-mirror intersections.
- To distinguish a slow selection from expensive paint, the isolated warm benchmark times 28 candidate graphs separately from scoring against 36 visits and materializing the one winner. Both 400-sample maxima must pass the 2 ms budget. It prints cold start, warm-up, mean, p50, p95, p99 and max; the unit benchmark serializes the window but does not time browser storage I/O. Run `python -B test/selection.py <built-site-directory>` (also with `--mobile`) for 50 trusted browser clicks. `tactileField.metrics().lastSelectionMs` includes the Next sampler's synchronous history update but excludes machine construction and painting. Timing is not a hard real-time guarantee.
- Use the source project’s Playwright probes (`test/browser.py`, `test/mechanics-browser.py`, `test/graphics.py`) for input, rendering and offline behavior. Use `--site` with `browser.py` against a built site to include both localized routes and offline reloads.
