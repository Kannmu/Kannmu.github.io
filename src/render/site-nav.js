import renderPageJumpsHtml from './page-jumps.js';
import renderLocaleSwitchHtml from './locale-switch.js';
import renderSiteNavLinksHtml from './site-nav-links.js';
import { inlineScript } from '../lib/inline-script.js';
import runtime from '../lib/site-nav-runtime.js?raw';
import renderThemeToggleHtml, { controlsRuntime } from './theme-toggle.js';
import renderUiIconHtml from './ui-icon.js';

const navigation = inlineScript(runtime);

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
          name: 'menu', inline: true,
        },
      )}
      ${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'x', inline: true,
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

    ${page.page_jumps ? renderPageJumpsHtml({ document_lang }) : ''}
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
      }, { inline: true })}

      <button class="tool-btn" id="searchOpen" aria-keyshortcuts="Control+K Meta+K" type="button" hidden aria-label="${document_lang === 'zh-CN' ? `站内搜索` : `Search site`}" title="${document_lang === 'zh-CN' ? `站内搜索 (Ctrl/⌘ K)` : `Search site (Ctrl/⌘ K)`}" aria-haspopup="dialog" aria-controls="searchPage">
        ${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'search', inline: true,
          },
        )}
      </button>

    </div>
  </div>
</header>
${controlsRuntime}
${navigation}

${!(page.layout === 'post') ? `<div class="read-progress" id="readProgress" aria-hidden="true"></div>` : ''}
`;
}
