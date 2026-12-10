import renderSiteContentIconHtml from './icon.js';
export default function renderSiteContentNotFoundHtml({ page } = {}) {
  let error_prefix, error_zh;
  error_prefix = '';
  error_zh = false;
  if (page.lang === 'zh-CN') {
    error_prefix = '/zh';
    error_zh = true;
  }
  return `<section class="rd-err" aria-labelledby="rd-err-title">
  <div class="rd-err__inner">
    <div class="sp-numeral rd-err__num" aria-hidden="true"><span class="sp-ghost">404</span></div>
    <h1 class="rd-err__title" id="rd-err-title">${error_zh ? `页面不存在` : `Page not found`}</h1>
    <p class="rd-err__desc">${error_zh ? `链接可能已更改，或地址有误。` : `The link may have changed, or the address may have a typo.`}</p>
    <div class="rd-err__acts">
      <a class="sp-btn sp-btn--solid" href="${String(error_prefix ?? '') + '/'}">
        <span>${renderSiteContentIconHtml(
          {},
          {
            name: 'home',
          },
        )} ${error_zh ? `返回首页` : `Home`}</span>
      </a>
      <a class="sp-btn" href="${String(error_prefix ?? '') + '/archive/'}">
        <span>${renderSiteContentIconHtml(
          {},
          {
            name: 'notes',
          },
        )} ${error_zh ? `全部文章` : `All posts`}</span>
      </a>
      <a class="sp-btn" href="${String(error_prefix ?? '') + '/tools/'}">
        <span>${renderSiteContentIconHtml(
          {},
          {
            name: 'tools',
          },
        )} ${error_zh ? `在线工具` : `Tools`}</span>
      </a>
      <a class="sp-btn" href="${String(error_prefix ?? '') + '/about/'}">
        <span>${renderSiteContentIconHtml(
          {},
          {
            name: 'person',
          },
        )} ${error_zh ? `关于我` : `About`}</span>
      </a>
    </div>
  </div>
</section>
`;
}
