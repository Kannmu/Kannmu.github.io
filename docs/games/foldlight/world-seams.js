import { SIZE, K, MIN_Y, MAX_Y, coordinates, index, bit, opposite, oppositeFace, isEdge, isEnclosed,
  hashAt, DX, DZ, adjacent } from './world-grid.js';
import { coreState, horizontalStrip, stratumLevel, stripIndex } from './world-stratum.js';
import { coreSite, corePoint, coreDirection, inSkyFootprint, skyAt } from './world-sky.js';
import { AIR, EARTH, MASONRY, ARCH, H, microState, socketLabel, ornamentCorners } from './world-grammar.js';
import { solveSkyPlate } from './world-strip.js';

const LAST = SIZE - 1;
const gate = new Map();
function entrance(kind, ports, profile) {
  const key = `${kind}/${ports}/${profile ?? 0}`;
  if (!gate.has(key)) gate.set(key, microState({ kind, ports, typed: profile ? ports : 0,
    frontage: profile, abut: kind === K.deck,
    form: kind === K.gallery ? 'ashlar' : kind === K.deck ? 'stone' : undefined }));
  return gate.get(key);
}
const cores = new Map();

export function districtContact(word, cx, cz, cy) {
  if (cy > 1) return () => AIR;
  const docks = new Map(), site = coreSite(word, cx, cz), sky = skyAt(word, cx, cz);
  const skyPiers = sky && cy >= 0 ? solveSkyPlate(word, cx, cz, site.orientation) : null;
  const [approachX, approachZ] = site ? corePoint(site.orientation, 2, 1) : [-1, -1];
  const level = stratumLevel(word, cy);
  const dockPorts = site ? bit(opposite(site.dir)) | bit(coreDirection(site.orientation, 2)) : 0;
  for (let d = 0; d < 4; d++) for (const socket of horizontalStrip(word, cx, cz, cy, d)) {
    const { lane, y, kind, profile, tangent, flow, form } = socket;
    const i = stripIndex(lane, y, d), axis = d & 1;
    if (flow) {
      const outgoing = (d === 1 || d === 2) === (flow > 0);
      const dir = outgoing ? d : opposite(d), h = [0, 0, 0, 0];
      h[dir] = H.WATER_OUT;
      h[opposite(dir)] = H.WATER_IN;
      docks.set(i, microState({ kind, form: 'conduit', dir, h }));
    } else if (kind === K.solid) docks.set(i, MASONRY);
    else if (kind === K.roof) docks.set(i, microState({ kind, form }));
    else {
      let ports = bit(d) | bit(opposite(d));
      if (tangent) ports |= bit(axis ? tangent > 0 ? 2 : 0 : tangent > 0 ? 1 : 3);
      docks.set(i, entrance(kind, ports, profile));
    }
  }
  return i => {
    if (i < 0) return null;
    const { x, y, z } = coordinates[i];
    if (site && x === site.x && z === site.z) {
      const core = coreState(site, sky, level, cy, y);
      if (core) {
        const flags = 4 * core.dir + Number(Boolean(core.ports)) + 2 * Number(core.cap);
        if (!cores.has(flags)) cores.set(flags, microState(core));
        return cores.get(flags);
      }
    }
    const approach = x === approachX && z === approachZ;
    if (approach && y === level && sky && cy >= 0) {
      let ports = dockPorts;
      for (let d = 0; d < 4; d++) if (docks.get(adjacent(i, d))?.ports & bit(opposite(d))) ports |= bit(d);
      return entrance(cy === 1 ? K.deck : K.gallery, ports, ARCH);
    }
    if (docks.has(i)) return docks.get(i);
    if (cy === 1 && !sky) return AIR;
    if (skyPiers?.has(z * SIZE + x) && (cy === 0 && y === MAX_Y || cy === 1 && y === MIN_Y)) return MASONRY;
    if (sky && approach && cy === 0 && y >= 1) return MASONRY;
    if (y === MAX_Y || y === MIN_Y) return cy < 0 || cy === 0 && y < 0 ? EARTH : AIR;
    if (!isEdge(x, z)) return null;
    return cy < 0 || cy === 0 && y < 0 ? EARTH : AIR;
  };
}

export const districtWordAt = (word, cx, cz, cy) => hashAt(hashAt(word, cy, 0, 0x7db92ddb), cx, cz, 0x5128d66b);
export const boundaryStyleAt = (word, cx, cz, cy) => hashAt(word, cx, cz, 0x754af7b9 ^ Math.imul(cy, 23419)) & 3;
const protectedFloor = k => k === K.room || k === K.gallery || k === K.tower || k === K.core;
const opaque = state => state && state.kind !== K.air;

