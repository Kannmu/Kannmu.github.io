import { versioned } from '../lib/asset-url.js';
import { modulePreloads } from './module-fingerprints.js';

export default function renderSiteThemeRuntimeHtml({ site, page, modulePaths, moduleVersion }) {
  const versions = site.asset_versions;
  // The async entry already starts in the head. Discover its children in parallel,
  // except on the static Remote preview which does not allow active resource hints.
  const children = ['/js/ui-sound.mjs', '/js/tactile-voices.mjs'];
  const hints = page?.tool_id === 'kannmu-remote' ? '' : modulePreloads(children.map(path =>
    modulePaths?.includes(path) ? versioned(path, moduleVersion) : path));
  return `${hints}
<script data-cfasync="false" type="module" async src="${versioned('/js/site-sound.mjs', versions.site_sound_js)}"></script>
<script data-cfasync="false" src="${versioned('/js/site-chrome.js', versions.site_chrome_js)}" defer></script>
`;
}
