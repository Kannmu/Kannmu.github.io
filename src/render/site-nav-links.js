import renderUiIconHtml from './ui-icon.js';
import { entriesOf, sizeOf, sliceFrom } from '../lib/format.js';
export default function renderSiteNavLinksHtml({ document_lang, page, site } = {}, props = {}) {
  let chrome_url,
    current,
    href,
    href_folded,
    nav_en,
    nav_icon,
    nav_icons,
    nav_locale_prefix,
    nav_page_url,
    nav_routes,
    nav_section,
    nav_section_url,
    nav_zh;
  let output = '';
  chrome_url = '';
  if (document_lang === 'zh-CN') {
    chrome_url = '/zh';
  }
  nav_routes = '/,/about/,/archive/,/tools/,/games/,/gyms/,/portfolio/'.split(',').filter(Boolean);
  nav_en = 'Home,About,Articles,Tools,Games,Gyms,Photography'.split(',').filter(Boolean);
  nav_zh = '首页,关于,文章,工具,游戏,训练场,摄影'.split(',').filter(Boolean);
  nav_icons = 'house,user,book-open,layout-grid,gamepad-2,compass,images'.split(',').filter(Boolean);
  nav_page_url = String(page.url ?? '').toLowerCase();
  nav_section_url = nav_page_url;
  nav_locale_prefix = sliceFrom(nav_page_url, 0, 4);
  if (nav_locale_prefix === '/zh/') {
    nav_section_url = String(nav_page_url ?? '').replace('/zh', '');
  }
  const items1 = entriesOf(nav_routes);
  for (const [index1, item] of items1.entries()) {
    const loop1 = {
      index0: index1,
      index: index1 + 1,
      first: index1 === 0,
      last: index1 === items1.length - 1,
    };
    href = String(chrome_url ?? '') + String(item ?? '');
    href_folded = String(href ?? '').toLowerCase();
    nav_icon = nav_icons?.[loop1?.index0];
    nav_section = sliceFrom(nav_section_url, 0, sizeOf(item));
    current = null;
    if (nav_page_url === href_folded) {
      current = 'page';
    } else if (item === '/tools/' || item === '/games/' || item === '/gyms/') {
      if (nav_section === item) {
        current = 'location';
      }
    } else if (item === '/archive/') {
      if (page.collection === 'posts' || page.layout === 'post' || page.original_post) {
        current = 'location';
      }
    }
    output += `${props.list ? `<li>` : ''}<a href="${href ?? ''}" title="${chrome_url ? nav_zh[index1] : nav_en[index1]}"${current ? ` aria-current="${current ?? ''}"` : ''}>${renderUiIconHtml(
      {
        site,
      },
      {
        name: nav_icon,
        inline: !props.list,
      },
    )}<span>${chrome_url === '/zh' ? `${nav_zh?.[loop1?.index0] ?? ''}` : `${nav_en?.[loop1?.index0] ?? ''}`}</span></a>${props.list ? `</li>` : ''}`;
  }
  if (page.layout === 'standalone-game' && !nav_page_url.endsWith('/guide/')) {
    const guide = String(page.url ?? '') + 'guide/';
    output += `${props.list ? '<li>' : ''}<a href="${guide}" title="${chrome_url ? '游戏指南' : 'Game guide'}" data-site-game-guide>${renderUiIconHtml({site},{name:'book-open',inline:!props.list})}<span>${chrome_url ? '指南' : 'Guide'}</span></a>${props.list ? '</li>' : ''}`;
  }
  return output;
}