export function describeCell(state, i, { word, cx, cz, cy, style, states, openSky }) {
  const { x, y, z } = coordinates[i];
  const { kind, ports, dir, typed, frontage, form, cap, lintel, part, feature, hidden, waterUp, waterDown } = state;
  const appearance = hashAt(word, x, z, y * 137 + kind * 53);
  const rails = kind === K.stair || kind === K.landing ? 15 & ~bit(dir) & ~bit(opposite(dir)) :
    [K.bridge, K.street, K.court, K.terrace, K.deck].includes(kind) ? 15 & ~ports : 0;
  const cell = { x, y, z, kind: Object.keys(K)[kind], dir, ports, rails, variant: appearance & 3, style,
    sockets: [0, 1, 2, 3, 4, 5].map(d => socketLabel(state, d)) };
  const corners = ornamentCorners(kind, appearance >>> 11);
  if (corners !== undefined) cell.corners = corners;
  if (typed & ports) { cell.typed = typed & ports; cell.frontage = frontage; }
  if (form) cell.form = form;
  if (state.shape) cell.shape = state.shape;
  if (feature) cell.feature = feature;
  if (cap || isEnclosed(kind) || cy < 0 && !part && ![K.air, K.solid, K.core, K.stair, K.landing, K.deck].includes(kind)) cell.cap = true;
  if (lintel) cell.lintel = true;
  if (hidden) cell.hidden = true;
  if (waterUp) cell.waterUp = true;
  if (waterDown) cell.waterDown = true;
  if (kind === K.canal) cell.water = state.h.reduce((mask, h, d) => mask | (h === H.WATER_IN || h === H.WATER_OUT ? bit(d) : 0), 0);
  if (state.span !== undefined) cell.span = state.span;
  if (part) {
    const [dx, dy, dz] = part;
    cell.compound = { kind: 'atrium', x: x - dx, y: y - dy, z: z - dz, dx, dy, dz };
  }
  if (openSky && !cell.cap && kind !== K.solid) cell.openSky = true;
  if (isEnclosed(kind)) {
    if (cy === 0 && y >= 0 || cy > 0) {
      let window = 0;
      for (let d = 0; d < 4; d++) if (!(ports & bit(d))) {
        const other = states(adjacent(i, d));
        if (!other || !protectedFloor(other.kind) && other.kind !== K.solid) window |= bit(d);
      }
      if (window) cell.window = window;
    }
    if (appearance >>> 28 < (cy < 0 || y < 0 ? 9 : 6)) cell.lamp = .61 + ((appearance >>> 24) & 7) * .045;
  }
  return cell;
}

// A boundary descriptor may depend on fixed contacts or on its own column,
// never on unknown inboard choices. At a cross-band sky footprint only the
// open columns outside that footprint are declared direct sources.
export function seesSky(stateAt, cy, skyline, i) {
  if (cy < 0) return false;
  const { x, y, z } = coordinates[i];
  if (cy === 0 && inSkyFootprint(skyline, x, z)) return false;
  for (let h = y + 1; h <= MAX_Y; h++) if (opaque(stateAt(index(x, h, z)))) return false;
  return true;
}

const faceIDs = Array.from({ length: 6 }, (_, d) => coordinates.flatMap(({ x, y, z }, i) =>
  (d === 0 ? !z : d === 1 ? x === LAST : d === 2 ? z === LAST : d === 3 ? !x :
    d === 4 ? y === MAX_Y : y === MIN_Y) ? [i] : []));

export function boundaries(word, cx, cz, cy, describeOwn, inspect) {
  const halo = [], faces = faceIDs.map(ids => ids.map(describeOwn));
  for (let d = 0; d < 6; d++) {
    const dx = DX[d] ?? 0, dz = DZ[d] ?? 0, dy = d === 4 ? 1 : d === 5 ? -1 : 0;
    const nx = cx + dx, nz = cz + dz, ny = cy + dy;
    const known = districtContact(word, nx, nz, ny);
    const contactWord = districtWordAt(word, nx, nz, ny), style = boundaryStyleAt(word, nx, nz, ny);
    const skyline = ny === 0 && skyAt(word, nx, nz) ? coreSite(word, nx, nz) : null;
    const remoteIDs = faceIDs[oppositeFace[d]];
    for (let n = 0; n < remoteIDs.length; n++) {
      const i = remoteIDs[n], state = known(i);
      inspect?.(faceIDs[d][n], d, state);
      const cell = describeCell(state, i, { word: contactWord, cx: nx, cz: nz, cy: ny, style,
        states: j => j < 0 ? null : known(j), openSky: seesSky(known, ny, skyline, i) });
      cell.x = d === 1 ? SIZE : d === 3 ? -1 : cell.x;
      cell.z = d === 2 ? SIZE : d === 0 ? -1 : cell.z;
      cell.y = d === 4 ? MAX_Y + 1 : d === 5 ? MIN_Y - 1 : cell.y;
      if (ny > 1) cell.sockets[5] = 'sky';
      halo.push(cell);
    }
  }
  return { faces, halo };
}
