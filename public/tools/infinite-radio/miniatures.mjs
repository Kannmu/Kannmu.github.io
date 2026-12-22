// Seven small mechanisms in the home stations' 136 × 104 projection.
// The orange part of each drawing is driven by its own voice, not a metronome.
const drums = `
  <path class="station-foot" d="m15 80 74-20 33 15-70 20z"/>
  <path stroke="var(--side)" stroke-width="2.5" fill="none" d="M29 27v45L17 83m12-11 13 8m64-44v32l13 8m-13-8-10 13M44 55l-5 30m58-34 2 32"/>
  <path fill="var(--side)" d="M25 51h25v18q-12 8-25 0zM86 46h24v17q-13 9-24 0z"/>
  <g fill="var(--face)"><ellipse cx="37" cy="51" rx="13" ry="5"/><ellipse cx="98" cy="46" rx="13" ry="5"/></g>
  <path d="M42 34h22v18q-11 7-22 0zm27-1h22v17q-11 7-22 0z"/>
  <g fill="var(--light)"><ellipse cx="53" cy="34" rx="11" ry="4"/><ellipse cx="80" cy="33" rx="11" ry="4"/></g>
  <circle cx="72" cy="66" r="23"/><circle cx="65" cy="68" r="22" fill="var(--light)" stroke="var(--side)" stroke-width="2"/>
  <circle cx="65" cy="68" r="18"/><circle cx="73" cy="76" r="4" fill="var(--face)"/>
  <g class="ir-action"><ellipse cx="29" cy="27" rx="19" ry="5" transform="rotate(7 29 27)"/>
    <ellipse cx="106" cy="33" rx="16" ry="5" transform="rotate(-10 106 33)"/></g>
  <path stroke="var(--solid)" stroke-width="3" d="M29 22v5m77 1v5"/>`;

function bowed(bass) {
  const body = 'M0 34C-13 28-23 42-15 47Q-9 54-19 58C-27 79-11 85 0 84C17 85 27 72 19 58Q9 54 15 47C23 38 12 29 0 34Z';
  return `
    <ellipse class="station-foot" cx="72" cy="91" rx="25" ry="4"/>
    <g transform="translate(${bass ? '63 0' : '67 10'}) rotate(${bass ? -12 : 7} 0 90) scale(${bass ? '1.04 1.02' : '.95 .91'})">
      <path d="M-1 75h3v17h-3z"/><path d="${body}" transform="translate(5 -2)"/>
      <path fill="${bass ? 'var(--side)' : 'var(--face)'}" d="${body}"/>
      <path d="M-2 14h5l2 41h-9zm-3 55 5 13 5-13zM-7 12H7v3H-7zm1 6H7v3H-6z"/>
      <circle cx="0" cy="10" r="4.7"/>
      <path fill="none" stroke="var(--solid)" stroke-width="2.3" d="M-9 54q-4 0-3 6t-3 6m24-12q4 0 3 6t3 6"/>
      <path stroke="var(--light)" d="M0 18v52m2-48v47m-4-47v47"/>
      <path class="ir-action" d="M-7 61H7v4H-7z"/>
      ${bass ? '' : '<path fill="var(--solid)" d="m-36 56 74-6v3l-74 6zm59-6 10-1v6l-10 1z"/><path stroke="var(--light)" d="m-35 60 65-5"/>'}
    </g>`;
}

const guitar = `
  <ellipse class="station-foot" cx="58" cy="87" rx="30" ry="5"/>
  <g transform="rotate(33 67 52)">
    <path d="M67 42q-3 8-11 1c-12 1-10 12-9 15 3 9-13 8-10 24 4 18 42 17 45-1 3-15-12-15-10-25 3-9 1-12-5-14z"/>
    <path fill="var(--face)" d="M64 42q-4 10-12 3c-11 0-10 9-9 14 2 9-13 7-10 23 3 18 42 16 45-2 2-15-13-14-10-24 2-8 0-12-4-14z"/>
    <path d="M56 59 64 10l6 1-5 50zM50 72l15 2-1 6-15-2zM70 53q6 4 2 12l-7 2z"/>
    <path d="m63 13 1-13 10 1-2 14z"/><path stroke="var(--solid)" stroke-width="2" d="m61 4 15 2m-16 3 15 2"/>
    <path d="m55 61 11 2-1 5-11-2z" class="ir-action"/>
    <path stroke="var(--light)" stroke-width="1.3" d="M66 12 56 75m13-63-10 64m3-53 7 1m-8 6 7 1m-8 6 7 1m-8 6 7 1"/>
    <circle cx="69" cy="80" r="2"/><circle cx="65" cy="85" r="2"/>
  </g>`;

