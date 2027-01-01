import { ink, fill, p, r, c, dot, solid, faint } from './svg.mjs';

export const functional = {
  // Functional samples: editing handles, the listener and three sources, and the sun's path.
  'phased-array': `<g stroke="none">
    <path fill="#151712" opacity=".15" d="m21 66 70-21 53 22-71 23z"/>
    <path fill="#827f75" d="M22 57 91 37l48 18v8L70 85 22 64z"/>
    <path fill="#b1ac9d" d="m22 57 48 19v9L22 64z"/>
    <path fill="#454841" d="m22 57 69-21 48 19-69 22z"/>
    <g transform="matrix(1 -.31 .78 .32 26 57)" fill="#d7d2c5">
      ${Array.from({length: 36}, (_,i) => c(5 + i%6 * 10.5, 5 + Math.floor(i/6) * 9, 4)).join('')}
    </g>
    <path fill="var(--signal)" opacity=".19" d="m25 56 54-43 56 42-65 21z"/>
    <g fill="none" stroke="var(--signal)" stroke-width="1.8">
      <ellipse cx="79" cy="27" rx="12" ry="4"/><ellipse cx="79" cy="37" rx="23" ry="7"/>
      <ellipse cx="79" cy="48" rx="34" ry="10"/>
    </g>
    <g class="exhibit-lift">${dot(79,13,6)}<circle fill="#fffdf6" cx="77" cy="11" r="1.6"/></g>
  </g>`,
  bezier: faint(p('M32 24h96M32 48h96M32 72h96M56 13v70M80 13v70M104 13v70')) +
    p('M29 70C43 70 48 26 80 37S118 70 131 26') +
    `<g stroke-width="1.3" class="${ink}">${p('M48 26l70 24') + c(48,26,3) + c(118,50,3)}</g>` +
    solid(r(25,66,8,8,1) + r(127,22,8,8,1)) + r(76,33,8,8,1,fill),
  soundstage: faint(c(80,48,38) + c(80,48,24) + p('M25 48H135M80 10V86')) +
    solid(c(54,34,13) + c(106,34,13) + c(80,77,11),.09) + solid(c(54,34,6) + c(106,34,6) + c(80,77,5),.69) +
    p('M70 52v-5a10 10 0 0 1 20 0v5', ink) + r(70,48,4,8,2,fill) + solid(r(86,48,4,8,2)),
  'solar-arc': faint(p('M32 64Q80 -18 128 64M80 23v41M48 43v21')) + p('M28 64h104M44 72h72') +
    p('M32 64Q39 52 48 43M113 43Q121 52 128 64',ink) + dot(48,43,6),
  'focus-plane': faint(p('m32 59 30-27 66 5-30 28zM49 61l28-27m-26 9 66 6m-79 4 66 6')) + p('M80 50V26',ink) + dot(80,26,5),
  'light-path-corner': faint(p('m41 68 39-45 39 45H41z')) + p('M46 66q-4 0 2-8l26-30q6-7 12 0l27 31q6 7-2 7z',ink) + dot(87,32,4),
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
    <path fill="#a59e90" d="m17 24 59-22 60 23v1l-6 3v-1L76 8 24 27v1l-7-3z"/>
    <path fill="#d6d2c6" d="M24 27v15l4 2V26zm23-8v13l3-1V18zm24-9v10l3-1V9zm56 17v16l3 1V28z"/>
    <path fill="#484b44" d="m16 51 55 26v4L16 55zm63 26 60-29v4L79 81z"/>
    <path fill="#e7e2d7" d="m23 54 2 1v4l-2-1zm10 5 2 1v4l-2-1zm10 5 2 1v4l-2-1zm10 5 2 1v4l-2-1zm10 5 2 1v4l-2-1z"/>
    <path stroke="#d85c1b" stroke-width="2" fill="none" d="m45 54 28 13 40-19"/>
    <path class="exhibit-trace" opacity="0" pathLength="1" stroke="#fff8ca" stroke-width="1.3" fill="none" d="m45 54 28 13 40-19"/>
    <ellipse fill="#44453f" cx="45" cy="54" rx="5" ry="3"/>
    <ellipse fill="#ffb84e" cx="112" cy="44" rx="11" ry="5"/>
    <g class="exhibit-lift">
      <path class="${fill}" d="M108 43V25l8-3v20l-5 3z"/>
      <path fill="#fff4ce" d="M110 27h3v11h-3z"/>
      <path fill="#000" opacity=".27" d="m116 22 3 1v19l-3 1z"/>
    </g>
  </g>`,
};
