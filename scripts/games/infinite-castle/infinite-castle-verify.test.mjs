// Full: node --test scripts/games/infinite-castle/infinite-castle-verify.test.mjs
// Smoke (PowerShell): $env:CASTLE_VERIFY_SMOKE='1'; node --test scripts/games/infinite-castle/infinite-castle-verify.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RIDGE_HALF, RIDGE_RISE, sectionFor } from '../../../public/games/infinite-castle/sdf-joinery.js';
import { COVERED_WALK, SIDE, WALK, states } from '../../../public/games/infinite-castle/sdf-lattice.js';
import { DIFFERENCE, ROOF, SMOOTH_UNION, solidDistance } from '../../../public/games/infinite-castle/sdf-kernel.js';
import { verifyFaceContracts, verifyComponentGeometry, verifyChunkContracts } from '../../../public/games/infinite-castle/sdf-verify.js';

const smoke = process.env.CASTLE_VERIFY_SMOKE === '1';
const stock = ([x, y, z], [hx, hy, hz], material = 1, code = 0, radius = 0) =>
  [x, y, z, code, 1, 0, 0, hx, 0, 1, 0, hy, 0, 0, 1, hz, material, radius, 0, 0];
const shape = (sockets = [0, 0, 0, 0, 0, 0]) => ({ family: 'verifier-test', sockets });
const inspect = (parts, ranges = [[0, parts.length]], modules = [shape()]) => ({ parts, ranges, modules, smoke: true });
const describe = report => JSON.stringify(report);

function facePair(left, right) {
  return { ...inspect([...left, ...right], [[0, left.length], [left.length, right.length]],
    [shape([WALK, 0, 0, 0, 0, 0]), shape([0, WALK, 0, 0, 0, 0])]), useProfiles: false };
}

test('face comparison ignores inward SDF differences in empty space', () => {
  const left = [stock([2.85, 0, 0], [.15, .12, .5]), stock([1.98, 1, 1], [.8, .2, .2])];
  const right = [stock([-2.95, 0, 0], [.05, .12, .5])];
  const report = verifyFaceContracts(facePair(left, right));
  assert.equal(report.stats.mismatches, 0, describe(report));
  assert.equal(report.stats.traces, 48);
  assert.equal(report.stats.missingOppositeGroups, 0);
  assert.ok(report.stats.denseSamples && report.stats.featureSamples);
});

test('face audit detects a thin unsampled finger, wrong material, and occupied label zero', () => {
  const left = stock([2.85, 0, 0], [.15, .12, .5]);
  const right = stock([-2.95, 0, 0], [.05, .12, .5]);
  const thin = stock([2.95, .321, .018], [.05, .0015, .001]);
  const finger = verifyFaceContracts(facePair([left, thin], [right]));
  assert.ok(finger.issues.some(r => r.type === 'opposite' && r.source === 'feature' && r.actualMask !== r.expectedMask));
  assert.ok(!finger.issues.some(r => r.source === 'dense'), describe(finger));
  const material = verifyFaceContracts(facePair([left], [stock([-2.95, 0, 0], [.05, .12, .5], 2)]));
  assert.ok(material.issues.some(r => r.type === 'opposite' && r.actualMask > 0 && r.expectedMask > 0 && r.actualMask !== r.expectedMask));
  const closed = verifyFaceContracts(inspect([thin]));
  assert.ok(closed.issues.some(r => r.type === 'profile' && r.a.label === 0 && r.expectedMask === 0));
});

