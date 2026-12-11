import renderAdsHtml from './ads.js';
import renderModuleFingerprintsHtml from './module-fingerprints.js';
import renderSeoHeadHtml from './seo-head.js';
import renderSiteChromeAssetsHtml from './site-chrome-assets.js';
import renderSiteIconsHtml from './site-icons.js';
import renderSiteLocaleHtml from './site-locale.js';
import renderSitePaletteHtml from './site-palette.js';
import renderSiteThemeHtml from './site-theme.js';
import renderSiteVerificationHtml from './site-verification.js';
export default function renderHeadHtml({ page, site } = {}) {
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
  if (page.catalog_directory) {
    const directoryModules = ['/js/catalog-directory.mjs', '/js/catalog-search.mjs', '/js/catalog-favorites.mjs'];
    const fingerprint = site.asset_versions?.catalog_directory_js ?? '';
    output += `${renderModuleFingerprintsHtml(
      {},
      {
        files: directoryModules,
        fingerprint,
      },
    )}
    ${directoryModules.map(file => `<link rel="modulepreload" href="${file}?v=${fingerprint}">`).join('\n    ')}
    `;
  }
  output += `
    <link rel="stylesheet" href="/css/site.css?v=${site.asset_versions?.site_css ?? ''}">
    ${page.catalog_directory ? `<link rel="stylesheet" href="/css/catalog-directory.css?v=${site.asset_versions?.catalog_directory_css ?? ''}">` : ''}
    ${page.extra_css ? `<link rel="stylesheet" href="${page.extra_css}${page.extra_css === '/css/about-page.css' ? `?v=${site.asset_versions.about_page_css}` : ''}">` : ''}
    <link rel="stylesheet" href="/css/readability.css?v=${site.asset_versions?.readability_css ?? ''}">
    ${renderSiteChromeAssetsHtml({
      site,
    })}
    ${renderSitePaletteHtml({
      site,
    })}

`;
  return output;
}
