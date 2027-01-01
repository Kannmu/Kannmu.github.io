# Tactile Field · 触场

Open a share link and follow the gesture shown below the toy. You might set off a chain reaction, move a linkage, bounce a ball or move a sculpture. The toy code sets the starting layout, appearance and sound. Your moves and the final position stay in the current session.

## Play and share

- **Next toy / 换一个** (`Space`) opens another toy. **Remix / 换变体** (`R`) opens a variation of the same kind. To use a keyboard, press Tab to focus the toy, choose a part with the arrow keys, and press Enter. To drag, keep holding Enter while you use the arrow keys.
- Press `F` to save or remove the current toy. Your favorites stay in this browser. Open **Saved / 收藏** to play one again or copy its share link. Press `M` to toggle sound. The device synthesizes the sound after you interact.
- The fragment at the end of the URL holds the share code, such as `#V-4K9P2`. It works on either language route. Valid `X`, `M`, `L`, `G`, `K`, `P` and `S` codes still open, including ones saved as favorites. Each old code always opens the same replacement toy, which has a canonical `V-` code. The suffix has 5 to 7 Crockford Base32 digits encoding an unsigned 32-bit integer.
- On HTTPS or localhost, the game’s service worker caches the app. Once that installation succeeds, the cached toy, synthesized sound and both site language routes remain available offline. WebMCP is optional and is not cached at install time.
- While the dominoes are falling, touch a standing tile elsewhere to start another run. When the tiles finish falling, they pause briefly and begin to rise in order. Touch a tile while it is rising to tip it back down. A two-finger swipe changes toys only when both fingers start on empty space and neither is touching the toy.
- When you let go of another toy, watch where its parts come to rest. Springs relax and the marble rolls back to its starting spot. The aqueduct levels out and the beads stay where they rolled. A part with two stable positions or a notch that holds it in place can stay in its new position.

### Reproducible starting points

