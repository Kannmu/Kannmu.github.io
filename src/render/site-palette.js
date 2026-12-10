export default function renderSitePaletteHtml({ site } = {}) {
  return `<link rel="stylesheet" href="/css/site-palette.css?v=${site.asset_versions?.site_palette ?? ''}">
`;
}
