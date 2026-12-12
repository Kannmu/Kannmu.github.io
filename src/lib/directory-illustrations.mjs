import holidays from '../data/site/china_holiday_planner.json' with { type: 'json' };
import weather from '../data/site/china_trip_weather.json' with { type: 'json' };
import subscriptions from '../data/site/ai_prices.json' with { type: 'json' };
import scout from '../data/site/ai_model_scout.json' with { type: 'json' };
import oss from '../data/site/ai_oss.json' with { type: 'json' };
import onnx from '../data/site/ai_radar/browser-onnx-payload.json' with { type: 'json' };
import market from '../data/site/camera_market.json' with { type: 'json' };
import journals from '../data/site/research/journal-output-trends.json' with { type: 'json' };
import gguf from '../data/site/ai_radar/gguf-size-planner.json' with { type: 'json' };
import wheels from '../data/site/ai_radar/ai-wheel-coverage.json' with { type: 'json' };
import benchmarks from '../data/site/ai_radar/evaluation-dataset-audit.json' with { type: 'json' };
import coverage from '../data/site/ai_radar/ai-doi-metadata.json' with { type: 'json' };
import releases from '../data/site/ai_radar/ai-sdk-release-gap.json' with { type: 'json' };
import pricing from '../data/site/deepseek_prices.json' with { type: 'json' };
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

// Build-time samples only. No raw datasets or chart runtime are sent to the directory.
const solid = (shape, opacity = 1) => `<g fill="currentColor" stroke="none" opacity="${opacity}">${shape}</g>`;
const faint = shape => `<g opacity=".17" stroke-width="1">${shape}</g>`;
const round = value => Math.round(value * 10) / 10;
function sparkline(series, x, y, width, height) {
  const min = Math.min(...series), range = Math.max(...series) - min || 1;
  const points = series.map((price, i) => [round(x + i * width / (series.length - 1)), round(y - (price - min) * height / range)]);
  const line = `M${points.join('L')}`;
  return solid(p(`${line}V${y + 3}H${x}Z`), .09) + p(line) + dot(x + width, points.at(-1)[1]);
}
// Keep the tool and its article on the same archived camera series.
const prices = market.archive.series['fujifilm-x-pro3'];
const sizes = gguf.rows.filter(row => row.cells.repo === gguf.rows[0].cells.repo).slice(0, 9).map(row => row.cells.total_bytes);
const counts = journals.preview[0].counts;
const platforms = ['linux_x64', 'linux_arm64', 'windows_x64', 'windows_arm64', 'mac_arm64', 'mac_intel'];
const rates = pricing.api_offers.find(offer => Number.isFinite(offer.rates?.cachedInput))?.rates ?? pricing.api_offers[0].rates;
const costs = [rates.cachedInput, rates.input, rates.output].filter(Number.isFinite);
const gaps = releases.chart.slice(0, 4).map(row => row.value);
const months = weather.cities[0].months;
const holiday = holidays.featured[0].days;
const weekday = (new Date(holiday[0].date).getUTCDay() + 6) % 7;
const maxRain = Math.max(...months.map(m => m.rain_days)) || 1;
// Compare like with like: one plan, monthly billing, rankable USD quotes only.
const monthly = subscriptions.quotes.filter(q => q.rankable && q.cycle === 'month' && Number.isFinite(q.usd));
const offers = monthly.filter(q => q.plan === monthly[0].plan).map(q => q.usd).sort((a,b) => a-b);
const payload = onnx.rows.filter(row => row.cells.external_bytes > 0)
  .sort((a, b) => b.cells.payload_bytes - a.cells.payload_bytes)[0]?.cells;
const weight = payload ? round(84 * payload.external_bytes / payload.payload_bytes) : 0;

// Evenly sample a ranked series rather than taking only its highest entries.
function sample(rows, count) {
  if (rows.length <= count) return rows;
  return Array.from({ length: count }, (_, i) => rows[Math.round(i * (rows.length - 1) / (count - 1))]);
}
const models = sample(scout.models.filter(m => Number.isFinite(m.writing?.percentile) && Number.isFinite(m.price?.input)), 28);
const maxPrice = Math.max(...models.map(m => m.price.input)) || 1;

function columns(values, width, gap) {
  const max = Math.max(...values), peak = values.indexOf(max);
  const start = 80 - (values.length * (width + gap) - gap) / 2;
  return values.map((value, i) => {
    const h = round(value / (max || 1) * 50);
    const bar = r(start + i * (width + gap), 74 - h, width, h, 1);
    return i === peak ? `<g class="${fill}" stroke-width="0">${bar}</g>` : solid(bar, .58);
  }).join('');
}

