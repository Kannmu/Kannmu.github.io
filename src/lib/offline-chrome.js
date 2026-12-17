import { versioned } from './asset-url.js';

// URLs shared by installed workspaces. Each worker chooses whether to store the search index.
export function offlineChromeAssets(site, { discovery = true } = {}) {
  const v = site.asset_versions;
  return [
    site.tool_icon_path, '/favicon.ico', '/tools/shared/dialog-events.mjs',
    '/js/browser-utils.mjs', '/js/copy-feedback.mjs', '/js/ui-sound.mjs', '/js/tactile-voices.mjs',
    '/js/webmcp.mjs',
    ...(discovery ? [versioned('/js/site-webmcp.js', v.site_webmcp_js),
      '/js/article-search.mjs', '/js/catalog-search.mjs'] : []),
    versioned('/js/site-prefetch.js', v.site_prefetch_js),
    versioned('/js/fetch-json.mjs', v.fetch_json_js),
    versioned('/js/site-sound.mjs', v.site_sound_js),
    ...['site-locale', 'site-chrome', 'site-search']
      .map(name => versioned(`/js/${name}.js`, v[`${name.replace('-', '_')}_js`])),
    versioned('/css/site-palette.css', v.site_palette),
    ...['locale-control', 'site-transitions', 'site-chrome', 'readability']
      .map(name => versioned(`/css/${name}.css`, v[`${name.replace('-', '_')}_css`])),
  ];
}
