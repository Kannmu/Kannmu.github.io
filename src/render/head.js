import renderAdsHtml from './ads.js';
import renderModuleFingerprintsHtml from './module-fingerprints.js';
import renderPageJumpStylesHtml from './page-jump-styles.js';
import renderSeoHeadHtml from './seo-head.js';
import renderSiteChromeAssetsHtml from './site-chrome-assets.js';
import renderSiteIconsHtml from './site-icons.js';
import renderSiteLocaleHtml from './site-locale.js';
import renderSitePaletteHtml from './site-palette.js';
import renderSiteThemeHtml from './site-theme.js';
import renderSiteVerificationHtml from './site-verification.js';
export default function renderHeadHtml({ page, site } = {}) {
  let directory_modules;
  let output = '';
  output += `
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    ${renderSiteThemeHtml({})}
    ${renderSiteVerificationHtml({})}
    ${renderSeoHeadHtml({
      page,
      site,
    })}
    ${renderAdsHtml({
      page,
      site,
    })}
    ${
      page.translation_key
        ? `${renderSiteLocaleHtml(
            {
              page,
              site,
            },
            {
              early: true,
            },
          )}`
        : ''
    }
    <link rel="manifest" href="/pwa/manifest.json">
    ${renderSiteIconsHtml({})}
    `;
  if (page.tool_directory) {
    directory_modules =
      '/tools/shared/directory.js,/tools/shared/directory-search.mjs,/tools/shared/directory-favorites.mjs'
        .split(',')
        .filter(Boolean);
    output += `${renderModuleFingerprintsHtml(
      {},
      {
        files: directory_modules,
        fingerprint: site.asset_versions?.tool_directory_js,
      },
    )}
    `;
  }
  output += `
    <link rel="stylesheet" href="/css/site.css?v=${site.asset_versions?.site_css ?? ''}">
    ${page.tool_directory ? `<link rel="stylesheet" href="/tools/shared/directory.css?v=${site.asset_versions?.tool_directory_css ?? ''}">` : ''}
    ${page.extra_css ? `<link rel="stylesheet" href="${page.extra_css ?? ''}">` : ''}
    <link rel="stylesheet" href="/css/readability.css?v=${site.asset_versions?.readability_css ?? ''}">
    ${renderSiteChromeAssetsHtml({
      site,
    })}
    ${page.page_jumps ? `${renderPageJumpStylesHtml({})}` : ''}
    ${renderSitePaletteHtml({
      site,
    })}

`;
  return output;
}
