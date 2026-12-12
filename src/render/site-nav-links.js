import stations from '../data/site/stations.json' with { type: 'json' };
import renderUiIconHtml from './ui-icon.js';

const destinations = [{ route: '', en: 'Home', zh: '首页', icon: 'house' }, ...stations];

export default function renderSiteNavLinksHtml({ document_lang, page, site } = {}, props = {}) {
  const zh = document_lang === 'zh-CN';
  const url = String(page.url ?? '').toLowerCase();
  const path = url.replace(/^\/zh\//, '/');
  const links = destinations.map(({ route, en, zh: cn, icon }) => {
    const section = route ? `/${route}/` : '/';
    const href = (zh ? '/zh' : '') + section;
    const label = zh ? cn : en;
    const inside = (['tools', 'games', 'gyms'].includes(route) && path.startsWith(section)) ||
      (route === 'archive' && (page.collection === 'posts' || page.layout === 'post' || page.original_post));
    const current = url === href ? 'page' : inside ? 'location' : null;
    const symbol = renderUiIconHtml({ site }, { name: icon, inline: !props.list });
    return `<a href="${href}" title="${label}"${current ? ` aria-current="${current}"` : ''}>${symbol}<span>${label}</span></a>`;
  });
  if (page.layout === 'standalone-game' && !url.endsWith('/guide/')) {
    const symbol = renderUiIconHtml({ site }, { name: 'book-open', inline: !props.list });
    links.push(`<a href="${page.url}guide/" title="${zh ? '游戏指南' : 'Game guide'}" data-site-game-guide>${symbol}<span>${zh ? '指南' : 'Guide'}</span></a>`);
  }
  return links.map(link => props.list ? `<li>${link}</li>` : link).join('');
}
