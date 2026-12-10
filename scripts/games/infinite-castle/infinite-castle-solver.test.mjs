import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collapse } from '../../../public/games/infinite-castle/sdf-collapse.js';
import { cleanSeed } from '../../../public/games/infinite-castle/seed.js';

const uniform = () => 1;
const first = () => 0;

// Only the third candidate at C can satisfy the cycle. All candidates initially
// have support at each neighbor, so propagation alone cannot reject A's first pick.
const cycle = () => ({
  domains: [[0, 1], [2, 3], [4, 5, 6]],
  links: [[[0, 1, 0]], [[1, 2, 0]], [[1, 0, 1]]],
  labels: [[0, 0], [1, 1], [0, 0], [1, 1], [0, 1], [1, 0], [1, 1]],
  weight: (vertex, state) => vertex === 0 && state === 0 ? 100 : 1,
  random: first,
});

test('backtracks to the supported assignment without mutating its input', () => {
  const problem = cycle();
  const original = structuredClone([problem.domains, problem.links, problem.labels]);
  assert.deepEqual(collapse(problem), Int32Array.of(1, 3, 6));
  assert.deepEqual([problem.domains, problem.links, problem.labels], original);
});

test('observing WFC reports real backtracks without consuming extra randomness', () => {
  const counts = { decisions: 0, backtracks: 0, contradictions: 0 };
  function run(observation) {
    const draws = [], weights = [], problem = cycle();
    const picks = collapse({ ...problem,
      random() { draws.push(problem.random()); return draws.at(-1); },
      weight(...args) { weights.push(args); return problem.weight(...args); },
    }, observation);
    return { picks, draws, weights };
  }
  assert.deepEqual(run(counts), run());
  assert.deepEqual(counts, { decisions: 1, backtracks: 1, contradictions: 1 });

  const noSearch = { decisions: 0, backtracks: 0, contradictions: 0 };
  assert.equal(collapse({ ...cycle(), domains: [[]] }, noSearch), null);
  assert.equal(collapse({ domains: [[0], [1]], links: [[[0, 1, 0]], []], labels: [[0], [1]],
    weight: uniform, random: first }, noSearch), null);
  assert.deepEqual(noSearch, { decisions: 0, backtracks: 0, contradictions: 2 });

  const decorative = { decisions: 0, backtracks: 0, contradictions: 0 };
  let draws = 0;
  assert.deepEqual(collapse({ domains: [[0, 1]], links: [[]], labels: [[], []],
    weight: uniform, random: () => { draws++; return 0; } }, decorative), Int32Array.of(0));
  assert.equal(draws, 1);
  assert.deepEqual(decorative, { decisions: 0, backtracks: 0, contradictions: 0 });
});

test('reports unsatisfiable and empty-domain problems without fabricating a result', () => {
  const problem = cycle();
  problem.domains[2].pop();
  assert.equal(collapse(problem), null);
  problem.domains[0] = [];
  assert.equal(collapse(problem), null);
});

test('one-sided and duplicate links enforce transitive equality for all linked ports', () => {
  const domains = [[0, 1, 1], [2, 3], [3]];
  const labels = [['x', 'y'], ['x', 'x'], ['y'], ['x']];
  const oneSided = [[[0, 1, 0], [1, 1, 0]], [[0, 2, 0]], []];
  const repeated = [oneSided[0], [...oneSided[1], [0, 0, 1], [0, 0, 0]], [[0, 1, 0]]];
  for (const links of [oneSided, repeated]) {
    assert.deepEqual(collapse({ domains, links, labels, weight: uniform, random: first }), Int32Array.of(1, 3, 3));
  }
});

function replay(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

function valid(choices, { domains, links, labels }) {
  return choices.every((state, vertex) => domains[vertex].includes(state) && links[vertex].every(
    ([port, other, otherPort]) => labels[state][port] === labels[choices[other]][otherPort]));
}

function bruteForce(problem, choices = []) {
  if (choices.length === problem.domains.length) return valid(choices, problem);
  return problem.domains[choices.length].some(state => bruteForce(problem, [...choices, state]));
}

test('seeded replay agrees with an exhaustive oracle across small synthetic graphs', () => {
  const random = replay(417);
  const range = n => Array.from({ length: n }, (_, i) => i);
  const problems = range(128).map(() => ({
    domains: range(4).map(() => range(4).filter(() => random() < 0.65)),
    links: range(4).map(i => range(4).filter(j => i !== j && random() < 0.3)
      .map(j => [Math.floor(random() * 2), j, Math.floor(random() * 2)])),
    labels: range(4).map(() => range(2).map(() => Math.floor(random() * 3))),
    weight: (_vertex, state) => state + 1,
  }));
  let solved = 0;
  for (const [seed, problem] of problems.entries()) {
    const result = collapse({ ...problem, random: replay(seed) });
    const satisfiable = bruteForce(problem);
    assert.equal(result !== null, satisfiable, `fixture ${seed}`);
    if (!result) continue;
    solved++;
    assert.ok(valid(result, problem), `invalid assignment for fixture ${seed}`);
    assert.deepEqual(collapse({ ...problem, random: replay(seed) }), result);
  }
  assert.ok(solved > 0 && solved < problems.length);
});

test('session seed normalization uses a stable default and does not split a surrogate pair', () => {
  assert.equal(cleanSeed('   '), 'lantern-court');
  assert.equal(cleanSeed('  castle 水  '), 'castle 水');
  assert.equal(cleanSeed('a'.repeat(47) + '\u{1f3f0}'), 'a'.repeat(47));
  assert.equal(cleanSeed('a\udc00'), 'a\ufffd');
});
