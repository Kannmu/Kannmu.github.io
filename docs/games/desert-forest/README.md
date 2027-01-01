# Forest the Desert / 把沙漠种满树

Entry: `/games/desert-forest/` and `/games/desert-forest/zh/`. The same `standalone-game` shell renders `src/render/desert-forest.js` in both languages. The two `/guide/` pages use `src/render/desert-forest-guide.js`. The companion Markdown pair is `src/content/articles/{en,zh}/desert-forest.md`.

## Runtime

- `public/games/desert-forest/app.mjs`: shared incremental engine, UI bindings, browser download, site control sounds. No server, worker, remote assets, GPU or audio permission required. Modern browser with modules, import maps, Canvas 2D, ResizeObserver and dialog. All play controls use native buttons. The landscape is the main button: pointer/tap chooses coordinates, keyboard plants at center. Backgrounding commits a checkpoint rather than pausing production. Escape closes dialogs or restores the HUD. The reading section follows the full-height play surface.
- `forest.mjs`: immutable rules. `kannmu-games:desert-forest:save`, schema 1 (first release; no previous schema). A whole tree drops one seed. Equipment totals are prefix sums of rounded costs, so the seed balance never needs its own saved field. Forest growth integrates at constant rate between actions, clamped to the target, with an eight-hour cap per absence. Only actual whole trees grown count towards offline statistics. Equipment doubles its base every 10 levels; total levels grant ×1.11 every 25. First eight journeys grant ×1.12 and a choice of additive auto/tap bonuses, while doubling area to 25.6 billion trees. After that, landscape seeds keep changing without further scaling. Lifetime trees derive from completed targets plus the current count.
- `landscape.mjs`: original hand-coded pixel art, seeded by the journey number with shared `mixUint32`. The oldest of up to 96 normalized planting coordinates determines the lake and the radial growth field. A counting sort ranks pixels by warped distance. The display scale magnifies small forests (`coverage ** .42`); use the exact counter for balance checks. Rebuild rank only on origin/viewport/world change. Sprites and ground layers are cached. Motion respects reduced-motion preferences.
- `oasis.webp` is a lossless, UI-free capture from that renderer. Reproduce in a clean local preview at 960 × 650, DPR 1, reduced motion. In the console `const view = await import('/games/desert-forest/landscape.mjs'); const canvas = document.createElement('canvas'); canvas.style.cssText='width:960px;height:650px;position:fixed;inset:0;image-rendering:pixelated'; document.body.append(canvas); view.landscape(canvas).update({ round:0, trees:16000000, levels:[12,12,10,5,1,0], marks:[[.46,.51]] });` Capture that canvas at CSS size, encode with Pillow `Image.open(frame).save('public/games/desert-forest/oasis.webp', lossless=True)`. Run `python -B scripts/site/catalog/covers.py --out "$TMPDIR" desert-forest`, inspect, then copy `desert-forest.webp` to `src/assets/catalog/`. The article illustration is the original `seed-to-oasis` motif in `src/lib/catalog-art/functional.mjs`.

## Checks from repo root

Node 24, Python 3 with PyYAML and WebP-enabled Pillow. Browser test uses an external Playwright installation (`PLAYWRIGHT_MODULE` may point to the absolute `playwright-core/index.mjs` and `CHROME` to a Chromium executable). No extra dependency in the site build. Optional `SHOTS` points to a temporary screenshot folder.

```sh
npm ci
python -B scripts/site/release/asset-versions.py --write
python -B scripts/site/release/asset-versions.py
node scripts/site/reuse/reuse.mjs check
node --test scripts/games/desert-forest/*.test.mjs
npm run check:covers
npm run check
python -B scripts/site/release/check-site.py dist --new-since origin/master
python -u -B scripts/site/preview/serve-site.py dist --port 0
# Second terminal, substitute the printed port
node scripts/games/desert-forest/browser.mjs http://127.0.0.1:PORT
```

The ten-desert test plants 20 times per map, then buys affordable automation from highest tier down every 15 seconds. This is a reproducible pacing check, not an optimal strategy. Browser checks use fresh contexts with real local storage, download/import through the UI, synthetic pagehide/pageshow with a clock offset, separate tabs, and a denied-write case. Large milestones are loaded as validated JSON fixtures; no cheat entry points ship.
