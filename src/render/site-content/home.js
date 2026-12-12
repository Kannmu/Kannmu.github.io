// The moving parts pivot in the same 136 × 104 coordinate space. Links work without JS.
const stations = [
  ['tools', 'Tools', '工具', `
    <path class="station-foot" d="m12 74 94-25 20 13-94 25z"/>
    <path fill="var(--side)" d="m12 67 94-25 18 11v6L30 84 12 73z"/>
    <path fill="var(--face)" d="m12 67 94-25 18 11-94 25z"/>
    <path d="m26 68 79-21 5 3-79 21z"/>
    <path stroke="var(--side)" stroke-width="2" d="m26 64 3 2m6-4 3 2m6-4 3 2m6-5 3 2m6-4 3 2m6-5 3 2m6-4 3 2m6-5 3 2m6-4 3 2"/>
    <g class="mechanism" fill="var(--signal)">
      <path d="m48 50 19-5 10 7v12l-19 5-10-7z"/>
      <path fill="#000" opacity=".2" d="m48 50 10 7v12l-10-7z"/>
      <path fill="white" opacity=".2" d="m48 50 19-5 10 7-19 5z"/>
      <path stroke="var(--light)" d="m58 48 10 7"/>
    </g>`],
  ['games', 'Games', '游戏', `
    <path class="station-foot" d="m30 73 57-15 24 16-57 15z"/>
    <path fill="var(--side)" d="m28 63 58-15 22 14v10L50 87 28 73z"/>
    <path fill="var(--face)" d="m28 63 58-15 22 14-58 15z"/>
    <ellipse cx="60" cy="62" rx="12" ry="5.5" fill="var(--side)"/>
    <ellipse cx="60" cy="62" rx="8" ry="3.5"/>
    <g class="mechanism">
      <path d="M60 62 55 32" stroke="var(--solid)" stroke-width="6"/>
      <circle cx="55" cy="31" r="14"/><path d="M46 27q2-5 8-5" stroke="var(--face)" stroke-width="2" fill="none"/>
    </g>
    <ellipse cx="88" cy="61" rx="6.5" ry="3.5" fill="var(--side)"/>
    <ellipse cx="88" cy="59" rx="6" ry="3.5" fill="var(--signal)"/>`],
  ['gyms', 'Gyms', '训练场', `
    <path class="station-foot" d="m20 85 81-22 17 10-81 22z"/>
    <g class="mechanism"><g transform="rotate(-15 68 55)">
      <rect x="33" y="50" width="70" height="10" rx="3" fill="var(--side)"/>
      <path stroke="var(--face)" stroke-width="3" d="M34 52h65"/>
      <path stroke="var(--signal)" stroke-width="3" d="M46 50v10m44-10v10"/>
      <rect x="29" y="32" width="13" height="46" rx="5"/><rect x="94" y="32" width="13" height="46" rx="5"/>
      <g fill="var(--side)"><rect x="19" y="39" width="10" height="32" rx="4"/><rect x="107" y="39" width="10" height="32" rx="4"/></g>
    </g></g>`],
  ['archive', 'Articles', '文章', `
    <path class="station-foot" d="m16 65 77-29 33 16-27 27-59 8z"/>
    <path d="m15 62 32-21q12-3 20 1 10-11 24-11l29 1-21 39q-19-2-32 10-14-8-32-5z" fill="var(--side)"/>
    <path d="m15 58 32-21q12-3 20 1l1 39q-14-8-32-5z" fill="var(--face)"/>
    <path d="M67 38q10-11 24-11l29 1-21 39q-19-2-31 10z" fill="var(--light)"/>
    <path fill="var(--signal)" d="m84 60 6-1-5 17-3-2-4 3z"/>
    <g class="mechanism">
      <path fill="var(--light)" d="M67 38q10-11 24-11l29 1-21 39q-19-2-31 10z"/>
      <path d="m78 44 24-6m-25 14 21-5m-22 13 13-4" stroke="var(--side)" stroke-width="2"/>
    </g>`],
  ['portfolio', 'Photography', '摄影', `
    <path class="station-foot" d="m27 80 62-16 30 17-64 15z"/>
    <path fill="var(--side)" d="m26 40 61-15 20 12v41L47 92 26 80z"/>
    <path fill="var(--face)" d="m26 40 61-15 20 12-61 15z"/>
    <path d="m46 52 61-15v40L46 92z"/>
    <path fill="var(--side)" d="m49 34 4-8 21-5 10 7-3 7-21 5z"/>
    <ellipse cx="92" cy="33" rx="5" ry="2.5" fill="var(--signal)"/>
    <ellipse cx="74" cy="64" rx="17" ry="19" fill="var(--side)" transform="rotate(18 74 64)"/>
    <g class="mechanism">
      <ellipse cx="78" cy="66" rx="15" ry="18" fill="var(--face)" transform="rotate(18 78 66)"/>
      <ellipse cx="79" cy="66" rx="13" ry="16" transform="rotate(18 79 66)"/>
      <ellipse cx="80" cy="66" rx="6" ry="8" fill="var(--side)"/><circle cx="83" cy="62" r="2.5" fill="var(--light)"/>
    </g>`],
  ['about', 'About', '关于', `
    <path class="station-foot" d="m28 83 69-15 18 9-69 15z"/>
    <g class="mechanism">
      <path fill="var(--side)" d="m30 78 6-50 63-13 5 4-6 51-63 14z"/>
      <path fill="var(--face)" d="m35 83 6-51 63-13-6 51z"/>
      <g transform="matrix(1,-.21,-.11,1,45,35)">
        <circle cx="14" cy="12" r="7"/><path d="M2 33q1-15 12-15t12 15zM32 11h16v3H32zm0 9h12v3H32z"/>
        <rect fill="var(--signal)" x="32" y="29" width="6" height="3"/>
      </g>
    </g>`],
];

export default function home({page}) {
  const zh = page.lang === 'zh-CN';
  return `<div class="workbench" role="navigation" aria-label="${zh ? '探索' : 'Explore'}">
    <div class="stations">
      <h1 class="signature"><span class="sr-only">${zh ? '涵无' : 'Kannmu'}</span>
        <svg viewBox="0 0 111 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.7">
          <path d="M2 1v22M17 2 3 15m5-5 10 12M33 7v16m0-8a6 6.5 0 1 1 0-.1M39 7v16m0-9a5.5 5.5 0 0 1 11 0v9M56 7v16m0-9a5.5 5.5 0 0 1 11 0v9M73 7v16m0-9a5 5.5 0 0 1 10 0v9m0-9a5 5.5 0 0 1 10 0v9m6-16v9a5 5.5 0 0 0 10 0V7m0 9v7"/>
        </svg>
      </h1>
      ${stations.map(([route, en, cn, drawing]) => `<a class="station" data-station="${route}" href="${zh ? '/zh' : ''}/${route}/">
        <svg viewBox="0 0 136 104" aria-hidden="true" focusable="false">${drawing}</svg>
        <span>${zh ? cn : en}</span>
      </a>`).join('\n')}
    </div>
  </div>`;
}
