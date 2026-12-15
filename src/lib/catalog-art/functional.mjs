import { ink, fill, p, r, c, dot, solid, faint } from './svg.mjs';

export const functional = {
  // Functional samples: editing handles, the listener and three sources, and the sun's path.
  'phased-array': faint(p('M33 67 80 18 127 67M55 67 80 18 105 67')) +
    p('M50 54Q80 69 110 54M58 44Q80 55 102 44M67 34Q80 40 93 34',ink) + dot(80,18,6) +
    solid(r(28,78,104,5,2)) + Array.from({length:9},(_,i)=>r(30+i*11.5,66,8,9,2)).join(''),
  bezier: faint(p('M32 24h96M32 48h96M32 72h96M56 13v70M80 13v70M104 13v70')) +
    p('M29 70C43 70 48 26 80 37S118 70 131 26') +
    `<g stroke-width="1.3" class="${ink}">${p('M48 26l70 24') + c(48,26,3) + c(118,50,3)}</g>` +
    solid(r(25,66,8,8,1) + r(127,22,8,8,1)) + r(76,33,8,8,1,fill),
  soundstage: faint(c(80,48,38) + c(80,48,24) + p('M25 48H135M80 10V86')) +
    solid(c(54,34,13) + c(106,34,13) + c(80,77,11),.09) + solid(c(54,34,6) + c(106,34,6) + c(80,77,5),.69) +
    p('M70 52v-5a10 10 0 0 1 20 0v5', ink) + r(70,48,4,8,2,fill) + solid(r(86,48,4,8,2)),
  'solar-arc': faint(p('M32 64Q80 -18 128 64M80 23v41M48 43v21')) + p('M28 64h104M44 72h72') +
    p('M32 64Q39 52 48 43M113 43Q121 52 128 64',ink) + dot(48,43,6),
  glow: `<g stroke="none" fill="#292e30">${r(26,16,108,64,7)}</g>` +
    `<g class="${ink}">${[15,9,5,2].map(w => `<g opacity="${w === 2 ? 1 : .24}" stroke-width="${w}">${r(49,33,62,30,9)}</g>`).join('')}</g>` +
    `<g stroke="#fff2cd" stroke-width="1.4">${r(49,33,62,30,9)}</g>`,

  'word-pair': `<g transform="rotate(-10 61 48)">${solid(r(34,19,49,61,6),.12) + r(34,19,49,61,6) + c(58,49,11)}</g>` +
    `<g transform="rotate(10 101 49)" fill="var(--key-face)">${r(77,18,49,61,6) + p('m102 36 12 22H90Z',fill)}</g>`,
  // Cutaway of a stepped atrium. The orange route is schematic, not an evaluation trace.
  atrium: `<g stroke="none">
    <path fill="#252721" opacity=".18" d="m9 52 82-33 62 32-76 41z"/>
    <path fill="#807c72" d="m12 46 63 30 69-32v8L75 86 12 56z"/>
    <path fill="#aaa599" d="m12 46 63 30v10L12 56z"/>
    <path fill="#dfdbcf" d="m12 46 68-30 64 28-69 32z"/>
    <path fill="#ada99c" d="M22 42V23L76 4v20z"/>
    <path fill="#726f67" d="M76 4l58 23v19L76 23z"/>
    <path fill="#f5f2e7" d="m17 24 59-22 60 23-6 3L76 8 24 27z"/>
    <path fill="#4b4d48" d="m33 40 30-12v-9L33 31zm52-16v-9l38 15v10z"/>
    <path fill="#bdb9ac" d="M43 40V26l5-2v14zm57-9V20l4 2v12z"/>
    <path fill="#88857c" d="M41 47v-9l37-15 35 16v9L78 33z"/>
    <path fill="#f6f3eb" d="m31 35 46-18 46 19-14 6-32-14-35 13z"/>
    <path fill="#a49f92" d="m31 35 11 6v10l-11-6zM77 28l32 14v9L77 37z"/>
    <path fill="#57574f" d="m109 42 14-6v10l-14 5z"/>
    <path fill="#f9f7ef" d="m52 47 16-7 12 6-16 7zm8 7 16-7 12 6-16 7zm8 7 16-7 12 6-16 7z"/>
    <path fill="#969285" d="m52 47 12 6 16-7v3l-16 7-12-6zm8 7 12 6 16-7v3l-16 7-12-6z"/>
    <path stroke="#d85c1b" stroke-width="2.3" fill="none" d="m45 54 28 13 40-19"/>
    <ellipse fill="#44453f" cx="45" cy="54" rx="5" ry="3"/>
    <ellipse fill="#ffb84e" cx="112" cy="44" rx="11" ry="5"/>
    <path class="${fill}" d="M108 43V25l8-3v20l-5 3z"/>
    <path fill="#fff4ce" d="M110 27h3v11h-3z"/>
  </g>`,
};
