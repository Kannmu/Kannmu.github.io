# Local site preview and visual QA

Run from the repository root. The preview server and screenshot harness live outside `docs/`, so neither is published. Keep builds and screenshots in a task directory under the system temporary directory.

```powershell
$qa = Join-Path ([System.IO.Path]::GetTempPath()) ('kannmu-preview-' + [guid]::NewGuid().ToString('N'))
jekyll build --source docs --config docs/_config.yml,scripts/site/preview/jekyll.yml --destination "$qa/site" --disable-disk-cache
python -u -B scripts/site/preview/serve-site.py "$qa/site" --port 0
```

In another terminal, set `$origin` to the loopback origin printed by the server and `$qa` to the same temporary path. [shot.mjs](shot.mjs) uses a local Windows Chrome installation in its default location via the DevTools Protocol; it needs Node 22+ and no npm dependencies.

```powershell
# Full page, light theme
node scripts/site/preview/shot.mjs "$origin/" "$qa/home.png" 1440 900 full light

# One viewport after scrolling 1000 px, dark theme
node scripts/site/preview/shot.mjs "$origin/about/" "$qa/about.png" 1440 1000 scroll dark 1 1000

# Mobile-width viewport
node scripts/site/preview/shot.mjs "$origin/" "$qa/mobile.png" 390 844 viewport light
```

Arguments: `url out [width] [height] [full|viewport|scroll|clip] [light|dark] [scale] [scrollY]`. The probe prints page height, theme, language, and any captured console errors. Stop the local server and clean up the task directory after review.
