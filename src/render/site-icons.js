export default function renderSiteIconsHtml(_context, { appleTouchIcon = true } = {}) {
  return `<link rel="icon" href="/favicon.ico" type="image/x-icon" sizes="16x16">
${appleTouchIcon ? '<link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180">\n' : ''}
`;
}