test('volume audit excludes contacts and CSG voids, finds off-center penetration', () => {
  const stockWithRebate = (inner, insert) => [stock([0, 0, 0], [2, 2, 2], 1, 1 << 8),
    stock([0, 0, 0], [inner, inner, inner], 1, DIFFERENCE), stock([0, 0, 0], [insert, insert, insert], 2)];
  const clear = verifyComponentGeometry(inspect(stockWithRebate(1, .9)));
  assert.equal(clear.stats.roots, 2);
  assert.equal(clear.stats.candidates, 1);
  assert.equal(clear.stats.intervalSeparated, 1);
  assert.deepEqual(clear.issues, []);
  const penetrates = stockWithRebate(.65, 1);
  assert.ok(solidDistance(penetrates, 0, 0, 0, 0) > 0);
  const report = verifyComponentGeometry(inspect(penetrates));
  assert.equal(report.stats.penetrations, 1, describe(report));
  assert.ok(report.stats.witnessSamples > 1);
  assert.ok(report.issues[0].distances.every(d => d < 0));
  assert.deepEqual(verifyComponentGeometry(inspect(penetrates)), report);
  const touch = verifyComponentGeometry(inspect([stock([-.5, 0, 0], [.5, 1, 1]), stock([.5, 0, 0], [.5, 1, 1])]));
  assert.equal(touch.stats.broadSeparated, 1);
  assert.deepEqual(touch.issues, []);
});

test('volume audit distinguishes geometric escape, a clipped envelope, and a blend bulge', () => {
  const core = stock([2.8, 0, 0], [.4, .4, .4]);
  const escape = verifyComponentGeometry(inspect([core]));
  assert.equal(escape.stats.outside, 1);
  assert.ok(escape.issues[0].p[0] > 3 && escape.issues[0].distances[0] < 0);
  const cut = [stock([2.8, 0, 0], [.4, .4, .4], 1, 1 << 8),
    stock([3.5, 0, 0], [.5, 1, 1], 1, DIFFERENCE)];
  const clean = verifyComponentGeometry(inspect(cut));
  assert.equal(clean.stats.intervalContained, 1);
  assert.equal(clean.stats.outside, 0);
  assert.equal(clean.stats.outsideOperands, 1);
  assert.equal(clean.issues[0].type, 'operand-outside');
  const blended = [stock([2.75, 0, 0], [.25, .6, .6], 1, 1 << 8),
    stock([2.75, 0, 0], [.25, .6, .6], 1, SMOOTH_UNION, .2)];
  const blend = verifyComponentGeometry(inspect(blended));
  assert.equal(blend.stats.roots, 1);
  assert.equal(blend.stats.outside, 1, describe(blend));
});

test('covered roof ridge raises only the narrow upper boundary', () => {
  const roof = sectionFor(COVERED_WALK).find(p => p.kind === 'roof');
  assert.equal(roof.ridgeHalf, RIDGE_HALF);
  assert.equal(roof.ridgeRise, RIDGE_RISE);
  const tile = [0, roof.center, 0, ROOF, 1, 0, 0, roof.half, 0, 1, 0, .28, 0, 0, 1, 3, 4, 0,
    -roof.pitch, roof.thickness];
  const oldTop = roof.center + .16 + roof.thickness;
  const oldBottom = roof.center + .16 - roof.thickness;
  const profileAt = u => roof.center + .16 - .60 * (u / roof.half) + .21 * (u / roof.half) ** 2 +
    .012 * (1 - Math.cos(2 * Math.PI * u / roof.pitch));
  assert.ok(solidDistance([tile], 0, 0, oldTop + RIDGE_RISE / 2, 0) < 0);
  assert.ok(solidDistance([tile], 0, 0, oldTop + RIDGE_RISE + .001, 0) > 0);
  assert.ok(solidDistance([tile], 0, 0, oldBottom - .001, 0) > 0);
  assert.ok(solidDistance([tile], 0, RIDGE_HALF + .01, profileAt(RIDGE_HALF + .01) + roof.thickness + .001, 0) > 0);
});

