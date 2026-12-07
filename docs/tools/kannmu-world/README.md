# Kannmu World

The [English entry](index.html) and [Simplified Chinese entry](zh/index.html) use the same [Jekyll shell](../../_includes/static-tools/shells/kannmu-world.html), [shell CSS](shell.css), and published renderer. The shell owns site navigation and the two entry states; the renderer owns WebGPU, the canvas, and audio. Keep the existing `start-card`, `unsupported`, and `controls` IDs when changing the shell.

## Build and verify

Shell changes only need the site build. After editing the shell stylesheet, run `python -B scripts/site/release/asset-versions.py --write` from the repository root. The local renderer source is in `local/tools/kannmu-world/`; its `npm test` and `npm run build` run separately. Follow the [shared tool release guide](../../../scripts/tools/README.md) before replacing the published bundles. The [tool manifest](../../_data/tools.json) provides bilingual cards and search copy; align the local publishing metadata with it before restaging.

Run `python -B scripts/site/shell/site-chrome-smoke.py <local-site-origin> --channel chromium` for both languages, narrow screens and the no-WebGPU fallback. On a WebGPU-capable browser, start rendering and check that the entry card hides and the controls still open. After changing cached shell resources, also check offline reload in both languages and advance the cache name in [the scoped worker](sw.js).
