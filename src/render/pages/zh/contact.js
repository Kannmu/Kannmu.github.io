import renderSiteContentContactMd from '../../site-content/contact.js';
export default function renderPagesZhContactMd({ page, site } = {}) {
  return `
${renderSiteContentContactMd({
  page,
  site,
})}

[研究与论文](/zh/about/) / [隐私政策](/zh/privacy/)
`;
}
