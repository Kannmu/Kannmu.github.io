import { BAND_HEIGHT, LEVEL, VISTA_FAR, WIDTH, bandAt, bandBase, coord } from './grid.js';

const SECTOR = WIDTH / 12, HEADING = Math.PI / 4;
const BODY_MARGIN = .32, VERTICAL_PREFETCH = 6.6;
const previewCount = coarse => coarse ? 39 : 51;
const capacities = coarse => {
  const memory = Number(globalThis.navigator?.deviceMemory) || 8;
  const tier = memory <= 2 ? 0 : memory <= 4 ? 1 : 2;
  const maxRange = coarse ? VISTA_FAR.coarse : VISTA_FAR.desktop;
  return {
    chunks: (coarse ? [28, 34, 40] : [32, 42, 52])[tier],
    detail: (coarse ? [7, 8, 9] : [7, 9, 11])[tier],
    vista: (coarse ? [68, 80, 94] : [88, 104, 126])[tier],
    far: Math.round(maxRange * [.79, .9, 1][tier]),
  };
};
const outlineRadius = coarse => WIDTH * (coarse ? 2.2 : 2.65);
const nearCount = coarse => coarse ? 5 : 7;
const activeRange = ({ extended, cy, surfaceBand }, budget) =>
  extended && cy >= surfaceBand ? budget.far : 0;
const gapTo = (x, z, left, top) => Math.hypot(Math.max(0, left - x, x - left - WIDTH),
  Math.max(0, top - z, z - top - WIDTH));
const riseTo = (y, cy) => Math.max(0, bandBase(cy) - y, y - bandBase(cy) - BAND_HEIGHT);
const compareJobs = (a, b) => a.distance - b.distance || a.cz - b.cz || a.cx - b.cx || a.cy - b.cy;

function sampleFocus(x, z, { y, vx = 0, vy = 0, vz = 0, yaw = 0, topBand = 0, surfaceBand = topBand,
    falling = false, extended = false }) {
  const speed = Math.hypot(vx, vz);
  const lead = Math.min(WIDTH * .92, speed * 2.6);
  const sx = Math.floor(x / SECTOR), sz = Math.floor(z / SECTOR);
  const dx = lead > 0 ? Math.round((vx / speed) * lead / SECTOR) : 0;
  const dz = lead > 0 ? Math.round((vz / speed) * lead / SECTOR) : 0;
  const heading = Math.round(yaw / HEADING);
  const threeD = Number.isFinite(y), sy = threeD ? Math.floor(y / LEVEL) : 0;
  const dy = threeD ? Math.round(Math.max(-BAND_HEIGHT, Math.min(BAND_HEIGHT, vy * 2.6)) / LEVEL) : 0;
  const cy = threeD ? Math.min(topBand, bandAt(y + .0001)) : 0;
  const cx0 = Math.floor((x - BODY_MARGIN) / WIDTH), cx1 = Math.floor((x + BODY_MARGIN) / WIDTH);
  const cz0 = Math.floor((z - BODY_MARGIN) / WIDTH), cz1 = Math.floor((z + BODY_MARGIN) / WIDTH);
  // Collision reserve only spans the actual join. A falling body gets an
  // earlier candidate via its velocity, without requiring three bands at once.
  const cy0 = threeD ? Math.min(topBand, bandAt(y - VERTICAL_PREFETCH)) : cy;
  const cy1 = threeD ? Math.min(topBand, bandAt(y + VERTICAL_PREFETCH)) : cy;
  const landingBand = falling ? Math.min(topBand, bandAt(y + dy * LEVEL)) : cy;
  return { key: `${sx},${sz},${sy},${cy},${dx},${dz},${dy},${heading},${cx0},${cx1},${cz0},${cz1},${cy0},${cy1},${landingBand},${threeD},${topBand},${surfaceBand},${extended}`,
    x: (sx + .5) * SECTOR, y: threeD ? (sy + .5) * LEVEL : 0, z: (sz + .5) * SECTOR,
    dx: dx * SECTOR, dy: dy * LEVEL, dz: dz * SECTOR, yaw: heading * HEADING, cy, threeD, topBand, surfaceBand, extended,
    cx0, cx1, cz0, cz1, cy0, cy1, landingBand };
}

