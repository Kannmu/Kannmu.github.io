// Each station is a native link. The drawing carries no interaction or text semantics.
const stations = [
  ['tools', 'Tools', '工具', `<path fill="var(--side)" d="m14 66 94-24 15 10-94 25-15-6z"/><path fill="var(--face)" d="m14 65 94-25 15 10-94 25z"/><path fill="var(--ink)" d="m25 65 81-21 4 3-81 21z"/><path fill="var(--signal)" d="m57 46 21-6 10 7-21 6z"/><path fill="#ae5030" d="m57 46 10 7v12l-10-6z"/><path fill="#cd714d" d="m67 53 21-6v12l-21 6z"/>`],
  ['games', 'Games', '游戏', `<path fill="var(--side)" d="m32 65 54-14 20 13v8L52 86 32 73z"/><path fill="var(--face)" d="m32 64 54-14 20 14-54 14z"/><ellipse cx="63" cy="62" rx="11" ry="5" fill="var(--side)"/><path d="m63 62-5-27" stroke="var(--ink)" stroke-width="6"/><circle cx="57" cy="33" r="13" fill="var(--ink)"/><ellipse cx="90" cy="61" rx="6" ry="3.5" fill="var(--side)"/>`],
  ['gyms', 'Gyms', '训练场', `<g transform="rotate(-15 70 55)"><rect x="34" y="49" width="69" height="10" rx="4" fill="var(--side)"/><g fill="var(--ink)"><rect x="29" y="34" width="12" height="42" rx="5"/><rect x="91" y="34" width="12" height="42" rx="5"/></g><g fill="var(--side)"><rect x="20" y="40" width="10" height="30" rx="4"/><rect x="102" y="40" width="10" height="30" rx="4"/></g></g>`],
  ['archive', 'Articles', '文章', `<path d="m15 62 32-21q12-3 20 1 10-11 24-11l29 1-21 39q-19-2-32 10-14-8-32-5z" fill="var(--side)"/><path d="m15 58 32-21q12-3 20 1l1 39q-14-8-32-5z" fill="var(--face)"/><path d="M67 38q10-11 24-11l29 1-21 39q-19-2-31 10z" fill="var(--light)"/><path d="m78 45 21-6m-21 14 18-5" stroke="var(--side)" stroke-width="2"/>`],
  ['portfolio', 'Photography', '摄影', `<path fill="var(--side)" d="m26 40 61-15 20 12v41L47 92 26 80z"/><path fill="var(--face)" d="m26 40 61-15 20 12-61 15z"/><path fill="var(--ink)" d="m46 52 61-15v40L46 92z"/><path fill="var(--side)" d="m49 34 4-8 21-5 10 7-3 7-21 5z"/><ellipse cx="75" cy="63" rx="17" ry="19" fill="var(--side)" transform="rotate(18 75 63)"/><ellipse cx="79" cy="65" rx="13" ry="16" fill="var(--ink)" transform="rotate(18 79 65)"/><ellipse cx="81" cy="62" rx="5" ry="7" fill="var(--side)"/>`],
  ['about', 'About', '关于', `<path fill="var(--side)" d="m30 78 6-50 63-13 5 4-6 51-63 14z"/><path fill="var(--face)" d="m35 83 6-51 63-13-6 51z"/><g transform="matrix(1,-.21,-.11,1,45,35)" fill="var(--ink)"><circle cx="14" cy="12" r="7"/><path d="M2 33q1-15 12-15t12 15z"/><path d="M32 11h16v3H32zm0 9h12v3H32z"/></g>`],
];

export default function home({page}) {
  const zh = page.lang === 'zh-CN';
  return `<h1 class="sr-only">${zh ? '涵无' : 'Kannmu'}</h1>
    <nav class="workbench" aria-label="${zh ? '探索' : 'Explore'}"><div class="stations">${stations.map(([route, en, cn, drawing]) => `
      <a class="station" href="${zh ? '/zh' : ''}/${route}/">
        <svg viewBox="0 0 136 104" aria-hidden="true" focusable="false"><path class="station-foot" d="m10 81 87-22 29 18-86 23z"/><g class="station-object">${drawing}</g></svg>
        <span>${zh ? cn : en}</span>
      </a>`).join('')}</div></nav>`;
}
