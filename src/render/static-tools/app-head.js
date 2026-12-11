import renderAdsHtml from '../ads.js';
import renderToolMachineHeadHtml from '../tool-machine-head.js';
import renderToolShellAssetsHtml from '../tool-shell-assets.js';
import renderSiteChromeAssetsHtml from '../site-chrome-assets.js';
import renderSitePaletteHtml from '../site-palette.js';
import { escapeHtml } from '../../lib/format.js';
export default function renderStaticToolsAppHeadHtml({ app_en, app_zh, page, site } = {}) {
  const sharedChrome = ['calcflow', 'genplant', 'image-studio', 'pholo', 'spatial-soundfield', 'umh-display'].includes(page.tool_id);
  const chromeOnly = page.tool_id !== 'calcflow' && page.tool_id !== 'spatial-soundfield';
  const options = {
    chrome_only: chromeOnly,
    scheme: page.tool_id === 'umh-display' || page.tool_id === 'kannmu-world' ? 'dark' : chromeOnly ? 'normal' : undefined,
    shared_chrome: sharedChrome,
  };
  return `${renderToolShellAssetsHtml({page,site},options)}
${sharedChrome ? `${renderSiteChromeAssetsHtml({site})}${renderSitePaletteHtml({site})}` : ''}
<title>${escapeHtml(page.title)}</title>
<meta name="description" content="${escapeHtml(page.description)}">
<link rel="canonical" href="${new URL(page.url ?? '', site.url).href}">
<link rel="alternate" hreflang="en" href="${new URL(app_en ?? '', site.url).href}">
<link rel="alternate" hreflang="zh-CN" href="${new URL(app_zh ?? '', site.url).href}">
<link rel="alternate" hreflang="x-default" href="${new URL(app_en ?? '', site.url).href}">
${renderToolMachineHeadHtml({page,site})}
${renderAdsHtml({page,site})}
<link rel="stylesheet" href="/tools/shared/localized-app.css?v=${site.asset_versions?.localized_app_css ?? ''}">
`;
}