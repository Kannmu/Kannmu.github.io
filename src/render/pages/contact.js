import renderSiteContentContactMd from '../site-content/contact.js';
export default function renderPagesContactMd({ page, site } = {}) {
  return `
${renderSiteContentContactMd({
  page,
  site,
})}

[Research and publications](/about/) / [Privacy policy](/privacy/)
`;
}
