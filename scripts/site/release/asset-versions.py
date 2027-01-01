#!/usr/bin/env python3
"""Check or refresh the site-shell asset fingerprints used by Astro pages."""

import argparse
import hashlib
import json
import re
from pathlib import Path


DOCS = Path(__file__).resolve().parents[3] / 'public'
STRATA = DOCS / 'games/strata-courts'
CASTLE = DOCS / 'games/infinite-castle'
CASTLE_ENTRY = CASTLE / 'app.js'
GAME_INPUT = DOCS / 'games/shared/navigation.js'
GAME_CAPTURE = 'games/shared/frame-capture.mjs'
CSV_EXPORT = 'js/csv-export.mjs'
TOOL_CSV_EXPORT = 'tools/shared/csv-export.mjs'
FETCH_JSON = 'js/fetch-json.mjs'
CIVIL_DATE = 'tools/shared/civil-date.mjs'
STASH_MANIFEST = '../src/data/site/stash_runtime.json'
STASH = json.loads((DOCS / STASH_MANIFEST).read_text(encoding='utf-8'))
CAUPA = json.loads((DOCS.parent / 'src/data/site/caupa_runtime.json').read_text(encoding='utf-8'))
RADIO_MANIFEST = '../src/data/site/infinite_radio_runtime.json'
RADIO = json.loads((DOCS / RADIO_MANIFEST).read_text(encoding='utf-8'))
OFFLINE_SHELL = ('../src/lib/tool-offline-worker.js', '../src/lib/offline-chrome.js', '../src/lib/asset-url.js')
ASSETS = {
    'skyrim_interiors_css': 'games/skyrim-interiors/game.css',
    'skyrim_interiors_runtime': (
        'games/shared/navigation.js', 'games/shared/navmesh.mjs',
        # Sort strings rather than platform-specific Paths (mixed-case CELL IDs).
        *sorted(p.relative_to(DOCS).as_posix() for p in (DOCS / 'games/skyrim-interiors').rglob('*')
                if p.is_file() and p.suffix != '.css')),
    'tidekeep_css': 'games/tidekeep/game.css',
    'tidekeep_runtime': (
        'games/shared/navigation.js', 'games/shared/game-storage.mjs', 'games/shared/layered-floor.mjs',
        *(p.relative_to(DOCS).as_posix() for p in sorted((DOCS / 'games/tidekeep').glob('*')) if p.is_file())),
    'ladder_moon_css': 'games/ladder-moon/game.css',
    'ladder_moon_runtime': ('games/shared/game-storage.mjs', 'js/browser-utils.mjs',
                            *(p.relative_to(DOCS).as_posix() for folder in ('shared/incremental', 'ladder-moon')
                              for p in sorted((DOCS / 'games' / folder).glob('*.mjs')))),
    'desert_forest_css': 'games/desert-forest/game.css',
    'desert_forest_runtime': (
        'js/site-sound.mjs', 'js/ui-sound.mjs', 'js/tactile-voices.mjs',
        'games/shared/game-storage.mjs', 'games/shared/world-hash.mjs', 'js/browser-utils.mjs',
        *(p.relative_to(DOCS).as_posix() for folder in ('shared/incremental', 'desert-forest')
          for p in sorted((DOCS / 'games' / folder).glob('*.mjs')))),
    'skyloom_css': 'games/skyloom/game.css',
    'understill_css': 'games/understill/game.css',
    'understill_runtime': (
        'games/shared/game-storage.mjs', 'games/shared/navigation.js', 'games/shared/world-hash.mjs',
        'games/shared/quad-radiosity.mjs', 'games/shared/ray-index.mjs', 'games/shared/diffuse-tail.mjs',
        'games/shared/room-response.mjs', 'games/understill/transport.mjs', 'games/understill/app.mjs',
        'games/understill/footing.mjs', 'games/understill/basin.mjs', 'games/understill/sound.mjs',
        'games/understill/optics.mjs', 'games/understill/light.mjs'),
    'skyloom_runtime': ('games/shared/world-hash.mjs', 'games/shared/game-storage.mjs', 'js/browser-utils.mjs',
                        *(p.relative_to(DOCS).as_posix() for p in sorted((DOCS / 'games/skyloom').glob('*.mjs')))),
    'still_tide_css': 'games/still-tide/game.css',
    'still_tide_runtime': ('games/shared/quad-radiosity.mjs', 'assets/vendor/three/three.module.js',
                           'assets/vendor/three/three.core.js', 'games/shared/navigation.js', 'games/shared/world-hash.mjs',
                           'games/shared/diffuse-tail.mjs', 'games/shared/ray-index.mjs',
                           *(p.relative_to(DOCS).as_posix() for p in sorted((DOCS / 'games/still-tide').glob('*.mjs')))),
    'white_vault_css': 'games/white-vault/game.css',
    'white_vault_runtime': ('games/shared/navigation.js', 'games/shared/world-hash.mjs',
                            'games/shared/diffuse-tail.mjs',
                            *(p.relative_to(DOCS).as_posix() for p in sorted((DOCS / 'games/white-vault').glob('*.mjs')))),
    'about_page_css': 'css/about-page.css',
    'site_css': 'css/site.css',
    'site_palette': 'css/site-palette.css',
    'readability_css': 'css/readability.css',
    'site_chrome_css': 'css/site-chrome.css',
    'site_transitions_css': 'css/site-transitions.css',
    'locale_control_css': 'css/locale-control.css',
    'site_js': 'js/site.js',
    'sw_registration_js': 'js/sw-registration.js',
    'site_chrome_js': 'js/site-chrome.js',
    'site_search_js': 'js/site-search.js',
    'site_prefetch_js': 'js/site-prefetch.js',
    'site_sound_js': ('js/site-sound.mjs', 'js/ui-sound.mjs', 'js/tactile-voices.mjs'),
    'site_webmcp_js': ('js/site-webmcp.js', 'js/webmcp.mjs'),
    'tts_runtime': tuple('js/tts/' + name for name in (
        'tts.mjs', 'article.mjs', 'worker.mjs', 'engine.mjs',
        'lvdou.wasm', 'lvdou-89kb.lvd', 'g2p.wasm', 'g2p.zg2u')),
    'fetch_json_js': FETCH_JSON,
    'site_locale_js': 'js/site-locale.js',
    'academic_sync_js': 'js/academic-sync.js',
    'space_css': 'assets/space/css/space.css',
    'space_pages_css': 'assets/space/css/pages.css',
    'portfolio_viewer_css': ('assets/space/css/portfolio-viewer.css', 'tools/shared/tool-keys.css'),
    'portfolio_room': (
        'tools/shared/orbit-camera.mjs', FETCH_JSON,
        *(p.relative_to(DOCS).as_posix() for p in sorted((DOCS / 'portfolio/gallery').glob('*')) if p.is_file())),
    'portfolio_gallery_js': (
        'js/site-portfolio.mjs', 'js/pholo-layout.mjs', FETCH_JSON, 'js/copy-feedback.mjs', 'js/browser-utils.mjs'),
    'prose_css': 'assets/space/css/prose.css',
    'reading_css': 'css/reading.css',
    'tool_css': 'tools/shared/tool.css',
    'research_css': 'tools/shared/research.css',
    'localized_app_css': 'tools/shared/localized-app.css',
    'tool_header_css': 'tools/shared/tool-header.css',
    'caupa_runtime': ('../src/data/site/caupa_runtime.json', '../src/render/pages/tools/caupa-demo/sw.js',
                      *OFFLINE_SHELL,
                      *(path.lstrip('/') for path in CAUPA['modules'] + CAUPA['styles'] + [CAUPA['icons']])),
    'infinite_radio_runtime': (RADIO_MANIFEST, 'tools/infinite-radio/worker.mjs',
                               *(path.lstrip('/') for path in RADIO['modules'] + RADIO['styles'] + [RADIO['icons']]),
                               *(p.relative_to(DOCS).as_posix() for p in sorted((DOCS / 'tools/infinite-radio').iterdir())
                                 if p.suffix in ('.webp', '.bin'))),
    'tool_boot_js': 'tools/shared/boot.js',
    'stash_runtime': (STASH_MANIFEST, '../src/render/pages/tools/kannmu-stash/sw.js', *OFFLINE_SHELL,
                      *(p.lstrip('/') for p in STASH['modules'] + STASH['styles'] + [STASH['icons']])),
    'text_file_merger_runtime': (
        '../src/layouts/Tool.astro', '../src/render/site-locale.js', '../src/render/text-file-merger.js',
        '../src/render/pages/tools/text-file-merger/sw.js', *OFFLINE_SHELL, 'js/offline-document.js',
        'tools/shared/document-text.mjs', 'tools/shared/document-word-output.mjs', 'js/browser-utils.mjs',
        'tools/shared/local-pipeline.mjs', 'js/webmcp.mjs',
        *(p.relative_to(DOCS).as_posix() for p in sorted((DOCS / 'tools/text-file-merger').iterdir())
          if p.suffix in {'.mjs', '.css', '.webmanifest'}),
    ),
    'game_app_boot_js': ('games/shared/game-app-boot.mjs', 'games/shared/game-runtime.mjs',
                         'games/shared/game-storage.mjs', 'js/browser-utils.mjs', 'js/copy-feedback.mjs'),
    'game_icons': 'games/shared/game-icons.svg',
    'game_guide_css': 'games/shared/game-guide.css',
    'ai_radar_js': 'tools/shared/ai-radar.mjs',
    'ai_prices_css': 'tools/ai-prices/style.css',
    'ai_prices_js': ('tools/ai-prices/app.js', CSV_EXPORT),
    'ai_model_scout_js': ('tools/ai-model-scout/scout.mjs', 'tools/ai-model-scout/ranking.mjs', CSV_EXPORT, FETCH_JSON),
    'ai_oss_js': ('tools/ai-oss/reality.js', 'tools/ai-oss/metrics.js', CSV_EXPORT, FETCH_JSON),
    'undercover_pair_lab_js': ('games/undercover-pair-lab/app.mjs', 'games/undercover-pair-lab/engine.mjs',
                               'games/shared/data-query.mjs', 'games/shared/csv-export.mjs', 'games/shared/game-runtime.mjs',
                               'js/data-query.mjs', 'js/webmcp.mjs', CSV_EXPORT, 'js/browser-utils.mjs', 'js/copy-feedback.mjs', FETCH_JSON),
    'conference_proceedings_js': ('tools/conference-proceedings/app.mjs', FETCH_JSON),
    'journal_output_trends_js': ('tools/journal-output-trends/app.mjs', FETCH_JSON),
    'web_slop_index_js': ('tools/web-slop-index/index.mjs', FETCH_JSON),
    'seu_charging_js': ('tools/seu-charging/app.mjs', 'tools/shared/copy-feedback.mjs'),
    'china_holiday_planner_js': ('tools/china-holiday-planner/app.mjs', 'tools/china-holiday-planner/core.mjs', CIVIL_DATE),
    'china_photo_light_js': ('tools/china-photo-light/app.mjs', 'tools/china-photo-light/light.mjs', CIVIL_DATE),
    'kannmu_world_shell_css': 'games/kannmu-world/shell.css',
    'kannmu_culling_css': 'tools/kannmu-culling/style.css',
    'kannmu_culling_js': (
        'tools/kannmu-culling/app.mjs', 'tools/kannmu-culling/rank.mjs', 'tools/shared/marquee-selection.mjs',
        TOOL_CSV_EXPORT, 'tools/shared/file-intake.mjs', 'tools/shared/local-pipeline.mjs', 'tools/shared/sha256.mjs'),
    'livecrop_js': ('tools/livecrop/app.mjs', 'tools/shared/file-intake.mjs', 'tools/shared/local-pipeline.mjs', 'tools/shared/sha256.mjs'),
    'flight_planner_css': 'tools/flight-planner/flight-planner.css',
    'flight_planner_js': tuple(f'tools/flight-planner/{name}.mjs' for name in ('flight-planner', 'planner', 'globe', 'globe-labels')),
    'camera_prices_css': 'tools/camera-prices/style.css',
    'camera_prices_js': ('tools/camera-prices/app.js', 'tools/shared/copy-feedback.mjs', TOOL_CSV_EXPORT, FETCH_JSON),
    'kuro_css': 'tools/kuro/style.css',
    'kuro_js': 'tools/kuro/app.mjs',
    'reading_friction_css': 'tools/reading-friction/style.css',
    'reading_friction_js': ('tools/reading-friction/app.mjs', 'tools/shared/copy-feedback.mjs'),
    'journal_research_runtime': (
        'tools/oa-journal-finder/app.mjs', 'tools/journal-apc-compare/app.mjs',
        'tools/shared/journal-identity.mjs', 'tools/shared/research-pager.mjs'),
    'incremental_ui_css': 'games/shared/incremental/ui.css',
    'catalog_directory_css': 'css/catalog-directory.css',
    'catalog_directory_js': (
        'js/catalog-directory.mjs', 'js/catalog-search.mjs', 'js/catalog-favorites.mjs'),
    'article_reader_js': 'js/article-reader.js',
    'post_contents_css': 'assets/space/css/post-contents.css',
    # The import map, localized DOM and stylesheet must switch together on a deploy.
    'wfc_spatial_runtime': (
        '../src/layouts/Gym.astro', '../src/render/module-fingerprints.js', '../src/lib/asset-url.js', '../src/components/gym/Studio.astro', '../src/components/gym/Runner.astro',
        'js/browser-utils.mjs', 'js/webmcp.mjs',
        *(p.relative_to(DOCS).as_posix() for p in sorted((DOCS / 'gyms/wfc-spatial').rglob('*'), key=lambda p: p.as_posix())
          if p.suffix in {'.js', '.mjs', '.html', '.css'} and p.is_file()),
    ),
    'paint_moon_css': 'games/paint-moon/game.css',
    'paint_moon_runtime': (
        'games/paint-moon/app.mjs', 'games/paint-moon/art.mjs', 'games/paint-moon/rules.mjs',
        'games/paint-moon/surface.mjs', 'games/paint-moon/luna.webp', 'games/shared/world-hash.mjs',
        'games/shared/game-storage.mjs', 'js/browser-utils.mjs',
        *(f'games/shared/incremental/{name}.mjs' for name in ('engine', 'save', 'ui', 'format', 'progress'))),
    'strata_courts_css': 'games/strata-courts/game.css',
    'strata_courts_runtime': tuple((STRATA / name).relative_to(DOCS).as_posix() for name in (
        'app.min.js', 'district.worker.min.js')),
    'infinite_castle_css': 'games/infinite-castle/game.css',
    'infinite_castle_runtime': (
        CASTLE_ENTRY.relative_to(DOCS).as_posix(),
        GAME_INPUT.relative_to(DOCS).as_posix(),
        GAME_CAPTURE,
        'games/shared/world-hash.mjs', 'games/shared/game-runtime.mjs', 'js/copy-feedback.mjs', 'js/browser-utils.mjs',
        '../src/layouts/Game.astro', '../src/render/module-fingerprints.js', '../src/lib/asset-url.js',
        *(p.relative_to(DOCS).as_posix() for p in
          sorted(CASTLE.rglob('*'), key=lambda p: p.as_posix())
           if p.suffix in {'.js', '.mjs', '.wgsl', '.bin'} and p != CASTLE_ENTRY and p.name != 'sdf-verify.js' and p.is_file())),
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true', help='update the reserved asset_versions block')
    args = parser.parse_args()
    config = DOCS.parent / 'src/data/site.yml'
    text = config.read_bytes()
    match = re.search(rb'^asset_versions:\r?\n(?:^  [a-z_]+: [^\r\n]+\r?\n)+', text, re.MULTILINE)
    if not match:
        parser.error('missing asset_versions block')

    newline = b'\r\n' if b'\r\n' in match[0] else b'\n'
    expected = ['asset_versions:']
    for key, paths in ASSETS.items():
        chunks = [paths] if isinstance(paths, str) else paths
        def asset_bytes(path):
            data = (DOCS / path).read_bytes()
            # Normalize checkout line endings only for text. Binary streams
            # can contain CRLF by coincidence and must be hashed byte-for-byte.
            if path.endswith(('.js', '.mjs', '.css', '.json', '.html', '.astro', '.svg', '.wgsl', '.webmanifest')):
                return data.replace(b'\r\n', b'\n')
            return data
        payload = b'\0'.join(asset_bytes(path) for path in chunks)
        expected.append(f"  {key}: '{hashlib.sha256(payload).hexdigest()[:12]}'")
    block = newline.join(line.encode('ascii') for line in expected) + newline
    if block != match[0]:
        if not args.write:
            parser.error('stale asset_versions; run python scripts/site/release/asset-versions.py --write')
        config.write_bytes(text[:match.start()] + block + text[match.end():])
        print('Updated asset_versions.')
    else:
        print('Asset versions match.')


if __name__ == '__main__':
    main()