test('analytic roof miter exclusion still detects a shifted profile with real overlap', () => {
  const a = [1, 2.1, 0, ROOF, 0, 0, 1, 2, 0, 1, 0, .28, 1, 0, 0, 1, 4, 0, .2, .07];
  const b = [0, 2.1, 1, ROOF, 1, 0, 0, 2, 0, 1, 0, .28, 0, 0, 1, 1, 4, 0, .2, .07];
  const contact = verifyComponentGeometry(inspect([a, b]));
  assert.equal(contact.stats.analyticSeparated, 1);
  assert.deepEqual(contact.issues, []);
  const moved = [...b];
  moved[2] = .8;
  const interference = verifyComponentGeometry(inspect([a, moved]));
  assert.equal(interference.stats.penetrations, 1, describe(interference));
  assert.ok(interference.issues[0].distances.every(d => d < 0));
});

test('chunk audit detects both a socket mismatch and nondeterministic appearance words', () => {
  const open = states.find(s => s.ports[0] === WALK).word;
  const solve = (_, __, x, _y, _z, borders) => {
    const words = new Uint32Array(SIDE ** 3);
    if (x === -1) words[SIDE - 1] = open;
    if (borders) words[0] = 1 << 19;
    return words;
  };
  const report = verifyChunkContracts({ seeds: [0], positions: [[-1, 0, 0], [0, 0, 0]], solve });
  assert.ok(report.issues.some(r => r.type === 'cross-chunk' && r.i === SIDE - 1 && r.j === 0));
  assert.ok(report.issues.some(r => r.type === 'determinism' && r.i === 0));
  assert.equal(report.stats.crossChunkFaces, SIDE ** 2);
  assert.equal(report.stats.replayBorders, 2 * SIDE ** 2);
});

test('catalogue face sections agree across every yaw, mirrored tangent, and closed face', t => {
  const report = verifyFaceContracts({ smoke });
  t.diagnostic(describe(report.stats));
  assert.ok(report.stats.traces && report.stats.closedTraces && report.stats.featureSamples);
  assert.equal(report.stats.missingOppositeGroups, 0, describe(report));
  assert.equal(report.stats.mismatches, 0, describe(report));
});

test('catalogue components do not have witnessed penetration or escape', t => {
  const report = verifyComponentGeometry({ smoke });
  t.diagnostic(describe(report.stats));
  if (report.stats.unresolvedPairs || report.stats.unresolvedBounds || report.stats.unresolvedOperands)
    t.diagnostic(`Unresolved by interval budget (not verified separated/contained): ${JSON.stringify(report.unresolved.slice(0, 5))}`);
  assert.ok(report.stats.candidates && report.stats.witnessSamples && report.stats.boundsContained);
  assert.equal(report.stats.pairs, report.stats.broadSeparated + report.stats.featureSeparated +
    report.stats.csgSeparated + report.stats.analyticSeparated + report.stats.intervalSeparated +
    report.stats.penetrations + report.stats.unresolvedPairs);
  assert.equal(report.stats.roots, report.stats.boundsContained + report.stats.intervalContained +
    report.stats.outside + report.stats.unresolvedBounds);
  assert.equal(report.stats.operands, report.stats.operandsContained + report.stats.outsideOperands + report.stats.unresolvedOperands);
  assert.equal(report.stats.penetrations + report.stats.outside + report.stats.outsideOperands, 0, describe(report));
  if (!smoke) assert.equal(report.stats.unresolvedPairs + report.stats.unresolvedBounds + report.stats.unresolvedOperands,
    0, describe(report));
});

test('independently generated chunks agree at XYZ interfaces and replay byte-for-byte', t => {
  const report = verifyChunkContracts({ smoke });
  t.diagnostic(describe({ ...report.stats, crossChunkLabels: report.crossChunkLabels }));
  assert.equal(report.stats.replayPages, report.stats.pages);
  assert.equal(report.stats.replayBorders, report.stats.crossChunkFaces * 2);
  assert.equal(report.stats.assembledCells, report.stats.cells);
  assert.ok(report.stats.openCrossChunkFaces && report.crossChunkLabels.includes(WALK));
  assert.equal(report.stats.mismatches, 0, describe(report));
});
