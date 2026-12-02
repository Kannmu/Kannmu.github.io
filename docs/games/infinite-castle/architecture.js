import { hashAt } from '../foldlight/world-grid.js';
import { FINISHES } from './palace-catalog.js';

const accessible = cell => (cell.ports ?? 0) !== 0 && cell.kind !== 'core';
const pick = (options, word) => options[word % options.length];

/**
 * Apply finish, paper, and fixture choices to modules already solved by micro WFC.
 * Geometry, forms, ports, orientation, composites, and load paths remain owned by
 * the solved module and are never created or changed here.
 */
export function* decorateMicroCells(cells, seed, cx = 0, cz = 0, cy = 0) {
  const walkable = cells.filter(accessible);
  for (let n = 0; n < cells.length; n++) {
    const cell = cells[n];
    const word = hashAt(hashAt(seed, cx * 9 + cell.x, cz * 9 + cell.z, 0x6f3d2a19),
      cell.y + cy * 8, n, 0x14a7c3e1);
    const finish = FINISHES[word % FINISHES.length];
    const isAccess = walkable.includes(cell);
    const role = cell.role ?? (cell.kind === 'stair' ? 'stair' : 'deck');
    const fixtureTypes = role === 'drop' || role === 'catch' ? ['pair', 'lantern'] :
      role === 'stair' || cell.kind === 'stair' ? ['lantern', 'pair'] :
      role === 'bridgehead' || role === 'overlook' ? ['none', 'lantern'] :
      isAccess ? ['none', 'lantern', 'bell', 'brazier', 'tatami'] : ['none'];
    const type = pick(fixtureTypes, word >>> 8);
    cell.variation ??= finish.shade;
    cell.lighting ??= { paper: finish.paper, exits: 0 };
    cell.fixture ??= { type, dir: (word >>> 12) & 3 };
    if (cell.fixture.type === 'none' && isAccess && (word >>> 16) % 5 === 0) {
      cell.fixture = { type: 'lantern', dir: (word >>> 18) & 3 };
      cell.lighting = { paper: finish.paper, exits: 1 << cell.fixture.dir };
    }
    if ((n & 63) === 63) yield;
  }
  return cells;
}

// Compatibility for callers that still use the former entry name.
export const collapseArchitecture = decorateMicroCells;
