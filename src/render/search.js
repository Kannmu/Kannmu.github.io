import runtime from '../lib/site-search-runtime.js?raw';
import renderDialogCloseHtml from './dialog-close.js';
export default function renderSearchHtml({ document_lang, site } = {}) {
  let search_close_label;
  let output = '';
  output += `<dialog class="site-dialog search-page" id="searchPage" closedby="any" aria-labelledby="search-label" data-index="/search.json"
  data-search-module="/js/site-search.js?v=${site.asset_versions.site_search_js}"
  data-json-module="/js/fetch-json.mjs?v=${site.asset_versions?.fetch_json_js ?? ''}">`;
  search_close_label = '';
  search_close_label += `${document_lang === 'zh-CN' ? `关闭搜索` : `Close search`}`;
  output += `${renderDialogCloseHtml(
    {
      site,
    },
    {
      label: search_close_label,
      id: 'searchClose',
    },
  )}
  <div class="search-main">
    <search>
      <form>
        <label id="search-label" for="search-input">${document_lang === 'zh-CN' ? `站内搜索` : `Search site`}</label>
        <input type="search" id="search-input" name="q" autofocus autocomplete="off" maxlength="120" placeholder="${document_lang === 'zh-CN' ? `搜索文章、工具或数据集，支持拼音` : `Find articles, tools, or datasets`}">
      </form>
      <small>${document_lang === 'zh-CN' ? `⌘ / Ctrl K 打开或关闭 · ↑ ↓ 选择 · 回车执行` : `⌘ / Ctrl K toggle · ↑ ↓ select · Enter run`}</small>
    </search>
    <p id="search-status" role="status" aria-atomic="true"></p>
    <button class="btn" type="button" data-search-retry hidden>${document_lang === 'zh-CN' ? `重试` : `Retry`}</button>
    <ul id="search-results" class="mini-post-list" role="list"></ul>
    <a class="link-arrow" data-search-archive href="${document_lang === 'zh-CN' ? `/zh/archive/` : `/archive/`}">${document_lang === 'zh-CN' ? `浏览文章归档` : `Browse article archive`}</a>
  </div>
</dialog>
<script data-cfasync="false">${runtime}</script>
`;
  return output;
}
