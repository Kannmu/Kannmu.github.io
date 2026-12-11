export default function renderLocaleControlAssetsHtml({ site } = {}) {
  return `<link rel="stylesheet" href="/css/locale-control.css?v=${site.asset_versions?.locale_control_css ?? ''}">
`;
}