function planJobs({ x, y, z, dx, dy, dz, yaw, cy, threeD, topBand, surfaceBand, cx0, cx1, cz0, cz1, cy0, cy1, landingBand },
    coarse, previous, range, capacity, profile) {
  const cx = Math.floor(x / WIDTH), cz = Math.floor(z / WIDTH);
  const maxGap = outlineRadius(coarse);
  const enter = WIDTH * (profile?.detailRadius ?? (coarse ? .43 : .56)), leave = enter + WIDTH * .27;
  const near = profile?.nearCount ?? nearCount(coarse);
  const forwardX = -Math.sin(yaw), forwardZ = -Math.cos(yaw);
  const jobs = [];
  let requiredCount = 0;
  const span = threeD ? 3 : 0;
  for (let iy = cy - span; iy <= Math.min(topBand, cy + span); iy++) {
    const vertical = riseTo(y, iy);
    // Only the sky-facing band needs a long horizon. Preserve nearby tunnels
    // and all body-overlapping chunks before spending memory on the vista.
    const reach = range && iy === surfaceBand ? range + SECTOR * 2 :
      range && iy > surfaceBand ? range :
      iy >= surfaceBand || iy === cy ? maxGap :
      WIDTH * (range && cy >= surfaceBand ? (y >= 0 ? .8 : 1.16) : coarse ? 1.37 : 1.72);
    if (vertical > reach * .57 && !(iy >= cy0 && iy <= cy1)) continue;
    const x0 = Math.floor((x - reach) / WIDTH), x1 = Math.floor((x + reach) / WIDTH);
    const z0 = Math.floor((z - reach) / WIDTH), z1 = Math.floor((z + reach) / WIDTH);
    for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) {
      const left = ix * WIDTH, top = iz * WIDTH, key = coord(ix, iz, iy);
      const horizontal = gapTo(x, z, left, top);
      const gap = Math.hypot(horizontal, vertical * 1.7);
      const center = ix === cx && iz === cz && iy === cy;
      const required = iy >= cy0 && iy <= cy1 && ix >= cx0 && ix <= cx1 && iz >= cz0 && iz <= cz1;
      if (!required && gap > reach) continue;
      if (!required && !center && profile?.present && !profile.present(ix, iz, iy)) continue;
      const approach = Math.min(gap,
        Math.hypot(gapTo(x + dx * .5, z + dz * .5, left, top), riseTo(y + dy * .5, iy) * 1.7),
        Math.hypot(gapTo(x + dx, z + dz, left, top), riseTo(y + dy, iy) * 1.7));
      const soon = Math.hypot(gapTo(x + dx * .4, z + dz * .4, left, top), riseTo(y + dy * .4, iy) * 1.7);
      const u = left + WIDTH / 2 - x, v = top + WIDTH / 2 - z;
      const landing = ix === cx && iz === cz && iy !== cy &&
        (iy === landingBand || vertical < VERTICAL_PREFETCH || riseTo(y + dy * .45, iy) < 3.2);
      const urgent = required || center || landing || (iy === cy && Math.min(gap, soon) < WIDTH * .18);
      const distance = gap * .57 + approach * .43 + .06 * Math.hypot(u, v) - .08 * (u * forwardX + v * forwardZ) +
        Math.abs(iy - cy) * 7 - (landing ? WIDTH * .32 : 0);
      const retained = previous?.get(key)?.detail && gap < leave && (iy === cy || vertical < 13);
      const inDetailRange = required || center || landing || iy === cy && (gap < enter || approach < WIDTH * .28) || retained;
      const detailRank = (center ? -1e3 : required ? -500 : landing ? -WIDTH * 1.6 : urgent ? -WIDTH : 0) +
        gap * .45 + approach * .55 - (retained ? WIDTH * .25 : 0);
      requiredCount += Number(required);
      const skyline = Boolean(range && iy >= surfaceBand && gap > WIDTH * (previous?.get(key)?.skyline ? 1.94 : 2.26));
      jobs.push({ key, cx: ix, cz: iz, cy: iy, distance: center ? -1e3 : required ? -500 + distance : distance,
        urgent, inDetailRange, detailRank, detail: false, skyline });
    }
  }
  const detail = jobs.filter(job => job.inDetailRange).sort((a, b) => a.detailRank - b.detailRank || compareJobs(a, b));
  for (const job of detail.slice(0, Math.max(near, requiredCount))) {
    job.detail = true;
    job.skyline = false;
  }
  if (jobs.length > capacity) jobs.sort((a, b) => Number(b.detail) - Number(a.detail) || compareJobs(a, b)).length = capacity;
  return jobs.sort(compareJobs);
}

export function districtJobs(x, z, coarse, motion = {}, previous) {
  const sample = sampleFocus(x, z, motion), budget = capacities(coarse);
  const range = activeRange(sample, budget);
  return planJobs(sample, coarse, previous, range, range ? budget.vista - 1 : previewCount(coarse));
}