| Toy | Open | What one gesture does |
| --- | --- | --- |
| Spiral dominoes | [EN](./#V-0000W) / [中文](./zh/#V-0000W) | Tap the contrasting central slab and follow the falling front to the outer end. |
| Six-sector diaphragm | [EN](./#V-TG001H) / [中文](./zh/#V-TG001H) | Sweep the single enamel grip around the rim. Each sector follows the same drive. |
| Elliptical sound bowl | [EN](./#V-C00072) / [中文](./zh/#V-C00072) | Flick the marble; the boundary determines its successive impact points. |
| Rain aqueduct | [EN](./#V-MR043P) / [中文](./zh/#V-MR043P) | Tilt the end of one plaster casting to send its beads around the bends. |
| Sun court | [EN](./#V-8R081T) / [中文](./zh/#V-8R081T) | Slide the sun to sweep the vault's shadow across the floor. |
| Contour skin | [EN](./#V-GC07FK) / [中文](./zh/#V-GC07FK) | Touch the seal; the contours follow the displaced surface rather than its simulation grid. |

## How Next chooses a toy

The sampler applies a standard gesture to a candidate and measures the first 40 simulation steps. It turns the measured motion and contacts into a 16-number fingerprint and compares it with recent toys. The fingerprint measures a response; it is not a share code.

During play, the production app can load its own JS module in a Worker to try fresh seeds away from the screen. A full trial runs until the candidate settles or eight seconds of **simulated** time have elapsed. Without a usable Worker, the app schedules these checks while the current toy is at rest. **Next toy** prefers a fresh qualifying candidate and uses a small, pre-tested reserve for cold starts or rapid clicks. The click selects among prepared candidates rather than running the long trials synchronously. Opening a share link or favorite goes directly to its specified toy, regardless of the recent selection history.

## What the simulation guarantees

- **Linkage:** the player drives one generalized coordinate. Each dyad uses a fixed assembly branch, with a circle/line or circle/circle solution. An interval check covers the input stroke and rejects singular transmissions. Counting Laman edges alone would not prove that a crank can complete a turn. This is a planar kinematic model, not a general solid-body collision simulator.
- **Cascade:** contacts follow the generated neighborhood. A coincidence latch needs two distinct arrivals. An open path can carry a returning pulse along its own contacts; it never needs a drawn wire joining the ends. Falling, indexing, toggling and grain transfer use different state updates.
- **Billiard:** a finite-radius ball has swept collisions against the polygonal approximation of its mathematical boundary. The curved bowls therefore approximate their ideal caustics; they are not exact analytic billiard tables. The aqueduct verifies port compatibility *and* reachability, and the court traces reflection and refraction in its own space.
- **Sculpture:** the conservative potential, dissipation and coupling sums use positive weights. Delayed or one-way impulses are not gradients of a potential. They spend a bounded store charged by the input; after release the regression checks mechanical energy **plus** the remaining charge. Rest can be a new stable pose rather than the initial position.

## Machine interface

[info.json](../../../public/games/tactile-field/info.json) lists four engine IDs (`cascade`, `linkage`, `billiard`, `sculpture`) with English and Chinese labels, controls, share-code format and language entry points. The four records count engines, not individual toys. [llms.txt](llms.txt) links the manifest and explains what a share link preserves.

On the site, the read-only WebMCP action `tactile_field_describe_seed` accepts `{ "code": "V-4K9P2" }` (omit `#`). Older codes use the same parser as the player. A lookup returns:

| Field | Meaning |
| --- | --- |
| `code`, `family` | Canonical share code and its prefix (`V`), even for a legacy input. |
| `engine`, `prototype`, `gesture` | Simulation engine, prototype identifier within it, and suggested gesture (`tap`, `slide`, `rotate`, `flick` or `tilt`). |
| `name`, `hint` | Each is a pair of strings: English, then Simplified Chinese. |
| `axes` | `shape`, `form` and `law`, each an integer from 0 to 1023 inclusive. |
| `material`, `backgroundColor` | Material identifier and six-digit hex background color for this seed. |

Invalid codes are errors. A lookup does not switch the open toy, change storage or play sound. Browsers without WebMCP can still play.

## Source and release

The maintained TypeScript/Vite project is `local/games/tactile-field/`, outside Git. This release directory is **not** a second source tree. With Node.js 22.18+ in the source project, install the locked dependencies if needed (`npm ci`). In PowerShell, point the publisher at the isolated **site worktree**, not the shared source directory:

```powershell
$env:TACTILE_FIELD_SITE_ROOT = 'D:\path\to\site-worktree'  # substitute the isolated site worktree
npm test
npm run build:site
```

After changing a physics equation or the trial measurements, run `npm run calibrate` **before** `npm test`. It measures the current engines and writes the calibration data and starter candidates into the local source; it is not a routine site publish step.

The 500-seed regression uses distinct **selector outputs**, drives their real pointer handlers and checks that motion, contact events and rest occur within eight simulated seconds. The 200-draw cluster check uses only measured responses and an explicit cosine radius of 0.12; it is not a count of perceptually different games. `test/sampling-budget.ts` reports cold and warm timings separately; set `TACTILE_STRICT_TIMING=1` to also fail on any fresh 40-step trial ≥0.3 ms or any measured selection ≥5 ms. A fast click backed by earlier auditions is not a fast fresh physics trial.

`npm test` runs the source unit tests, the sampling-budget test, `npm run build` (TypeScript checks and Vite) and `npm run verify:dist`. `build:site` rebuilds and runs `release.mjs` to install the same JS/CSS pair in the English and Chinese site routes. Without `TACTILE_FIELD_SITE_ROOT` the publisher defaults to the site containing the source project. To check a standalone build without publishing, run `npm run build` followed by `npm run verify:dist`; `VITE_BASE_PATH` defaults to `./`. Standalone Chinese uses `?lang=zh-CN`; the site uses `/games/tactile-field/zh/`.

`src/data/site/games.yml` supplies the bilingual catalogue copy; `public/info.json` and `public/llms.txt` supply the machine manifest and context, while `webmcp.mjs` supplies the optional site adapter. `release.mjs` sets the Chinese manifest entry to `./zh/`, appends the game query contract to the context and updates the scoped worker fingerprint. Synchronize the `tactile-field` entries of `games.yml`, `game_guides.yml`, `game_interfaces.yml` and `game_query.json` when the contract changes.

## Release checks (site worktree)

1. Run `node --test scripts/games/tactile-field/release.test.mjs`. It checks manifest and query registry agreement, both locale routes, the WebMCP bridge projection, worker assets and bundle size (140,000 gzip bytes for runtime files; 160,000 for the complete game). The bridge test uses injected dependencies; it does not exercise simulation physics.
2. Build Astro in a temporary directory. Set `TACTILE_FIELD_BUILT_SITE` to that directory and rerun the release test to include the compressed size of the rendered localized pages. Run the source project’s `python -B test/browser.py <built-site-directory> --site` to exercise shared-code and offline behavior on the site.
3. If a visible change alters the game’s function, review the `dominoes` preview from `#tf-canvas` using the [shared cover workflow](../../../scripts/site/catalog/README.md); run `npm run check:covers` and `npm run build && npm test` at the site root.
4. Stage the reviewed release paths, then run `node scripts/games/directory-dates.mjs --staged-at <whole-second-UTC-publication-time>` at the site root. Review and stage the resulting `src/data/site/game_updates.json`. The index, not an unstaged edit or this README, determines the directory update time.
