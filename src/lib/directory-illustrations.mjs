import illustrations from '../data/site/directory_illustrations.json' with { type: 'json' };

// All drawings use the same 160 × 96 plate, line weight and single functional accent.
// Terminate partial outlines at the foreground object; do not draw strokes through it.
const ink = 'catalog-illustration__accent-stroke';
const fill = 'catalog-illustration__accent';
const paint = style => style ? ` class="${style}"` : '';
const p = (d, style) => `<path d="${d}"${paint(style)}/>`;
const r = (x, y, w, h, radius = 3, style) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}"${paint(style)}/>`;
const c = (x, y, radius, style) => `<circle cx="${x}" cy="${y}" r="${radius}"${paint(style)}/>`;
const dot = (x, y, radius = 3) => c(x, y, radius, fill);

const motifs = {
  // Image-making and workbench controls.
  calculator: r(54, 18, 52, 60, 6) + r(62, 26, 36, 13) + p('M68 33h11m6 0h7M65 49h4m9 0h4m10 0h4M65 58h4m9 0h4M65 67h4m9 0h4') + r(91, 56, 6, 12, 1, fill),
  'photo-grid': r(37, 25, 86, 46, 5) + p('M75 26v44m1-24h46M43 59l12-12 13 13m13 3 10-9 12 10m-3-26 6-5 9 7') + dot(62, 37, 2.5),
  'image-frame': r(45, 22, 70, 52, 6) + p('m51 63 17-17 13 12 11-10 14 14') + p('M99 35h12m-6-6v12', ink),
  sprout: p('M80 76V47m0 12c-15 0-25-8-25-20 14-1 25 7 25 20Zm0-10c0-16 10-25 26-26 0 15-10 26-26 26ZM63 76h34') + p('M87 42l12-12', ink),
  camera: p('M41 38h15l6-9h27l6 9h24v34H41zM91 64l6-7 6 3 9-11') + c(70, 55, 11) + dot(112, 49, 2.6),
  crop: p('M43 36V24h12m50 0h12v12m0 24v12h-12M55 72H43V60M65 56l10-12 11 11 7-6 10 8') + p('M59 35v28h45', ink) + c(92, 40, 4),
  'sound-wave': p('M44 48h9l5-9 8 20 9-32 10 42 9-21h22M49 73h62M62 69v8m36-8v8') + dot(85, 69),
  blinds: p('M47 25v45m66-45v45M47 31h66M47 45h28m10 0h28M47 59h66M80 70v9') + c(80, 45, 4, fill),
  pen: p('M48 69c9-16 20-20 33-18M91 52c11 4 19 1 24-7M86 52l8-21 13-13 13 13-13 13-21 8m5-5 9-9M48 59v10h10') + r(81, 47, 8, 8, 1, fill),
  'image-check': p('M89 70H44a5 5 0 0 1-5-5V28a5 5 0 0 1 5-5h67a5 5 0 0 1 5 5v21M46 59l15-14 11 10 11-9 8 7') + c(98, 36, 4) + c(106, 64, 15) + p('m99 64 5 5 9-10', ink),
  video: p('M38 40V26h15m53 0h16v14m0 16v14h-16M53 70H38V56') + r(52, 34, 56, 28, 4) + dot(80, 48, 7),
  monitor: p('M39 61V29h61v10M39 61h45m-21 0v12m-10 0h20M52 50l7-7 8 5 10-10 7 6') + r(88, 46, 31, 24, 4) + p('M96 54h14m-14 8h7', ink),
  archive: p('M43 43H56l6 7h55v25H43zM53 40V27h20l5 5h28v14M74 63h12') + p('M57 35h9', ink),
  merge: p('M42 25h18l7 7v15H42zM42 54h18l7 7v15H42zM72 36h7l9 13h8m-24 16h7l9-15m4-5 5 5-5 5M103 35h10l7 7v24h-17z') + p('M108 51h7m-7 6h7', ink),
  scan: p('M46 35V23h14m42 0h12v12m0 26v12h-12m-42 0H46V61M55 36h28m-28 23h39m-39-11h14m18 0h17') + p('M73 48h10', ink),

  // Model and data instruments: foreground marks show the operation, not a generic AI badge.
  coins: c(80, 28, 10) + p('M80 26v5m-2-3h4M80 38v8m-25 6v-6h50v6') + r(42, 54, 27, 16, 3) + r(92, 54, 27, 16, 3) + p('M49 62h12m37 0h13', ink),
  'token-rates': p('M44 71h73M52 71V53h14v18m8 0V43h14v28m8 0V31h14v40M51 40l12-8 12 2 14-12') + dot(89, 22),
  radar: p('M53 72h54M59 72V39h13v33m2 0V27h15v45m2 0V48h11v24') + p('M78 20h7', ink),
  nodes: p('M48 42h19m20 0h23m-30 9v12M53 61l6 5 9-11m30 7h12') + c(42, 42, 6) + c(77, 42, 9) + c(116, 42, 6) + dot(80, 69, 4),
  diff: r(43, 24, 33, 48, 4) + r(84, 24, 33, 48, 4) + p('M50 37h17m24 0h18m-59 8h17m24 9h18m-59 9h17m24 0h18') + p('M91 45h11m-5-5v10', ink),
  balance: p('M41 30h25l8 8v28H41zM86 30h25l8 8v28H86zM49 43h10m-10 8h16m29-8h10m-10 8h16M70 72l-4 5c-5 6 2 12 7 7l7-7m0-4 7-7c5-5 12 1 7 7l-4 5') + p('m74 80 13-11', ink),
  ruler: p('M48 47h64m-62 0v-8m12 8v-5m12 5v-8m12 8v-5m12 5v-8m12 8v-5') + r(43, 52, 29, 16, 3) + r(76, 52, 22, 16, 3) + r(102, 52, 15, 16, 3, fill),
  package: r(43, 24, 74, 49, 5) + p('M43 36h74m-66-6h2m5 0h2m4 0h2M80 43v14m-6-6 6 6 6-6') + p('M70 64h20', ink),
  circuit: r(63, 26, 34, 44, 5) + p('M48 35h15m-15 13h15m-15 13h15m34-15h14m-37-4 6 6 7-6m-7 6v9') + c(44, 35, 4) + c(44, 48, 4) + c(44, 61, 4) + dot(114, 46),
  pulse: p('M39 55h17l8-17 12 26 11-17h11m19 0h4M56 77h48m-48-4v8m48-4v-4') + c(108, 47, 7) + p('m105 47 2 2 4-4', ink),
  branch: p('M48 34h44m8 0h12M48 60h6m8 0h50M58 31v6m38 20v6M61 74h32m-32-3v6m32-6v6') + c(58, 60, 4) + dot(96, 34),
  grid: p('M42 33h15m-8-7v14m51-7h14m-7-7v14M68 45H55v21m25-21v21m12-21h13v21') + r(47, 65, 16, 10, 2) + r(72, 65, 16, 10, 2, fill) + r(97, 65, 16, 10, 2),
  table: r(43, 24, 74, 49, 5) + p('M44 37h72M44 49h72M44 61h72m-49-24v35m25-35v35M50 30h10') + p('m99 55 3 3 6-6', ink),
  link: p('M39 28h28l8 8v35H39zM48 42h15m-15 9h14m-14 9h10M94 55l-5 5a8 8 0 0 0 11 11l8-8m-8-14 5-5a8 8 0 0 1 11 11l-3 3') + p('m96 65 15-16', ink),
  book: p('M78 72q-15-9-33-4V28q18-5 33 4 15-9 33-4v40q-18-5-33 4Zm0-40v40M52 39h16m-16 8h16m18-8h16m-16 8h16m-16 8h9') + p('M52 55h15', ink),
  gauge: p('M48 68a34 34 0 1 1 64 0M51 55h6m4-17 4 5m15-14v7m19 2-4 5m8 12h6M80 57l13-14M69 75h22') + dot(80, 57, 4),

  // Research, travel and reference shelves.
  calendar: r(48, 26, 64, 48, 5) + p('M49 41h62M64 20v13m32-13v13M60 51h4m12 0h4m12 0h4m-36 13h4m29 0h4') + p('M74 64h13', ink),
  cloud: p('M49 55h57a10 10 0 0 0 0-20h-3a19 19 0 0 0-36-5 13 13 0 0 0-18 25Zm11 8-4 8m23-8-4 8m23-8-4 8') + p('M80 18v-6m14 7 4-4', ink),
  sun: p('M40 64h18m44 0h18M52 75h56M66 63a14 14 0 0 1 28 0M80 35v9M59 45l6 6m36-6-6 6') + p('M60 64h40', ink),
  museum: p('M65 23h29l-4 8v6c0 5 13 12 13 22 0 10-10 15-23 15s-23-5-23-15c0-10 13-17 13-22v-6zM70 31h20m-21 9h21M42 78h76') + p('M72 60q8-11 16 0', ink),
  chart: p('M40 25v47h80M48 61l13-10 12 5 13-22 12 6 18-17M49 48h8m-8-11h8') + dot(116, 23),
  exchange: c(54, 42, 12) + c(106, 56, 12) + p('M72 36h28m-6-6 6 6-6 6M88 62H60m6 6-6-6 6-6M49 39l5 4 5-4m-5 4v5') + p('M109 51h-4a2.5 2.5 0 0 0 0 5h2a2.5 2.5 0 0 1 0 5h-4m3-12v14', ink),
  'search-book': p('M79 69H47V24h47v20M55 35h30m-30 9h18M55 54h12m-12 8h11m37 5 10 10') + c(91, 56, 15) + p('m84 57 4 4 9-10', ink),
  compare: p('M40 31h28l9 17-9 17H40zM83 31h28l9 17-9 17H83zM49 44h12m-12 8h12m30-8h15') + p('M91 52h15', ink),
  books: p('M55 33V24h57v42h-9M48 70V33h55v37H48Zm11-27h32m-32 9h25m-25 9h20') + p('M94 34v13l-4-3-4 3V34', ink),
  trend: p('M42 26v46h77M53 64l14-10m7-1 13 2m7-2 17-23') + c(71, 52, 4) + c(91, 56, 4) + dot(113, 26),
  badge: p('M81 74H49V22h47v22M58 34h28m-28 9h20m-20 9h15m-15 9h10') + c(99, 60, 15) + p('M99 52v9', ink) + dot(99, 67, 1.3),
  plug: p('M43 72h74M48 72V32l21-10 21 10v40M55 41h9m11 0h9M55 50h9m11 0h9M63 72V59h12v13m25-21v8m10-8v8m-14 0h18v2a9 9 0 0 1-9 9') + p('m66 39 5 5-6 4', ink),
  plane: p('M38 68c17 0 25-8 33-16m22-23 18-7c4-2 8-2 10 0 2 3-2 6-5 8l-12 9 1 19-5 3-5-15-11 6-2 8-4 2-2-9-8-4 4-3 8 1 10-8-15-8 4-3zM40 77h44m9 0h10') + dot(39, 68),

  // Article objects: silhouettes that name the subject, not a generic page.
  bicycle: c(49, 59, 14) + c(111, 59, 14) + p('m49 59 17-24 12 24H49m29 0 24-26 9 26M65 35l-3-7h-7m45 5-3-10h11') + p('M67 35h32', ink),
  gaze: p('M37 48q43-48 86 0-43 48-86 0Z') + c(80, 48, 16) + dot(80, 48, 6),
  headset: p('M41 36q0-7 7-7h64q7 0 7 7v24q0 8-8 8H94l-8-9H74l-8 9H49q-8 0-8-8zM35 40v16m90-16v16') + r(51, 38, 22, 13, 5) + r(87, 38, 22, 13, 5) + p('M74 23h12', ink),
  hub: r(47, 41, 67, 25, 4) + p('M80 41V28q0-7 7-7h9M55 50h12v6H55zm20 0h12v6H75z') + r(95, 50, 12, 6, 1, ink),
  // Play and training: draw the actual mechanic or spatial structure.
  castle: p('M38 72h84M44 72V39h8v8h8v-8h8v13h24V39h8v8h8v-8h8v33M68 52v20m24-20v20m-14 0V62a2 2 0 0 1 4 0v10m-25-16v7m46-7v7') + p('M71 30h18', ink),
  courtyard: p('M38 72h84M43 72V43l18-14h38l18 14v29M56 72V50l13-11h22l13 11v22M70 72V56l10-7 10 7v16') + dot(80, 62),
  candles: p('M43 72V27m0 45h74M57 63v-6m0-12v-8m16 20v-6m0-12v-8m16 37v-6m0-12v-8m16 11v-7m0-12v-8') + r(53, 45, 8, 12, 1) + r(69, 39, 8, 12, 1) + r(85, 50, 8, 12, 1) + r(101, 34, 8, 12, 1, fill),
  masks: p('M45 32q15-9 30 0v18q-15 25-30 0V32Zm40 0q15-9 30 0v18q-15 25-30 0V32ZM53 42h3m8 0h3m26 0h3m8 0h3M55 53q5 4 10 0') + p('M96 55q4-3 8 0', ink),
  dial: c(80, 48, 30) + c(80, 48, 16) + p('M80 19v7m0 44v7M51 48h7m44 0h7m-46-17 3 3m29 29 3 3m-35 0 3-3') + p('m80 48 10-11', ink),
  horizon: p('M40 62c13-19 26-21 39-12 12 8 24 11 41 2M42 71h76m-64 8h50M86 43a12 12 0 1 1 24 0m-12-27v-5m19 15 4-4') + p('M91 44h14', ink),
  domino: '<g transform="rotate(-20 54 54)">' + r(46, 34, 16, 40, 3) + p('M46 54h16') + c(54, 44, 2) + c(54, 64, 2) + '</g>' + r(75, 29, 16, 40, 3) + p('M75 49h16') + c(83, 39, 2) + c(83, 59, 2) + r(101, 24, 16, 40, 3) + p('M101 44h16') + dot(109, 34, 2.5) + c(109, 54, 2),
  waypoint: p('m47 47 13-19 13 19v23H47zm0 0h26m-13 5v18m17-35 13-15 13 15v20H77zm0 0h26m-13 6v14m14 9 8-11 8 11v10h-16zm0 0h16M57 77h30v-9h6') + dot(97, 68),
};

export const catalogMotifs = Object.freeze(Object.keys(motifs));
export function directoryIllustration(section, id) {
  const motif = illustrations[section]?.[id];
  if (!motif || !Object.hasOwn(motifs, motif)) throw new Error(`Missing ${section} directory illustration for ${id}`);
  return { motif, markup: motifs[motif] };
}
export function directoryIllustrationRegistry() {
  return illustrations;
}
