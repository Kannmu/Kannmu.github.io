import renderAdsHtml from './ads.js';
import renderSeoHeadHtml from './seo-head.js';
import renderSiteChromeAssetsHtml from './site-chrome-assets.js';
import renderSiteIconsHtml from './site-icons.js';
import renderSiteLocaleHtml from './site-locale.js';
import renderSitePaletteHtml from './site-palette.js';
import renderSiteThemeHtml from './site-theme.js';
import renderSiteVerificationHtml from './site-verification.js';
import renderUiIconHtml from './ui-icon.js';
import { escapeHtml, fallback } from '../lib/format.js';
export default function renderSpaceHeadHtml({ page, site } = {}) {
  // Constrain wide article content even before the shared typography sheet arrives.
  const prose = ['post', 'page', 'portfolio', 'keynote'].includes(page.layout);
  let space_section;
  let output = '';
  output += `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${renderSiteThemeHtml({})}
<meta name="theme-color" content="#F2F1EB" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#131714" media="(prefers-color-scheme: dark)">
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
<script>
  document.addEventListener('DOMContentLoaded', function () {
    var floor = Number(new URLSearchParams(location.search).get('sp'));
    if (!Number.isInteger(floor) || floor < 1 || location.hash) return;
    var sections = document.querySelectorAll('main [data-sp-station]');
    var section = sections[Math.min(floor, sections.length) - 1];
    if (section) section.scrollIntoView();
  });
</script>
<link rel="manifest" href="/pwa/manifest.json">
${renderSiteIconsHtml({})}`;
  space_section = fallback(fallback(page['sp-page'], page.sp_page), page.layout);
  output += `${
    space_section === 'portfolio' && (site.photography_media_origin ?? []).includes('https://')
      ? `
<link rel="preconnect" href="${escapeHtml(site.photography_media_origin)}">
`
      : ''
  }
<link rel="stylesheet" href="/assets/space/css/space.css?v=${site.asset_versions?.space_css ?? ''}">
${
  space_section === 'portfolio' || space_section === 'error'
    ? `
<link rel="stylesheet" href="/assets/space/css/pages.css?v=${site.asset_versions?.space_pages_css ?? ''}">
`
    : ''
}
${
  space_section === 'portfolio'
    ? `
<link rel="stylesheet" href="/assets/space/css/portfolio-viewer.css?v=${site.asset_versions?.portfolio_viewer_css ?? ''}">
`
    : ''
}
${
  prose
    ? `
<style id="reading-fit">
.rd-prose{min-inline-size:0;overflow-wrap:break-word}
.rd-prose :where(pre,.rd-tablewrap,div.highlighter-rouge>div.highlight,.katex-display){overflow-x:auto}
.rd-prose :where(img,iframe,video){max-inline-size:100%}
.rd-prose :where(img,video){height:auto}
</style>
<link rel="stylesheet" href="/assets/space/css/prose.css?v=${site.asset_versions?.prose_css ?? ''}">
`
    : ''
}
${page.extra_css ? `<link rel="stylesheet" href="${page.extra_css ?? ''}">` : ''}
<link rel="stylesheet" href="/css/reading.css?v=${site.asset_versions?.reading_css ?? ''}">
<link rel="stylesheet" href="/css/readability.css?v=${site.asset_versions?.readability_css ?? ''}">
${renderSiteChromeAssetsHtml({
  site,
})}
${renderSitePaletteHtml({
  site,
})}
${
  page.layout === 'post' || page.layout === 'page'
    ? `
  ${
    page.layout === 'post'
      ? `${
          !page['no-catalog']
            ? `
  <link rel="stylesheet" href="/assets/space/css/post-contents.css?v=${site.asset_versions?.post_contents_css ?? ''}">
  `
            : ''
        }`
      : ''
  }
  <template id="rd-heading-icon">${renderUiIconHtml(
    {
      site,
    },
    {
      name: 'link',
    },
  )}</template>
  <script data-cfasync="false" defer src="/js/article-reader.js?v=${site.asset_versions?.article_reader_js ?? ''}"></script>
`
    : ''
}
`;
  return output;
}
