export default function renderToolGuideAssetsHtml({} = {}, props = {}) {
  return `<link rel="stylesheet" href="/tools/shared/tool-guide.css">
${props.editorial ? `<link rel="stylesheet" href="/tools/shared/editorial.css">` : ''}
`;
}
