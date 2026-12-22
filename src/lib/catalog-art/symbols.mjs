import { ink, fill, p, r, c, dot } from './svg.mjs';

// Only for unambiguous actions and subjects without a better content sample.
export const symbols = {
  // Image-making and workbench controls.
  calculator: `<g stroke="none" transform="matrix(1 -.23 .43 .74 31 20)">
    <g fill="#141510" opacity=".15" transform="translate(0 12)">${r(0,0,65,92,7)}</g>
    <g fill="#8e897c">${r(0,6,65,92,7)}</g><g fill="#c9c5b7">${r(0,0,65,92,7)}</g>
    <g fill="#464940">${r(5,5,55,23,4)}</g><g fill="#b0b699">${r(9,9,47,15,1)}</g>
    <path stroke="#565a4d" stroke-width="2.5" d="M49 13h3v7h-3z"/>
    <g fill="#353833">${Array.from({length: 15}, (_,i) => r(6 + i%4*14,34 + Math.floor(i/4)*14,11,10,3)).join('')}</g>
    <g fill="#fffdf6">${[0,1,2,3].map(i => r(6+i*14,33,11,10,3)).join('')}</g>
    ${r(48,76,11,10,2,fill)}
    <path stroke="#fffdf6" stroke-width="1.25" d="M51 80h5m-5 2h5"/>
  </g>`,
  pen: p('M48 69c9-16 20-20 33-18M91 52c11 4 19 1 24-7M86 52l8-21 13-13 13 13-13 13-21 8m5-5 9-9M48 59v10h10') + r(81, 47, 8, 8, 1, fill),
  video: p('M38 40V26h15m53 0h16v14m0 16v14h-16M53 70H38V56') + r(52, 34, 56, 28, 4) + dot(80, 48, 7),
  monitor: p('M39 61V29h61v10M39 61h45m-21 0v12m-10 0h20M52 50l7-7 8 5 10-10 7 6') + r(88, 46, 31, 24, 4) + p('M96 54h14m-14 8h7', ink),
  archive: p('M43 43H56l6 7h55v25H43zM53 40V27h20l5 5h28v14M74 63h12') + p('M57 35h9', ink),
  merge: p('M42 25h18l7 7v15H42zM42 54h18l7 7v15H42zM72 36h7l9 13h8m-24 16h7l9-15m4-5 5 5-5 5M103 35h10l7 7v24h-17z') + p('M108 51h7m-7 6h7', ink),
  scan: p('M46 35V23h14m42 0h12v12m0 26v12h-12m-42 0H46V61M55 36h28m-28 23h39m-39-11h14m18 0h17') + p('M73 48h10', ink),

  // Model and data instruments: foreground marks show the operation, not a generic AI badge.
  diff: r(43, 24, 33, 48, 4) + r(84, 24, 33, 48, 4) + p('M50 37h17m24 0h18m-59 8h17m24 9h18m-59 9h17m24 0h18') + p('M91 45h11m-5-5v10', ink),
  balance: p('M41 30h25l8 8v28H41zM86 30h25l8 8v28H86zM49 43h10m-10 8h16m29-8h10m-10 8h16M70 72l-4 5c-5 6 2 12 7 7l7-7m0-4 7-7c5-5 12 1 7 7l-4 5') + p('m74 80 13-11', ink),
  package: r(43, 24, 74, 49, 5) + p('M43 36h74m-66-6h2m5 0h2m4 0h2M80 43v14m-6-6 6 6 6-6') + p('M70 64h20', ink),
  circuit: r(63, 26, 34, 44, 5) + p('M48 35h15m-15 13h15m-15 13h15m34-15h14m-37-4 6 6 7-6m-7 6v9') + c(44, 35, 4) + c(44, 48, 4) + c(44, 61, 4) + dot(114, 46),
  pulse: p('M39 55h17l8-17 12 26 11-17h11m19 0h4M56 77h48m-48-4v8m48-4v-4') + c(108, 47, 7) + p('m105 47 2 2 4-4', ink),
  grid: p('M42 33h15m-8-7v14m51-7h14m-7-7v14M68 45H55v21m25-21v21m12-21h13v21') + r(47, 65, 16, 10, 2) + r(72, 65, 16, 10, 2, fill) + r(97, 65, 16, 10, 2),
  link: p('M39 28h28l8 8v35H39zM48 42h15m-15 9h14m-14 9h10M94 55l-5 5a8 8 0 0 0 11 11l8-8m-8-14 5-5a8 8 0 0 1 11 11l-3 3') + p('m96 65 15-16', ink),
  book: p('M78 72q-15-9-33-4V28q18-5 33 4 15-9 33-4v40q-18-5-33 4Zm0-40v40M52 39h16m-16 8h16m18-8h16m-16 8h16m-16 8h9') + p('M52 55h15', ink),
  gauge: p('M48 68a34 34 0 1 1 64 0M51 55h6m4-17 4 5m15-14v7m19 2-4 5m8 12h6M80 57l13-14M69 75h22') + dot(80, 57, 4),

  // Research, travel and reference shelves.
  chart: p('M40 25v47h80M48 61l13-10 12 5 13-22 12 6 18-17M49 48h8m-8-11h8') + dot(116, 23),
  exchange: c(54, 42, 12) + c(106, 56, 12) + p('M72 36h28m-6-6 6 6-6 6M88 62H60m6 6-6-6 6-6M49 39l5 4 5-4m-5 4v5') + p('M109 51h-4a2.5 2.5 0 0 0 0 5h2a2.5 2.5 0 0 1 0 5h-4m3-12v14', ink),
  'search-book': p('M79 69H47V24h47v20M55 35h30m-30 9h18M55 54h12m-12 8h11m37 5 10 10') + c(91, 56, 15) + p('m84 57 4 4 9-10', ink),
  compare: p('M40 31h28l9 17-9 17H40zM83 31h28l9 17-9 17H83zM49 44h12m-12 8h12m30-8h15') + p('M91 52h15', ink),
  books: p('M55 33V24h57v42h-9M48 70V33h55v37H48Zm11-27h32m-32 9h25m-25 9h20') + p('M94 34v13l-4-3-4 3V34', ink),
  badge: p('M81 74H49V22h47v22M58 34h28m-28 9h20m-20 9h15m-15 9h10') + c(99, 60, 15) + p('M99 52v9', ink) + dot(99, 67, 1.3),
  plug: p('M43 72h74M48 72V32l21-10 21 10v40M55 41h9m11 0h9M55 50h9m11 0h9M63 72V59h12v13m25-21v8m10-8v8m-14 0h18v2a9 9 0 0 1-9 9') + p('m66 39 5 5-6 4', ink),
  plane: p('M38 68c17 0 25-8 33-16m22-23 18-7c4-2 8-2 10 0 2 3-2 6-5 8l-12 9 1 19-5 3-5-15-11 6-2 8-4 2-2-9-8-4 4-3 8 1 10-8-15-8 4-3zM40 77h44m9 0h10') + dot(39, 68),

  // Article objects: silhouettes that name the subject, not a generic page.
  gaze: p('M37 48q43-48 86 0-43 48-86 0Z') + c(80, 48, 16) + dot(80, 48, 6),
  headset: p('M41 36q0-7 7-7h64q7 0 7 7v24q0 8-8 8H94l-8-9H74l-8 9H49q-8 0-8-8zM35 40v16m90-16v16') + r(51, 38, 22, 13, 5) + r(87, 38, 22, 13, 5) + p('M74 23h12', ink),
  dial: c(80, 48, 30) + c(80, 48, 16) + p('M80 19v7m0 44v7M51 48h7m44 0h7m-46-17 3 3m29 29 3 3m-35 0 3-3') + p('m80 48 10-11', ink),
};
