import { readFileSync } from 'node:fs';
const portrait = readFileSync('public/js/kuro/poster.webp').toString('base64');
function offlineIconHtml(name) {
  const paths = {
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
    notes: '<path d="M6 2h9l4 4v15H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM14 2v5h5M8 12h7M8 16h7"/>',
  };
  return `<svg width="1" height="1" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" style="flex:none;vertical-align:-.15em">${paths[name]}</svg>\n`;
}
export default function renderSiteContentOfflineHtml({ page, site } = {}) {
  let offline_prefix, offline_zh;
  offline_zh = false;
  offline_prefix = '';
  if (page.lang === 'zh-CN') {
    offline_zh = true;
    offline_prefix = '/zh';
  }
  return `<!doctype html>
<html lang="${page.lang ?? ''}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <meta name="color-scheme" content="light dark">
  <title>${offline_zh ? `网络已断开 | 涵无的博客` : `Offline | Kannmu Blog`}</title>
  <link rel="alternate" hreflang="en" href="${new URL('/offline.html', site.url).href}">
  <link rel="alternate" hreflang="zh-CN" href="${new URL('/zh/offline.html', site.url).href}">
  <style>
    body { margin: 0; color: CanvasText; background: Canvas; font: 1.125rem/1.6 system-ui, sans-serif; }
    main { max-width: 32rem; margin: 12vh auto; padding: 1.5rem; }
    main > img { display:block; mask-image:linear-gradient(black 70%,transparent); }
    h1 { margin: 0 0 1rem; font-size: 2rem; line-height: 1.2; }
    nav { display: flex; gap: .5rem 1.5rem; flex-wrap: wrap; }
    a { display: inline-flex; gap: .4em; align-items: center; min-height: 44px; color: LinkText; text-underline-offset: .2em; }
  </style>
</head>
<body>
  <main>
    <img width="168" height="168" alt="Kuro" src="data:image/webp;base64,${portrait}">
    <h1>${offline_zh ? `网络已断开` : `You’re offline`}</h1>
    <p>${offline_zh ? `试试打开最近访问的页面，或联网后刷新。` : `Try a recently visited page, or reload when you reconnect.`}</p>
    <nav aria-label="${offline_zh ? `继续浏览` : `Keep browsing`}">
      <a href="${String(offline_prefix ?? '') + '/'}">${offlineIconHtml('home')} ${offline_zh ? `首页` : `Home`}</a>
      <a href="${String(offline_prefix ?? '') + '/archive/'}">${offlineIconHtml('notes')} ${offline_zh ? `文章归档` : `Archive`}</a>
      ${offline_zh ? `<a lang="en" hreflang="en" href="/offline.html">English</a>` : `<a lang="zh-CN" hreflang="zh-CN" href="/zh/offline.html">简体中文</a>`}
    </nav>
  </main>
</body>
</html>
`;
}