const motifs = {
  // Image-making and workbench controls.
  calculator: r(54, 18, 52, 60, 6) + r(62, 26, 36, 13) + p('M68 33h11m6 0h7M65 49h4m9 0h4m10 0h4M65 58h4m9 0h4M65 67h4m9 0h4') + r(91, 56, 6, 12, 1, fill),
  pen: p('M48 69c9-16 20-20 33-18M91 52c11 4 19 1 24-7M86 52l8-21 13-13 13 13-13 13-21 8m5-5 9-9M48 59v10h10') + r(81, 47, 8, 8, 1, fill),
  video: p('M38 40V26h15m53 0h16v14m0 16v14h-16M53 70H38V56') + r(52, 34, 56, 28, 4) + dot(80, 48, 7),
  monitor: p('M39 61V29h61v10M39 61h45m-21 0v12m-10 0h20M52 50l7-7 8 5 10-10 7 6') + r(88, 46, 31, 24, 4) + p('M96 54h14m-14 8h7', ink),
  archive: p('M43 43H56l6 7h55v25H43zM53 40V27h20l5 5h28v14M74 63h12') + p('M57 35h9', ink),
  merge: p('M42 25h18l7 7v15H42zM42 54h18l7 7v15H42zM72 36h7l9 13h8m-24 16h7l9-15m4-5 5 5-5 5M103 35h10l7 7v24h-17z') + p('M108 51h7m-7 6h7', ink),
  scan: p('M46 35V23h14m42 0h12v12m0 26v12h-12m-42 0H46V61M55 36h28m-28 23h39m-39-11h14m18 0h17') + p('M73 48h10', ink),

  // Model and data instruments: foreground marks show the operation, not a generic AI badge.
  subscription: offers.length ? columns(sample(offers, 6), 11, 5) : c(80, 28, 10) + p('M80 26v5m-2-3h4M80 38v8m-25 6v-6h50v6') + r(42, 54, 27, 16, 3) + r(92, 54, 27, 16, 3) + p('M49 62h12m37 0h13', ink),
  scatter: models.length ? p('M27 17v60h107') + models.map((m,i) => {
    const x = 33 + round(m.price.input / maxPrice * 94), y = 71 - round(m.writing.percentile * .51);
    return i ? solid(c(x,y,2.4),.52) : dot(x,y,3.2);
  }).join('') : p('M53 72h54M59 72V39h13v33m2 0V27h15v45m2 0V48h11v24') + p('M78 20h7', ink),
  gaps: columns(oss.projects.map(row => row.gapScore).filter(Number.isFinite).slice(0,7),10,5) + p('M26 80h108'),
  payload: r(30,21,100,54,5) + p('M30 34h100M39 28h2m5 0h2m5 0h2M80 41v11m-5-5 5 5 5-5') +
    solid(r(38,59,84,8,2),.6) + `<g class="${fill}" stroke-width="0">${r(38,59,weight,8,2)}</g>`,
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
  calendar: r(31,21,98,59,5) + p('M31 33h98M51 15v11m58-11v11') +
    `<g class="${fill}" stroke-width="0">${Array.from({ length: 21 }, (_, i) => {
      const day = holiday[i - weekday];
      const cell = r(37 + (i%7)*13,39 + Math.floor(i/7)*13,9,9,2);
      return day?.kind === 'leave' ? cell : solid(cell, day ? .61 : .1);
    }).join('')}</g>`,
  climate: months.map(({rain_days}, i) => {
    const height = round(32 * rain_days / maxRain);
    return solid(r(28 + i*9,75 - height,6,height,1),.35);
  }).join('') + sparkline(months.map(m => m.high_c),31,56,99,36),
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

  // Functional samples: editing handles, the listener and three sources, and the sun's path.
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

  // Data instruments: each preview is scaled within one series, unit and time range.
  'camera-market': p('M27 38h9l5-8h14l5 8h8v29H27z') + c(48,52,10) + sparkline(prices,75,65,58,33),
  'price-history': faint(p('M30 24h100M30 48h100M30 72h100')) + sparkline(prices,30,71,100,47),
  annual: columns(counts,12,5) + p('M28 80h104'),
  'token-rates': columns(costs,18,8) + faint(p('M33 24h94M33 49h94M33 75h94')),
  benchmarks: columns(benchmarks.chart.slice(0,10).map(row => row.value),8,4) + p('M22 18v61h116'),
  coverage: coverage.chart.slice(0,4).map(({value}, i) => solid(r(34,22+i*15,92,8,2),.12) +
    solid(r(34,22+i*15,round(value*.92),8,2),.62)).join('') + p('M27 22v53',ink),
  quants: sizes.map((bytes,i) => solid(r(34,20+i*7,round(90*bytes/Math.max(...sizes)),4,1),.7)).join('') +
    p('M34 14h90m0-3v6m-90-6v6',ink),
  wheels: wheels.rows.slice(0,5).map(({cells}, y) => platforms.map((key,x) =>
    solid(r(34+x*16,17+y*13,12,10,2),cells[key] === 'No wheel' ? .1 : .65)).join('')).join('') + p('M82 12h12',ink),
  'release-gap': gaps.map((value,i) => {
    const end = 38 + round(84 * value / (Math.max(...gaps) || 1)), y = 24 + i*16;
    return faint(p(`M33 ${y}h95`)) + p(`M38 ${y}H${end}`) + solid(c(38,y,3)) + solid(c(end,y,4));
  }).join('') + p('M38 18v60',ink),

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

export const catalogMotifs = Object.freeze(Object.keys(motifs));
export function directoryIllustration(section, id) {
  const motif = illustrations[section]?.[id];
  if (typeof motif === 'string' && /^[a-z0-9-]+\.webp$/.test(motif)) return { motif, preview: motif };
  if (!motif || !Object.hasOwn(motifs, motif)) throw new Error(`Missing ${section} directory illustration for ${id}`);
  return { motif, markup: motifs[motif] };
}
export function directoryIllustrationRegistry() {
  return illustrations;
}
