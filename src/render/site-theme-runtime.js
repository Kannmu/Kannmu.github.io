import { versioned } from '../lib/asset-url.js';
import { modulePreloads } from './module-fingerprints.js';

export default function renderSiteThemeRuntimeHtml({ site, modulePaths, moduleVersion }) {
  const versions = site.asset_versions;
  const children = ['/js/ui-sound.mjs', '/js/tactile-voices.mjs'];
  const hints = modulePreloads(children.map(path =>
    modulePaths?.includes(path) ? versioned(path, moduleVersion) : path));
  return `${hints}
<script data-cfasync="false" type="module" async src="${versioned('/js/site-sound.mjs', versions.site_sound_js)}"></script>
<script data-cfasync="false" src="${versioned('/js/site-chrome.js', versions.site_chrome_js)}" defer></script>
`;
}
