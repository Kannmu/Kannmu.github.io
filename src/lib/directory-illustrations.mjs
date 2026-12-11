import illustrations from '../data/site/directory_illustrations.json' with { type: 'json' };

const motifs = {
  calculator: '<rect x="51" y="17" width="58" height="62" rx="8"/><rect x="60" y="25" width="40" height="14" rx="3"/><path d="M62 50h5m8 0h5m8 0h5M62 61h5m8 0h5m8 0h5M62 71h5m8 0h5m8 0h5"/><circle class="catalog-illustration__accent" cx="97" cy="67" r="3"/>',
  'photo-grid': '<rect x="38" y="25" width="38" height="38" rx="5"/><rect x="67" y="32" width="37" height="37" rx="5"/><rect x="56" y="44" width="38" height="37" rx="5"/><circle cx="82" cy="54" r="5"/><path d="m59 71 13-14 8 8 5-5 8 11"/><circle class="catalog-illustration__accent" cx="81" cy="54" r="2"/>',
  'image-frame': '<rect x="42" y="21" width="76" height="56" rx="6"/><circle cx="94" cy="38" r="6"/><path d="m48 68 24-24 14 13 10-9 16 20"/><path class="catalog-illustration__accent-stroke" d="M111 21h7v8"/>',
  sprout: '<path d="M79 77V49m0 13c-15 1-24-7-24-21 14-1 23 6 24 21Zm0-9c1-15 10-23 25-22 0 14-9 23-25 22Z"/><path d="M64 77h31"/><path class="catalog-illustration__accent" d="M87 44c4-8 10-11 17-11-1 7-5 12-13 15"/>',
  coins: '<ellipse cx="76" cy="31" rx="23" ry="8"/><path d="M53 31v27c0 5 10 9 23 9s23-4 23-9V31M53 44c0 5 10 9 23 9s23-4 23-9"/><path d="M88 46c12 0 20 4 20 9v13c0 5-8 8-18 8s-18-3-18-8v-2"/><path class="catalog-illustration__accent-stroke" d="M73 36v16"/>',
  radar: '<circle cx="79" cy="49" r="29"/><circle cx="79" cy="49" r="18"/><circle cx="79" cy="49" r="7"/><path d="M79 20v29l21-17M50 49h58M79 49l-15 21"/><circle class="catalog-illustration__accent" cx="100" cy="32" r="4"/>',
  nodes: '<path d="m58 34 22 13 23-13M80 47v27M58 34l3 32 19 8 24-32"/><circle cx="58" cy="34" r="7"/><circle cx="103" cy="34" r="7"/><circle cx="80" cy="47" r="7"/><circle cx="61" cy="66" r="7"/><circle class="catalog-illustration__accent" cx="103" cy="66" r="7"/>',
  diff: '<rect x="43" y="26" width="34" height="45" rx="5"/><rect x="82" y="26" width="34" height="45" rx="5"/><path d="M51 38h18m-18 9h13m-13 9h18m-18 9h11m20-27h18m-18 9h11m-11 9h18m-18 9h12"/><path class="catalog-illustration__accent-stroke" d="M87 62h12"/>',
  balance: '<path d="M80 23v48m-24 7h48M56 36h48M80 24l-5-7h10zM56 36 44 57h24L56 36Zm48 0L92 57h24l-12-21Z"/><path d="M46 57c1 6 7 9 10 9s9-3 10-9m26 0c1 6 7 9 10 9s9-3 10-9"/><circle class="catalog-illustration__accent" cx="80" cy="23" r="4"/>',
  ruler: '<rect x="37" y="35" width="86" height="28" rx="5"/><path d="M50 36v13m12-13v8m12-8v13m12-13v8m12-8v13m12-13v8"/><path class="catalog-illustration__accent-stroke" d="M43 56h14"/>',
  package: '<path d="m80 20 32 16v32L80 84 48 68V36l32-16Z"/><path d="m48 36 32 17 32-17M80 53v31m-16-40 32-17"/><path class="catalog-illustration__accent-stroke" d="M80 53v16"/>',
  circuit: '<rect x="48" y="25" width="64" height="51" rx="9"/><path d="M60 43h15l9-9h15m-38 25h13l9-10h17M64 25v-8m16 8v-8m16 8v-8m-32 59v8m16-8v8m16-8v8M48 41h-8m8 17h-8m80-17h-8m8 17h-8"/><circle class="catalog-illustration__accent" cx="97" cy="34" r="4"/>',
  pulse: '<path d="M37 53h19l9-20 15 38 12-27 9 9h22"/><circle class="catalog-illustration__accent" cx="101" cy="53" r="5"/>',
  branch: '<path d="M53 26v39a13 13 0 0 0 13 13h28M53 49h28a13 13 0 0 0 13-13V25"/><circle cx="53" cy="25" r="7"/><circle class="catalog-illustration__accent" cx="94" cy="25" r="7"/><circle cx="94" cy="78" r="7"/>',
  grid: '<rect x="48" y="23" width="64" height="53" rx="7"/><path d="M69 23v53m22-53v53M48 40h64m-64 18h64"/><rect class="catalog-illustration__accent" x="92" y="24" width="19" height="15" rx="3"/>',
  table: '<rect x="42" y="24" width="76" height="54" rx="6"/><path d="M42 40h76M42 56h76M68 40v38m25-38v38"/><path class="catalog-illustration__accent-stroke" d="M49 32h12"/>',
  link: '<path d="M68 56 59 65a13 13 0 0 1-18-18l15-15a13 13 0 0 1 18 0m18 12 9-9a13 13 0 0 1 18 18l-15 15a13 13 0 0 1-18 0M61 57l36-20"/><circle class="catalog-illustration__accent" cx="97" cy="37" r="4"/>',
  book: '<path d="M80 75c-11-8-24-9-37-5V26c14-4 26-2 37 6 11-8 23-10 37-6v44c-13-4-26-3-37 5Z"/><path d="M80 32v43m-26-36h15m-15 9h15m28-9h15m-15 9h15"/><circle class="catalog-illustration__accent" cx="80" cy="23" r="4"/>',
  gauge: '<path d="M49 67a32 32 0 1 1 62 0"/><path d="m80 57 17-18M57 58l-6-3m20-16-2-8m22 8 3-8m14 25 6-3"/><circle cx="80" cy="57" r="7"/><circle class="catalog-illustration__accent" cx="98" cy="39" r="3"/>',
  camera: '<path d="M44 36h16l7-10h27l7 10h15v39H44V36Z"/><circle cx="80" cy="55" r="15"/><circle cx="80" cy="55" r="8"/><circle class="catalog-illustration__accent" cx="108" cy="44" r="3"/>',
  calendar: '<rect x="48" y="26" width="64" height="51" rx="7"/><path d="M48 41h64M64 20v13m32-13v13M62 52h7m10 0h7m10 0h7M62 64h7m10 0h7m10 0h7"/><circle class="catalog-illustration__accent" cx="96" cy="64" r="3"/>',
  cloud: '<circle cx="63" cy="38" r="10"/><path d="M63 20v-6m0 48v-6m-18-18h-6m48 0h-6m-30-13-4-4m32 32-4-4"/><path d="M48 68h59a12 12 0 0 0 0-24h-3a21 21 0 0 0-41-3A14 14 0 0 0 48 68Z"/><circle class="catalog-illustration__accent" cx="99" cy="48" r="4"/>',
  sun: '<circle cx="80" cy="45" r="15"/><path d="M80 16v7m0 44v7M51 45h7m44 0h7M60 25l5 5m30 30 5 5m0-40-5 5m-30 30-5 5"/><path d="M42 78h76"/><circle class="catalog-illustration__accent" cx="80" cy="45" r="5"/>',
  museum: '<path d="m42 39 38-19 38 19H42Zm6 0v34m13-34v34m19-34v34m19-34v34m13-34v34M42 78h76"/><path class="catalog-illustration__accent-stroke" d="m72 28 8-4 8 4"/>',
  chart: '<path d="M42 76V25m0 51h78"/><rect x="53" y="53" width="12" height="23" rx="2"/><rect x="73" y="42" width="12" height="34" rx="2"/><rect class="catalog-illustration__accent" x="93" y="30" width="12" height="46" rx="2"/><path d="m51 46 24-16 16 5 22-17"/>',
  exchange: '<path d="M49 36h58l-11-11m11 11-11 11M111 62H53l11 11-11-11 11-11"/><circle cx="57" cy="36" r="17"/><circle cx="102" cy="62" r="17"/><path class="catalog-illustration__accent-stroke" d="M57 29v14m-5-10h8m-8 5h8m42 17h8m-8 8h8"/>',
  'search-book': '<path d="M54 30h38v45H54zM62 39h21m-21 9h17"/><circle cx="91" cy="60" r="15"/><path d="m102 71 10 10"/><circle class="catalog-illustration__accent" cx="91" cy="60" r="5"/>',
  compare: '<path d="M80 22v52M50 33h60M80 22l-5-7h10l-5 7ZM55 33 42 55h26L55 33Zm50 0L92 55h26l-13-22Z"/><path d="M43 55c2 8 8 11 12 11s10-3 12-11m25 0c2 8 8 11 13 11s10-3 12-11M60 79h40"/><circle class="catalog-illustration__accent" cx="80" cy="22" r="4"/>',
  books: '<path d="M46 27h51v48H46zM63 20h51v48H63z"/><path d="M72 31h32m-32 9h32m-32 9h22M54 35h15m-15 9h15m-15 9h12"/><path class="catalog-illustration__accent-stroke" d="M99 25v38"/>',
  trend: '<path d="M43 76V23m0 53h76M53 63l17-17 14 8 27-30"/><circle cx="53" cy="63" r="4"/><circle cx="70" cy="46" r="4"/><circle cx="84" cy="54" r="4"/><circle class="catalog-illustration__accent" cx="111" cy="24" r="5"/>',
  badge: '<path d="M80 20 96 27l17 1 1 18 7 15-13 11-8 16-20-3-20 3-8-17-14-11 8-16-1-18 18-1 17-7Z"/><path d="m67 52 9 9 19-21"/><circle class="catalog-illustration__accent" cx="80" cy="21" r="4"/>',
  plug: '<path d="M64 27v17m32-17v17M57 44h46v8a23 23 0 0 1-23 23v9m-17-40V30h38v14"/><path d="M75 84h10"/><circle class="catalog-illustration__accent" cx="80" cy="60" r="4"/>',
  plane: '<path d="m80 20 9 26 31 17-2 7-31-8-3 17 10 7v5l-14-4-14 4v-5l10-7-3-17-31 8-2-7 31-17 9-26Z"/><circle class="catalog-illustration__accent" cx="80" cy="29" r="3"/>',
  scan: '<path d="M48 23h23m18 0h23v20m0 16v19H89m-18 0H48V58m0-17V23"/><path d="M57 48h47m-47 9h36m-36 9h27"/><path class="catalog-illustration__accent-stroke" d="M51 44h39"/>',
  crop: '<path d="M51 35V23h13m32 0h13v13M51 61v13h13m32 0h13V61M59 23v40a9 9 0 0 0 9 9h40"/><circle class="catalog-illustration__accent" cx="107" cy="68" r="4"/>',
  'sound-wave': '<path d="M42 47h12l9-13 12 30 11-39 13 50 11-28h10"/><circle class="catalog-illustration__accent" cx="98" cy="75" r="4"/>',
  merge: '<path d="M49 27h29l12 12v30H49zM78 27v14h12M67 69v12h40V50"/><path d="M57 50h19m-19 8h13m21-4h15m-15 8h12"/><path class="catalog-illustration__accent-stroke" d="m92 39 8 8"/>',
  blinds: '<path d="M54 22v56m52-56v56M54 33h52M54 44h52M54 55h52M54 66h52"/><path d="M80 14v8m0 56v8"/><circle class="catalog-illustration__accent" cx="80" cy="44" r="4"/>',
  pen: '<path d="m50 65 7-22 33-33 17 17-33 33-22 7Zm7-22 17 17m-10-7 18-18m-9 9 17-17"/><path class="catalog-illustration__accent-stroke" d="m50 65 22-7"/>',
  'image-check': '<rect x="43" y="25" width="64" height="47" rx="6"/><circle cx="91" cy="39" r="5"/><path d="m48 65 18-18 11 10 9-8 18 16"/><circle cx="111" cy="66" r="17" fill="var(--bg-surface)"/><path d="m103 66 6 6 11-13"/><path class="catalog-illustration__accent-stroke" d="m103 66 6 6"/>',
  monitor: '<rect x="39" y="22" width="82" height="50" rx="6"/><path d="M80 72v12m-18 0h36"/><circle cx="57" cy="42" r="7"/><path d="M71 38h37m-37 10h29m-29 10h34"/><circle class="catalog-illustration__accent" cx="57" cy="58" r="3"/>',
  video: '<rect x="42" y="27" width="70" height="48" rx="7"/><path d="m112 42 15-9v36l-15-9"/><path d="m72 39 20 12-20 12V39Z"/><circle class="catalog-illustration__accent" cx="51" cy="35" r="3"/>',
  archive: '<path d="M43 31h74v48H43zM39 22h82v12H39zM63 43h34v11H63z"/><path d="M54 65h52"/><circle class="catalog-illustration__accent" cx="80" cy="49" r="3"/>',
  castle: '<path d="M43 78V30l12 9V26l17 12V22l16 16V26l17 13V30l12-8v56H43Z"/><path d="M54 50h10v12H54zm42 0h10v12H96zM73 78V59h14v19"/><path class="catalog-illustration__accent" d="M76 44h8v5h-8z"/>',
  courtyard: '<path d="M42 76V46l17-18 21-9 21 9 17 18v30H42Z"/><path d="M53 76V49a27 27 0 0 1 54 0v27M66 76V49a14 14 0 0 1 28 0v27M42 76h76"/><circle class="catalog-illustration__accent" cx="80" cy="54" r="4"/>',
  candles: '<path d="M43 77V29m0 48h75M43 61h75"/><path d="M55 65V52h12v13m7 0V38h12v27m7 0V48h12v17m7 0V28h12v37"/><path class="catalog-illustration__accent" d="M94 35v-8l6-6 6 6v8"/>',
  masks: '<path d="M48 34q14-10 29 0v17q-14 20-29 0V34Zm35 0q15-10 29 0v17Q97 71 83 51V34Z"/><circle cx="60" cy="43" r="3"/><circle cx="70" cy="43" r="3"/><circle cx="95" cy="43" r="3"/><circle cx="105" cy="43" r="3"/><path class="catalog-illustration__accent-stroke" d="M59 54q6 4 12 0m23 0q6 4 12 0"/>',
  dial: '<circle cx="80" cy="50" r="30"/><circle cx="80" cy="50" r="5"/><path d="M80 21v8m29 21h-8m-21 29v-8M51 50h8m5-20 6 7m28-7-6 7m6 34-6-7m-28 7 6-7"/><path class="catalog-illustration__accent-stroke" d="m80 50 17-17"/><circle class="catalog-illustration__accent" cx="80" cy="50" r="3"/>',
  horizon: '<path d="M40 62q20-24 40 0 20-24 40 0M42 62h76M47 73h66m-56 9h46"/><circle cx="80" cy="39" r="14"/><path d="M80 18v-6m-21 13-4-4m50 4 4-4"/><path class="catalog-illustration__accent" d="M80 25a14 14 0 0 1 14 14H80z"/>',
  domino: '<g transform="rotate(-28 54 53)"><rect x="43" y="29" width="22" height="44" rx="5"/><path d="M43 51h22"/><circle cx="50" cy="42" r="2"/><circle cx="58" cy="62" r="2"/></g><g transform="rotate(-9 79 51)"><rect x="68" y="25" width="22" height="44" rx="5"/><path d="M68 47h22"/><circle cx="75" cy="37" r="2"/><circle cx="83" cy="58" r="2"/></g><g transform="rotate(16 104 48)"><rect class="catalog-illustration__accent" x="93" y="22" width="22" height="44" rx="5"/><path d="M93 44h22"/><circle cx="100" cy="34" r="2"/><circle cx="108" cy="55" r="2"/></g>',
  waypoint: '<path d="M42 73h76M51 73V47l13-12 13 12v26M83 73V36l16-15 16 15v37M59 55h10m21-3h16"/><circle class="catalog-illustration__accent" cx="99" cy="35" r="5"/>',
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
