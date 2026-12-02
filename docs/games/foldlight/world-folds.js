import { K, bit, opposite } from './world-grid.js';

export const turns = (prototype, make, mirror = false) => {
  const states = new Map();
  for (let turn = 0; turn < 4; turn++) for (let hand = 0; hand <= Number(mirror); hand++) {
    const rotate = d => (turn + (hand ? -d : d)) & 3;
    const mask = bits => [0, 1, 2, 3].reduce((r, d) => r | (bits & bit(d) ? bit(rotate(d)) : 0), 0);
    const state = make(prototype, rotate, mask, hand);
    const key = [state.kind, state.form, state.ports, state.dir, state.h].join('|');
    if (!states.has(key)) states.set(key, state);
  }
  return [...states.values()];
};

// Four base/roof tags each carry the offset to the north-west floor anchor.
export function atriumParts(make, link) {
  const out = [];
  for (const dy of [0, 1]) for (const dz of [0, 1]) for (const dx of [0, 1]) {
    const mask = bit(dx ? 3 : 1) | bit(dz ? 0 : 2);
    const h = [0, 1, 2, 3].map(d => !(mask & bit(d)) ? 0 :
      link + (dy * 4 + dz * 2 + dx) * 4 + d);
    for (let extra = 0; ; extra = (extra - (mask ^ 15)) & (mask ^ 15)) {
      out.push(make({ kind: dy ? K.air : K.court, ports: dy ? 0 : mask | extra,
        form: 'atrium', part: [dx, dy, dz], h, weight: dy ? 1 : .16 }));
      if (dy || extra === (mask ^ 15)) break;
    }
  }
  return out;
}

export function stairParts(make) {
  return ['straight', 'spiral'].flatMap(form => [0, 1, 2, 3].flatMap(dir => [
    make({ kind: K.stair, dir, ports: bit(opposite(dir)), form, weight: form === 'spiral' ? .38 : .68 }),
    make({ kind: K.landing, dir, ports: bit(dir), form, weight: form === 'spiral' ? .38 : .68 }),
  ]));
}
