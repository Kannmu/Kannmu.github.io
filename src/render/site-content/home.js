import stationArt from '../station-art.js';
import stations from '../../data/site/stations.json' with { type: 'json' };

export default function home({page}) {
  const zh = page.lang === 'zh-CN';
  return `<div class="workbench station-art" role="navigation" aria-label="${zh ? '探索' : 'Explore'}">
    <div class="stations">
      <h1 class="signature"><span class="sr-only">${zh ? '涵无' : 'Kannmu'}</span>
        <svg viewBox="0 0 111 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.7">
          <path d="M2 1v22M17 2 3 15m5-5 10 12M33 7v16m0-8a6 6.5 0 1 1 0-.1M39 7v16m0-9a5.5 5.5 0 0 1 11 0v9M56 7v16m0-9a5.5 5.5 0 0 1 11 0v9M73 7v16m0-9a5 5.5 0 0 1 10 0v9m0-9a5 5.5 0 0 1 10 0v9m6-16v9a5 5.5 0 0 0 10 0V7m0 9v7"/>
        </svg>
        <button type="button" data-kuro-intro="home" aria-label="${zh?'听 Kuro 介绍网站':'Hear Kuro introduce the site'}"><span><img width="48" height="48" alt="" src="/js/kuro/poster.webp"></span></button>
      </h1>
      ${stations.map(({ route, en, zh: cn }) => `<a class="station" data-station="${route}" href="${zh ? '/zh' : ''}/${route}/">
        ${stationArt(route)}
        <span>${zh ? cn : en}</span>
      </a>`).join('\n')}
    </div>
  </div><script type="module" data-cfasync="false" src="/js/kuro/intro.mjs"></script>`;
}
