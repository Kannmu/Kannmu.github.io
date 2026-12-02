import { K, MIN_Y, MAX_Y, SIZE, coordinates, adjacent, bit, isEnclosed, fieldAt, hashAt, DOWN } from './world-grid.js';
import { H, Z, MODE, AIR, EARTH, MASONRY, STAIRS, SPANS, ATRIA, WATER, OFFSETS, flatStates, microState, ROOFS, ARCH } from './world-grammar.js';
import { stratumLevel } from './world-stratum.js';
import { inSkyFootprint } from './world-sky.js';
import { WALK, circulation } from './world-connect.js';

const street = flatStates(K.street, H.STREET, undefined, 2.4);
const court = flatStates(K.court, H.STREET, undefined, 3.8);
const upper = flatStates(K.terrace, H.STREET, undefined, .65, { abut: true });
const galleries = flatStates(K.gallery, H.ARCH, 'ashlar', .67, { abut: true });
const buried = flatStates(K.gallery, H.ARCH, 'ribbed', .90);
const rooms = flatStates(K.room, H.ARCH, 'chamber', .46);
const decks = flatStates(K.deck, H.ARCH, 'stone', .85, { abut: true });
const roofs = ROOFS.map(([form, weight]) => microState({ kind: K.roof, form, weight: weight * .44 }));
const canopy = microState({ kind: K.canopy, form: 'gable', down: Z.LOAD, weight: .95 });
const skyDecks = decks.map(state => microState({ ...state, weight: state.weight * 2 }));
const features = {
  fountain: court.map(state => microState({ ...state, feature: 'fountain', weight: state.weight * .09 })),
  basin: [microState({ kind: K.canal, form: 'pool', feature: 'basin', weight: .27 })],
  vault: galleries.map(state => microState({ ...state, feature: 'vault', weight: state.weight * .09 })),
  belfry: flatStates(K.tower, H.ARCH, 'chamber', .12, { feature: 'belfry', abut: true }),
};

const classes = {
  earth: [EARTH], sky: [AIR], below: [EARTH, ...buried, ...rooms], main: [EARTH, ...buried, ...galleries, ...rooms],
  grade: [AIR, MASONRY, ...street, ...court, ...galleries, ...rooms],
  upper: [AIR, MASONRY, ...upper, ...galleries, ...rooms, ...roofs],
  crest: [AIR, MASONRY, ...roofs],
  skyFloor: [AIR, ...skyDecks, ...SPANS.filter(state => state.kind === K.deck), ...OFFSETS],
  skyTop: [AIR, canopy, ...decks],
};
const listCache = new Map(), fixedCache = new Map();
const fixed = state => {
  if (!fixedCache.has(state)) fixedCache.set(state, [state]);
  return fixedCache.get(state);
};

export const verticalMode = (cy, lowerY) => cy < 0 || cy === 0 && lowerY < -1 ? MODE.ROCK :
  cy === 0 && lowerY === -1 ? MODE.GRADE : MODE.STACK;

