import { functional } from './catalog-art/functional.mjs';
import { c, r } from './catalog-art/svg.mjs';

// Small instruments for the four subjects in profile.yml, on the catalog plate.
export const researchArt = {
  haptics: functional['phased-array'],
  gaze: `<ellipse class="station-foot" cx="80" cy="80" rx="44" ry="6"/>
    <path fill="var(--side)" d="M17 48Q80-25 143 48v5Q80 119 17 53z"/>
    <path fill="var(--light)" d="M17 48Q80-25 143 48Q80 111 17 48"/>
    <g class="exhibit-lift">
      <circle fill="#454841" cx="80" cy="44" r="27"/>
      <circle fill="#1e201e" stroke="var(--signal)" stroke-width="3" cx="80" cy="44" r="18"/>
      <g fill="var(--light)">${c(70,33,6) + c(86,50,2)}</g>
    </g>
    <path stroke="var(--signal)" stroke-width="2" fill="none" d="M16 30V17h13m102 0h13v13M16 64v13h13m102 0h13V64"/>`,
  bci: `<path class="station-foot" d="m22 60 68-22 49 24-69 25z"/>
    <path fill="var(--side)" d="M22 52 91 30l46 21v7L68 82 22 59z"/>
    <path fill="#43483f" d="m22 52 69-23 46 22-69 24z"/>
    <g transform="matrix(1 -.34 .8 .38 23 52)">
      <path stroke="var(--face)" stroke-width="3" d="M5 16h58M5 29h58M5 42h58M21 4v48M33 4v48M45 4v48"/>
      <g fill="var(--light)">${[16,29,42].map(y => c(6,y,3) + c(62,y,3)).join('')}</g>
    </g>
    <g class="exhibit-lift">
      <path fill="var(--side)" d="m48 44 37-14 26 11v9L74 63 48 51z"/>
      <path fill="var(--light)" d="m48 44 36-14 27 11-37 14z"/>
      <path stroke="var(--signal)" stroke-width="3.25" fill="none" stroke-linejoin="round" d="M38 31h23l6-14 10 25 9-33 8 22h25"/>
    </g>`,
  method: `<path class="station-foot" d="m27 77 31-24 81 7-31 27z"/>
    <path fill="var(--face)" d="m25 26 20-14h90l-20 15z"/>
    <path fill="var(--side)" d="M115 26l20-14v46l-20 18z"/>
    <g fill="#b5b0a3">${r(25,25,90,51,4)}</g><g fill="#363c35">${r(30,30,60,41,3)}</g>
    <path stroke="#70786c" stroke-width=".75" d="M45 30v41m15-41v41m15-41v41M30 40h60M30 50h60M30 60h60"/>
    <g stroke="#f19c65" stroke-width="2" fill="none">
      <path d="M32 50q7-28 14 0t14 0 14 0 14 0"/>
      <path class="exhibit-trace" pathLength="1" stroke="#fff" d="M32 50q7-28 14 0t14 0 14 0 14 0"/>
    </g>
    <g fill="#484a43">${c(102,40,8)+c(102,61,8)}</g><g fill="var(--light)">${c(100,41,7)+c(100,62,7)}</g>
    <path stroke="var(--signal)" stroke-width="2" d="m99 41 4-6m-3 27-5-4"/>`,
};