// Keyboard projected onto the front edge of the two cases.
const keys = `<path fill="var(--light)" d="M0 0h62v11H0z"/>
  <path d="${[1,2,4,5,6,8,9,11,12,13].map(i => `M${i*4.43-1.25} 0h2.5v6h-2.5z`).join('')}"/>
  <path class="ir-action" d="M27 1h3.8v10H27z"/>`;
const piano = `
  <path class="station-foot" d="m15 70 56-14 50 21-60 19z"/>
  <path d="M23 51h7l-2 27h-4zm33 5h7l-1 35h-5zm53-12h6l-1 33h-4z"/>
  <path fill="var(--side)" d="M16 43c9-10 28-10 40-5q10 3 20 1c10-3 15-2 22 2l20 12v8L55 77 16 54z"/>
  <path fill="var(--face)" d="M16 43q12-13 39-6c24 5 27-9 43 2l20 12-63 17z"/>
  <path stroke="var(--solid)" stroke-width="3" d="M88 46 95 26"/>
  <path d="M16 45Q14 24 36 22c18-1 21-15 40-10l35 11-56 44z"/>
  <path fill="var(--side)" d="M16 45Q14 24 36 22c18-1 21-15 40-10l35 11-3 2-33-10C58 10 54 25 36 25Q18 26 16 45z"/>
  <path d="m55 64 63-17v13L55 77z"/><g transform="matrix(.98,-.265,.46,.54,54,67)">${keys}</g>`;
const electric = `
  <path class="station-foot" d="m19 78 71-21 27 15-70 21z"/>
  <path stroke="var(--side)" stroke-width="4" d="M28 52 21 79m74-40 4 22M50 57l-4 33m61-47 7 29"/>
  <path d="m20 43 72-20 24 14v14L44 70 20 56z"/>
  <path fill="var(--side)" d="m20 43 24 13v14L20 56z"/>
  <path fill="var(--face)" d="m20 43 72-20 24 14-72 19z"/>
  <path stroke="var(--side)" stroke-width="2" d="m35 42 21-6m-18 8 21-6m13-6 18-5m-15 7 18-5"/>
  <g transform="matrix(1.05,-.28,.47,.54,44,58)">${keys}</g>
  <circle cx="38" cy="56" r="2.4" fill="var(--signal)"/>`;
const sax = `
  <ellipse class="station-foot" cx="74" cy="90" rx="31" ry="5"/>
  <path fill="none" stroke="var(--side)" stroke-width="5" d="M43 14q24-9 25 7l-1 10"/>
  <path d="m34 16 18-8 2 7-18 4z"/>
  <path fill="none" stroke="var(--side)" stroke-width="15" d="M68 28 54 69Q51 84 67 82q13-2 18-24"/>
  <path fill="none" stroke="var(--face)" stroke-width="8" d="M66 25 51 68q-4 21 17 16 11-4 15-26"/>
  <path d="M76 69q4-18-3-29l30 9q-10 5-13 22z" fill="var(--face)"/>
  <g transform="rotate(17 88 43)"><ellipse cx="88" cy="43" rx="19" ry="9" fill="var(--side)"/>
    <ellipse cx="88" cy="43" rx="16" ry="6"/><ellipse class="ir-action" cx="88" cy="45" rx="11" ry="4"/></g>
  <path stroke="var(--solid)" stroke-width="2" d="M60 26 44 69m18-35 8-1m-13 10 8 1M51 62l7-1"/>
  <g fill="var(--light)"><circle cx="61" cy="34" r="3"/><circle cx="58" cy="43" r="3"/><circle cx="53" cy="55" r="3.5"/><circle cx="50" cy="65" r="3.5"/></g>`;

export default [drums, bowed(true), guitar, piano, electric, bowed(false), sax];
