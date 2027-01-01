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
    <button type="button" class="sp-btn" data-kuro-404>
      <span><img src="/js/kuro/poster.webp" width="48" height="48" alt="Kuro"> ${error_zh ? '这里什么都没有。' : 'There’s nothing here.'} ▷</span>
    </button>
    <script data-cfasync="false" type="module">
      const button=document.querySelector('[data-kuro-404]');
      button.onclick=async()=>{
        try {const {getDock}=await import('/js/kuro/dock.mjs');getDock().speak(button.textContent.replace('▷','').trim());}
        catch {button.disabled=true;}
      };
    </script>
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
    </div>
  </div>
</section>
`;
}