export function microDomains({ word, seedWord, cx, cz, cy, contact, biases, biasAt, landmark, skyAbove, skySite }) {
  const floor = stratumLevel(seedWord, cy);
  const candidates = [], stairs = [], water = [], atria = [], canopies = [], spans = [], alleys = [];
  let root = -1;
  const slots = coordinates.map(({ x, y, z }, i) => {
    const pin = contact(i);
    if (pin) {
      if (pin.flags & WALK && (root < 0 || pin.kind === K.core)) root = i;
      return fixed(pin);
    }
    let base, layers = 0;
    if (cy === 1) {
      base = inSkyFootprint(skySite, x, z) && y === floor ? 'skyFloor' :
        inSkyFootprint(skySite, x, z) && y === floor + 1 ? 'skyTop' : 'sky';
      if (base === 'skyTop') canopies.push(i);
      if (base === 'skyFloor') { spans.push(i); alleys.push(i); }
    } else if (cy < 0) {
      base = y === floor ? 'main' : 'below';
      if (y < MAX_Y - 1) { layers |= 1; stairs.push(i); }
      if (y > MIN_Y + 1) layers |= 2;
      if (y < MAX_Y - 1) { layers |= 16; atria.push(i); }
      if (y > MIN_Y + 1) layers |= 32;
    } else {
      base = y === -1 ? 'below' : y === 0 ? 'grade' : y < 3 ? 'upper' : 'crest';
      if (y >= -1 && y <= 1) { layers |= 1; if (y === 0) stairs.push(i); }
      if (y >= 0 && y <= 2) layers |= 2;
      if (y >= 0 && y <= 2) { layers |= 4; if (!y) water.push(i); }
      if (y === 1) { layers |= 8 | 64; spans.push(i); alleys.push(i); }
      if (y === -1 || y === 0) { layers |= 16; atria.push(i); }
      if (y === 0 || y === 1) layers |= 32;
    }
    let role = '';
    if (landmark?.owner && x >= 2 && x <= 6 && z >= 2 && z <= 6 &&
      (landmark.role === 'belfry' ? y === 1 || y === 2 : landmark.role === 'vault' ? y === floor : y === 0)) {
      role = landmark.role;
      candidates.push(i);
    }
    const edge = Number(x === 1) | Number(x === SIZE - 2) << 1 | Number(z === 1) << 2 | Number(z === SIZE - 2) << 3;
    const key = `${base}/${layers}/${layers & 48 ? edge : 0}/${role}`;
    if (!listCache.has(key)) {
      const validPart = ([dx, , dz]) => !(dx && edge & 1 || !dx && edge & 2 || dz && edge & 4 || !dz && edge & 8);
      const states = [...classes[base]];
      if (layers & 1) states.push(...STAIRS.filter(state => state.kind === K.stair));
      if (layers & 2) states.push(...STAIRS.filter(state => state.kind === K.landing));
      if (layers & 4) states.push(...WATER);
      if (layers & 8) states.push(...SPANS.filter(state => state.kind === K.bridge));
      if (layers & 64) states.push(...OFFSETS);
      if (layers & 48) states.push(...ATRIA.filter(state => layers & (state.part[1] ? 32 : 16) && validPart(state.part)));
      if (role) states.push(...features[role]);
      listCache.set(key, states);
    }
    return listCache.get(key);
  });
  const globals = [];
  const atriumStory = cy === 0 && hashAt(word, cx, cz, 0x7b00df81) / 0x100000000 < .22 * biases.green;
  const buriedAtrium = cy < 0 && fieldAt(seedWord, cx + cy * .16, cz - cy * .12, 4, 0x41865ffa) > .53;
  const waterStory = cy === 0 && !skyAbove && !atriumStory && !landmark?.owner &&
    hashAt(word, cx, cz, 0x7b00df82) / 0x100000000 < .22 * biases.wet;
  const isAnchor = state => state.part && !state.part[0] && !state.part[2] && state.kind === K.court;
  if (atriumStory) globals.push({ min: 1, max: 2, candidates: atria, match: isAnchor });
  if (waterStory) globals.push({ min: 1, max: 2, candidates: water, match: state => Boolean(state.waterUp) });
  if (landmark?.owner && candidates.length) globals.push({ min: 1, max: 1, candidates, match: state => state.feature === landmark.role });
  if (root >= 0 && cy <= 0) globals.push({ min: 1, max: 10, candidates: stairs, match: state => state.kind === K.stair });
  if (cy === 1 && canopies.length && root >= 0) globals.push({ min: 1, max: 3, candidates: canopies, match: state => state.kind === K.canopy });
  const score = coordinates.map(({ x, y, z }) => ({ y, local: biasAt?.(x, z) ?? biases,
    field: fieldAt(word, cx * SIZE + x, cz * SIZE + z, 4, 0x174f0248),
    n: hashAt(word, x, z, y ^ 0x24f187ed) / 0x100000000 }));
  const weight = (state, i) => {
    const { kind, weight, part } = state, { y, field, n, local: biases } = score[i];
    const density = .58 + biases.density * 1.2;
    if (cy === 1) return weight * (kind === K.air ? 1.3 : .65 + biases.suspended);
    if (cy < 0) {
      const depth = Math.abs(y - floor);
      if (part) return weight * (buriedAtrium ? 2.8 : .9) / (1 + depth * .7);
      if (state.hidden) return weight * (.74 + depth * depth * 1.15 + field * .35);
      return weight * (kind === K.stair || kind === K.landing ? 1.2 : 1) / (1 + depth * .18);
    }
    if (kind === K.air || state.hidden) {
      if (part) return weight;
      return weight * (y > 0 ? 2.5 + (y - biases.height * 2) * 2.4 :
        y === 0 ? .50 + 1.2 * field : 3.2);
    }
    if (kind === K.canal) return weight * (.35 + biases.wet * 2.3) * (waterStory ? 2.7 : 1);
    if (part) return weight * (atriumStory ? 2.3 : 1.15) * (y < 0 ? .9 + .55 * biases.green : 1);
    if (kind === K.bridge) return weight * (.45 + biases.suspended * 2.2);
    if (kind === K.court) return weight * (.6 + biases.green * 1.45);
    if (kind === K.solid || isEnclosed(kind)) return weight * density * (.61 + field * .83 + biases.masonry * .48);
    return weight * (.86 + n * .28) * density;
  };
  const bias = (state, i, wave) => {
    if (!(state.flags & WALK)) return 1;
    if (wave.certain(i) & WALK) return 1;
    for (let d = 0; d < 6; d++) if (state.flags & bit(d)) {
      const j = adjacent(i, d);
      if (j >= 0 && wave.certain(j) & WALK) return .85;
    }
    return .28;
  };
  const propagate = circulation(root);
  return { slots, globals, weight, bias, propagate, root, floor, candidates,
    relation: (i, d, j) => d < 4 ? MODE.STACK : verticalMode(cy, coordinates[d === DOWN ? j : i].y),
    audit: { water, atria, canopies, spans, alleys } };
}
