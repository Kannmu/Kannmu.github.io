# Tactile Field · 触场

This tool ships as a bilingual, offline-capable `localized-app` at `/tools/tactile-field/` and `/tools/tactile-field/zh/`. The public files here are the compiled release. The maintained TypeScript/Vite project is local at `local/tools/tactile-field/` (not tracked by this publishing repository).

## Build and publish

Use Node.js 22.18+ and npm in the local app directory:

```sh
npm ci
npm test
npm run build:site
npm run verify:dist
```

`build:site` uses `release.mjs` to assemble the shared-shell routes, hashed JS/CSS, JSON manifest, `llms.txt`, optional WebMCP adapter and scoped service worker. It replaces only this tool’s generated files and shell. Set `TACTILE_FIELD_SITE_ROOT` to a separate Kannmu-Site worktree when you need to publish from the maintained local source into that worktree. `npm run build` alone creates standalone `dist/`; it works at a relative path by default, or at a fixed prefix with `VITE_BASE_PATH`.

## Compatibility and acceptance

- URL fragments such as `#M-4K9P2` preserve the short-code format. A code restores the generator’s starting object, not the pose at which it was shared. Old codes remain valid; version 3 uses its own playable rules.
- Next changes families. Remix changes a core interaction or coupling in the current family. On a keyboard: arrows select a physical target, Enter works it, and held Enter plus arrows drags it. On a touchscreen: use up to four contacts, or swipe two fingers left in parallel for Next.
- `node --test scripts/tools/tactile-field/release.test.mjs` verifies the manifest, generated shell, published worker and asset budget without the private source project.
- The standalone browser probes are `test/browser.py`, `test/mechanics-browser.py`, and `test/graphics.py`. Pass the built site URL and `--site` to `browser.py` to also test the shared-shell locale routes and offline reload. Desktop and mobile Playwright contexts are not hardware latency measurements.
- `?diagnostics=1` retains `tactileField.metrics()`, `structure()`, `audio()`, and `audioStress()`. It also reports `mechanic`, `playSignature`, the live pointer lifecycle, and a per-toy state readout via `live()`. Diagnostics do not change a seed or enter a copied share link.
- The capability manifest remains schema 1 with generator version 3. WebMCP still offers `tactile_field_describe_seed` as a read-only lookup in supporting browsers; ordinary play needs no WebMCP API or external service.
