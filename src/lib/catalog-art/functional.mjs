import { ink, fill, p, r, c, dot, solid, faint } from './svg.mjs';

export const functional = {
  'moon-rungs': faint(p('M16 79Q65 58 110 83M32 29h10M37 24v10M133 53h8M137 49v8')) +
    c(106, 25, 16, ink) + solid(c(110, 30, 4) + c(99, 22, 2), .3) +
    p('M44 79L86 22M62 84L101 41M50 71L68 77M56 63L75 70M62 55L82 62M68 47L89 54M74 39L95 47M80 31L89 35') +
    p('M85 22L74 26M86 22L86 33', ink),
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
  'seed-to-oasis': faint(p('M10 70q32-20 62 0t78-1M16 78h128')) +
    p('M30 65V52m0 7Q16 59 16 46q14 0 14 13Zm0-6q1-15 15-15-1 14-15 15ZM52 50h14m-6-6 6 6-6 6M90 69V50m33 19V46') +
    solid(p('M74 53q-7-11 5-18 4-17 19-9 10 5 7 15 9 21-15 17-11 4-16-5Z'), .24) +
    p('M109 52q-10-12 0-23c1-22 26-23 27 1 17 10 2 33-14 24q-6 4-13-2Z', fill),
  bezier: faint(p('M32 24h96M32 48h96M32 72h96M56 13v70M80 13v70M104 13v70')) +
    p('M29 70C43 70 48 26 80 37S118 70 131 26') +
    `<g stroke-width="1.3" class="${ink}">${p('M48 26l70 24') + c(48,26,3) + c(118,50,3)}</g>` +
    solid(r(25,66,8,8,1) + r(127,22,8,8,1)) + r(76,33,8,8,1,fill),
  soundstage: faint(c(80,48,38) + c(80,48,24) + p('M25 48H135M80 10V86')) +
    solid(c(54,34,13) + c(106,34,13) + c(80,77,11),.09) + solid(c(54,34,6) + c(106,34,6) + c(80,77,5),.69) +
    p('M70 52v-5a10 10 0 0 1 20 0v5', ink) + r(70,48,4,8,2,fill) + solid(r(86,48,4,8,2)),
  'solar-arc': faint(p('M32 64Q80 -18 128 64M80 23v41M48 43v21')) + p('M28 64h104M44 72h72') +
    p('M32 64Q39 52 48 43M113 43Q121 52 128 64',ink) + dot(48,43,6),
  // Diagrams for companion articles, distinct from tool previews.
  'moon-coats': faint(c(80,48,38)) + c(80,48,31) + solid(p('M50 41A31 31 0 0 1 109 37L53 64A31 31 0 0 1 50 41Z'),.26) +
    c(64,39,5) + c(89,64,7) + c(74,70,2) + p('M55 56l50-24m-47 30 42-20',ink) + dot(109,28,5),
  'leave-bridge': faint(r(24,30,112,37,5)) + r(27,37,54,23,4,ink) + [0,1,2,3,4,5].map(i => r(31+i*17,41,12,15,2)).join('') + p('M31 63q0 8 8 8h82q8 0 8-8'),
  'july-heat-rain': p('M54 26v28a12 12 0 1 0 12 0V26a6 6 0 0 0-12 0zM60 37v28') + dot(60,66,5) + p('M83 47h38c8-1 6-12-1-12-1-13-20-15-25-3-7-2-14 3-12 15z',ink) + faint(p('m94 55-4 9m15-9-4 9m15-9-4 9')),
  'jade-disk-record': faint(r(82,22,47,51,4) + p('M94 33h25m-25 9h20m-20 9h25m-25 9h14')) + solid(p('M57 16a31 31 0 1 0 0 62 31 31 0 1 0 0-62zm0 20a11 11 0 1 1 0 22 11 11 0 1 1 0-22z'),.2) + c(57,47,31,ink) + c(57,47,11,ink),
  'word-hit-count': faint(p('M27 31h29m8 0h32m8 0h28M27 47h17m44 0h44M27 63h54m12 0h38')) + r(51,41,30,12,3,ink) + p('M58 47h16') + dot(86,63,3),
  'travel-cross-rate': c(41,49,15) + c(80,30,15,ink) + c(119,49,15) + p('m54 40 12-6m28 0 12 6M58 66q22 19 44 0m-9 0h9v8') + faint(p('M36 49h10m29-19h10m29 19h10')),
  'journal-id-match': r(26,35,67,23,4) + faint(p('M34 43v8m5-8v8m6-8v8m7-8v8m4-8v8m6-8v8m8-8v8m4-8v8m7-8v8')) + c(100,47,20,ink) + p('m114 62 14 14',ink),
  'journal-fee-layers': r(29,22,88,41,4) + p('M41 33h64m-64 9h27m-27 9h24') + r(82,44,47,30,5,ink) + p('M96 59h18m-9-9v18',ink),
  'proceedings-volume': faint(r(37,23,22,53,3) + r(61,23,20,53,3) + p('M43 32h10m14 0h8M32 77h96')) + r(84,19,37,56,4,ink) + p('M93 33h19m-19 8h19m-19 8h14',ink),
  'paper-notice-pair': r(23,23,57,50,4) + faint(p('M34 36h35m-35 9h25m-25 9h18')) + p('M80 48h13m-4-4 4 4-4 4') + r(97,32,40,32,4,ink) + p('M106 43h22m-22 9h15',ink),
  'sockets-in-one-box': faint(r(22,26,50,44,5) + c(37,48,4) + c(56,48,4)) + r(83,26,55,44,5) + `<g class="${fill}">${[94,110,126].map(x => c(x,48,4)).join('')}</g>`,
  'airport-choices': c(28,48,5) + p('M33 48Q71 14 119 24M33 48h86m-86 0q43 36 86 24') + c(125,24,5) + dot(125,48,5) + c(125,72,5),
  'clause-connector': faint(p('M23 35h31m11 0h29m12 0h31M23 62h26m35 0h20m8 0h25')) + r(57,56,19,12,2,ink),
  'cached-input-split': r(24,29,59,18,2) + r(83,29,53,18,2,ink) + p('M83 51v12h14m-4-4 4 4-4 4') + r(103,57,33,12,2,fill),
  'stream-in-frame': faint(p('M32 23h96v50H32z')) + p('M92 25q-40 10-9 22t-24 25') + p('M48 45V32h16m32 0h16v13m0 11v13H96m-32 0H48V56',ink),
  'rain-and-fire': c(80,56,7) + faint(c(80,56,22)) + p('M30 35l-6 11m15-8-6 11m15-8-6 11') + p('M115 64q-7-7 3-15-2 7 4 8 5-5 5-11 13 16-5 22z',ink),
  'text-join': faint(p('M24 33h29m11 0h29M24 62h29m11 0h29')) + p('M97 33h18v29H97m18-15h17',ink) + dot(132,47,3),
  'slat-shadow': p('M31 24h68v31H31zM31 34h68m-68 10h68') + faint(p('m31 55 23 17h69L99 55')) + p('m45 55 23 17m-5-17 23 17m-5-17 23 17',ink),
  'burst-selection': faint(r(27,29,70,44,3) + r(36,22,70,44,3)) + r(54,34,64,42,3) + p('m59 68 17-16 10 10 9-8 13 14',ink) + dot(104,45,4),
  'capture-audio-mix': r(31,21,98,54,5) + faint(p('M37 32h86')) + p('M43 54h12l4-8 6 16 6-13 6 5h11m4-2h7l4-7 6 15 5-8h3',ink),
  'original-and-crop': faint(r(28,24,76,48,3) + p('m34 65 18-18 13 10 15-14 16 17')) + p('M72 52V37h60v35h-24m-36-15v15h23',ink) + dot(119,47,4),
  'two-field-peaks': faint(c(51,48,23) + c(51,48,14) + c(107,48,23)) + c(107,48,12,ink) + c(51,48,5) + dot(107,48,5),
  'station-replay': r(28,29,104,46,6) + faint(p('M41 41h35m-35 9h28m-28 9h35')) + p('M91 49a13 13 0 1 1 2 12m-2-21v9h9',ink),
  'piano-waterfall': faint(p('M45 20v56m18-56v56m18-56v56m18-56v56m18-56v56')) + r(64,22,10,22,2,ink) + r(84,34,10,16,2,ink) + r(104,48,10,15,2) + r(40,68,82,10,2),
  'focus-plane': faint(p('m32 59 30-27 66 5-30 28zM49 61l28-27m-26 9 66 6m-79 4 66 6')) + p('M80 50V26',ink) + dot(80,26,5),
  'light-path-corner': faint(p('m41 68 39-45 39 45H41z')) + p('M46 66q-4 0 2-8l26-30q6-7 12 0l27 31q6 7-2 7z',ink) + dot(87,32,4),
  'cutaway-room': p('M34 66V36l45-17 47 17v30L80 83zM34 66l45-18 47 18m-47-18V19') + faint(p('m34 36 46 17 46-17')) + p('m63 65 16-6 16 6-15 6z',ink),
  'basin-loop': faint(p('M42 30h63v39H42zM42 30l13-9h63v39l-13 9')) + p('M55 69h50V30H42v27',ink) + p('m38 52 4 7 5-7M109 56l9 4-1-8') + dot(55,69,4),
  'gold-ring-flight': faint(p('M20 66q23 2 36-17t32-4 50-15')) + p('M45 35q12 13 0 28m31-42q20 20 0 45m38-47q22 18 0 44',ink) + dot(81,43,4),
  'echo-under-arch': p('M31 73V44a29 29 0 0 1 58 0v29M42 73V44a18 18 0 0 1 36 0v29') + dot(93,58,4) + faint(p('M100 49q11 9 0 18m8-25q21 16 0 32m8-39q31 23 0 46')),
  'wading-tread': p('M28 36h26v12h19v12h20v12h35') + faint(p('M67 54q14-8 24 0t30 0m-22 9q14-8 28 0')) + dot(71,52,4),
  'castle-socket': faint(p('M33 75V38l34-18v38zM93 58V20l34 18v37z')) + p('M60 65V43a20 20 0 0 1 40 0v22M69 68V44a11 11 0 0 1 22 0v24',ink) + dot(80,65,4),
  'court-returns': faint(p('M38 19v61m84-61v61M38 31h84m-84 18h84m-84 18h84')) + p('M50 67h15l30-18h15M50 49h15l30-18h15',ink) + dot(81,58,4),
  'base-position-close': faint(p('M27 29h106M27 68h106')) + p('M29 38h30v28h30V52h42',ink) + dot(131,52,4) + faint(p('M131 38v14')),
  'dial-sector-angle': c(76,48,33) + solid(p('M76 15a33 33 0 0 1 0 66z'),.18) + p('M76 15v66m0-33L53 25m23 23L53 71') + p('M115 44l-10 4 10 4z',fill),
  'pool-framing': p('M36 36V25h16m56 0h16v11m0 24v11h-16m-56 0H36V60') + faint(p('m68 39 37 9-14 15-38-9zM61 51l35 8m-31-13 35 9')) + dot(106,37,4),
  'domino-front': faint(p('M41 56c11-38 60-43 71-8 6 24-33 32-43 14-8-14 12-20 17-13')) + solid(r(38,51,8,15,1) + r(52,27,8,15,1) + r(81,20,8,15,1) + r(103,32,8,15,1)) + p('m107 57 9 5-7 12-9-5z',ink) + dot(85,49,4),
  'deck-order': faint(r(28,32,27,41,4) + r(67,24,27,41,4) + r(106,32,27,41,4)) + p('M44 49q36-24 71 0m-10-2 11 3-4-10',ink) + dot(81,55,4),
  'atrium-way-home': faint(p('M29 66l48-31 54 25-49 25zM29 37l48-25 54 23-49 25zM29 37v29m102-31v25')) + p('M42 66l17-12 16 7 26-19 15 6',ink) + c(42,66,4) + dot(116,48,4),
  'water-hall-stairs': p('M38 69V42a25 25 0 0 1 50 0v18M45 69V42a18 18 0 0 1 36 0v18') + faint(p('M34 75h45m-31 7h32')) + p('M80 77h13V66h12V55h12V44h12',ink),
  'cut-corner': faint(r(72,38,54,40,3)) + p('M35 21h71v17H72v28H35z',ink),
  'journal-year-count': r(32,22,96,52,4) + faint(p('M32 40h96M32 57h96M65 22v52m31-52v52')) + r(97,41,30,15,2,ink) + p('M104 49h16',ink),
  'bill-dependencies': r(23,37,32,22,4,fill) + p('M55 48h20m0 0V31h21m-21 17v17h21') + r(96,20,40,22,4) + r(96,54,40,22,4),
  'whole-photo-pair': faint(r(23,19,114,58,4)) + r(31,37,57,32,3) + r(97,25,29,46,3,ink) + faint(p('m34 63 18-13 10 6 9-9 13 16')),
  'reference-edit': r(25,25,45,46,5) + faint(p('m29 60 14-10 9 5 7-8 8 13')) + p('M71 48h21') + r(92,25,45,46,5) + p('m111 36 9 7-9 7-9-7z',fill),
  'billing-periods': r(25,27,46,42,4) + r(89,27,46,42,4) + p('M26 37h44m20 0h44') + p('M38 49h21m-21 9h15',ink) + faint(p('M99 48h27m-27 8h27')),
  'task-token-budget': r(32,31,52,31,4) + p('M84 47h14') + r(98,34,29,25,4,fill) + faint(p('M40 41h33m-33 10h27')),
  'star-download-ratio': p('m49 22 6 13 15 2-11 10 3 15-13-8-13 8 3-15-11-10 15-2z',ink) + p('M109 27v26m-12-12 12 12 12-12m-26 21h28') + faint(p('M80 24v47')),
  'diff-lines': r(25,23,110,50,5) + faint(p('M35 37h73m-73 24h88')) + p('M47 49h55m-67 0h7m-3-3v6',ink),
  'license-edges': solid(r(22,23,40,50,5),.15) + r(98,23,40,50,5) +
    p('M62 48h36m-8-7 8 7-8 7') + faint(p('M30 39h24m-24 8h24m-24 8h17M106 39h24m-24 16h17')) + p('M106 47h24',ink),
  'sun-crossings': faint(p('M22 42h116M22 57h116M22 70h116')) +
    p('M34 18Q73 29 124 83') + p('M84 57q7 6 14 13',ink) + c(84,57,3) + dot(98,70,3),
  'weight-shards': [27,64,101].map((x,i) => r(x,26,32,44,4,i === 1 ? ink : '') +
    faint(p(`M${x+7} 39h18m-18 9h12`)) + r(x+7,56,18,5,1,i === 1 ? fill : '')).join(''),
  'external-tensors': c(32,34,4) + c(55,23,4) + c(55,46,4) + c(32,62,4) +
    p('M36 33l15-8m-15 11 15 8M35 59l17-10m7-3h26') + r(85,26,49,44,4,ink) + faint(p('M97 27v42m12-42v42m12-42v42M86 41h47m-47 15h47')),
  'route-ports': r(59,25,42,46,5) + p('M34 33h25m-25 30h25m42-15h25') +
    c(29,33,5) + r(24,58,10,10,2) + dot(131,48,5) + p('m73 43 7 11 7-11',ink),
  'incident-clock': p('M23 66h27V33h57v33h30') + p('M50 33h57',ink) + c(50,33,4) + dot(107,33,4) +
    faint(p('M50 42v38m57-38v38m-57-4h57')),
  'registry-dates': faint(p('M23 32h114M23 64h114')) + r(29,25,11,14,2) + r(119,57,11,14,2,ink) +
    p('M34 45v3h90v3m-47-7-5 4 5 4'),
  'wheel-tag-match': p('M27 29h67l13 19-13 19H27z') + c(92,48,4) + faint(p('M38 40h35m-35 8h25m-25 8h31')) +
    p('m112 49 8 8 15-19',ink),
  'dataset-splits': r(26,23,45,50,5) + faint(p('M35 35h26m-26 9h26m-26 9h26m-26 9h26')) +
    p('M71 48h14m0 0V30h12m-12 18v18h12') + r(97,21,36,18,3) + r(97,57,36,18,3,ink),
  'edition-hosts': r(23,30,43,36,4) + faint(p('M31 40h26m-26 8h26m-26 8h17')) +
    p('M66 48h19m0 0v-22h24m-24 22h24m-24 0v22h24') + c(115,26,6) + dot(115,48,6) + c(115,70,6),
  'doi-fields': faint(r(27,22,106,52,5) + p('M46 23v50m21-50v50m21-50v50m21-50v50M28 42h104m-104 15h104')) +
    solid(c(56,34,3) + c(98,34,3) + c(56,64,3)) + dot(120,49,3) + dot(120,64,3),
  'quota-windows': p('M28 33v30m43-30v30m61-30v30') + r(28,38,43,8,2,ink) + r(28,51,104,8,2) +
    faint(p('M28 70h104')),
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
