import renderLocaleSwitchHtml from './locale-switch.js';
import renderSiteNavLinksHtml from './site-nav-links.js';
import renderSiteNavRuntimeJs from './site-nav-runtime.js';
import renderThemeToggleHtml from './theme-toggle.js';
import renderUiIconHtml from './ui-icon.js';
export default function renderSiteNavHtml({ document_lang, page, site } = {}) {
  return `<header class="site-header" id="siteHeader">
  <div class="site-header__inner">
    <a class="brand" href="${document_lang === 'zh-CN' ? `/zh/` : `/`}">
      <span class="brand__mark" aria-hidden="true">K</span>
      <span class="brand__name">${document_lang === 'zh-CN' ? `涵无` : `Kannmu`}</span>
    </a>

    <button class="tool-btn nav-burger" id="navBurger" type="button" hidden
      aria-label="${document_lang === 'zh-CN' ? `导航菜单` : `Navigation menu`}" title="${document_lang === 'zh-CN' ? `导航菜单` : `Navigation menu`}" aria-expanded="false" aria-controls="siteNav">
      ${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'menu',
        },
      )}
      ${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'x',
        },
      )}
    </button>

    <nav class="site-nav" id="siteNav" aria-label="${document_lang === 'zh-CN' ? `主导航` : `Primary navigation`}">
      ${renderSiteNavLinksHtml({
        document_lang,
        page,
        site,
      })}
    </nav>

    <div class="site-tools">
      ${renderThemeToggleHtml(
        {},
        {
          lang: document_lang,
          class: 'tool-btn',
        },
      )}

      ${renderLocaleSwitchHtml({
        page,
        site,
      })}

      <button class="tool-btn" id="searchOpen" type="button" hidden aria-label="${document_lang === 'zh-CN' ? `站内搜索` : `Search site`}" title="${document_lang === 'zh-CN' ? `站内搜索` : `Search site`}" aria-haspopup="dialog" aria-controls="searchPage">
        ${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'search',
          },
        )}
      </button>

    </div>
  </div>
</header>
<script data-cfasync="false">${renderSiteNavRuntimeJs({})}</script>

${!(page.layout === 'post') ? `<div class="read-progress" id="readProgress" aria-hidden="true"></div>` : ''}
`;
}
