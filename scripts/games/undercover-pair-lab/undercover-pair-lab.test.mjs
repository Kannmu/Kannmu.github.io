import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { dealRound, deckCsv, eligiblePairs, eliminatePlayer, makeDeck, maxUndercover, playerWord, readPool } from '../../../public/games/undercover-pair-lab/engine.mjs';
import { serializeCsv } from '../../../public/games/shared/csv-export.mjs';

const data = (name) => JSON.parse(readFileSync(new URL(`../../../public/games/undercover-pair-lab/${name}`, import.meta.url), 'utf8'));
const pool = readPool(data('pairs.json'));
const locales = ['en', 'zh-CN'];
const vertex = (word) => word.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu, ' ');

function disjoint(deck) {
  for (const lang of locales) assert.equal(new Set(deck.pairs.flatMap((p) => p.words[lang].map(vertex))).size, deck.pairs.length * 2);
}

// A deliberately slow, independent DFS oracle; the release graph has small components.
function bruteCapacity(pairs) {
  const graph = new Map();
  for (const pair of pairs) {
    const [a, b] = pair.words.en.map(vertex);
    if (!graph.has(a)) graph.set(a, []);
    if (!graph.has(b)) graph.set(b, []);
    graph.get(a).push(b);
    graph.get(b).push(a);
  }
  function search(set) {
    if (!set.size) return 0;
    const [a] = set;
    const rest = new Set(set);
    rest.delete(a);
    let best = search(rest);
    for (const b of graph.get(a)) {
      if (rest.delete(b)) { best = Math.max(best, 1 + search(rest)); rest.add(b); }
    }
    return best;
  }
  const pending = new Set(graph.keys());
  let maximum = 0;
  while (pending.size) {
    const [a] = pending;
    const component = new Set([a]);
    pending.delete(a);
    for (const from of component) for (const to of graph.get(from)) {
      if (pending.delete(to)) component.add(to);
    }
    assert.ok(component.size <= 16, 'Test oracle needs smaller components');
    maximum += search(component);
  }
  return maximum;
}

test('Every production filter returns an exact maximum with no EN or ZH label reused', () => {
  for (const category of ['all', ...pool.categories.map((c) => c.id)]) {
    for (const difficulty of ['mixed', 'easy', 'medium', 'hard']) {
      const options = { category, difficulty };
      const allowed = eligiblePairs(pool, options);
      const expected = bruteCapacity(allowed);
      for (const seed of ['release-regression', 'A', 'b']) {
        const { capacity, deck } = makeDeck(pool, { ...options, seed });
        assert.equal(capacity, expected);
        assert.equal(deck.pairs.length, expected);
        const ids = new Set(allowed.map((p) => p.id));
        assert.ok(deck.pairs.every((p) => ids.has(p.id)));
        disjoint(deck);
      }
    }
  }
});

test('Reproducible order, release sample, diversity and game CSV', () => {
  const options = { seed: 'spsdc-starter-v4', count: 12 };
  const { deck } = makeDeck(pool, options);
  assert.deepEqual(data('sample-deck.json'), deck);
  const reversed = { ...pool, pairs: [...pool.pairs].reverse(), categories: [...pool.categories].reverse() };
  assert.deepEqual(makeDeck(reversed, options).deck, deck);
  assert.notDeepEqual(makeDeck(pool, { ...options, seed: 'other-seed' }).deck.pairs, deck.pairs);
  assert.equal(new Set(deck.pairs.map((p) => p.category)).size, Math.min(pool.categories.length, 12));
  assert.equal(new Set(deck.pairs.map((p) => p.difficulty)).size, 3);
  assert.match(deckCsv(deck, serializeCsv), /^id,category,difficulty,word_en_a,word_en_b,word_zh_a,word_zh_b\r\n/);
  assert.equal(deckCsv(deck, serializeCsv).split('\r\n').length, 14);
  assert.ok(deckCsv(deck, serializeCsv).includes(deck.pairs[0].words['zh-CN'][0]));
  assert.throws(() => makeDeck(pool, { ...options, count: pool.pairs.length + 1 }), RangeError);
  assert.throws(() => makeDeck(pool, { ...options, seed: 'unsafe/path' }), TypeError);
});

function sampleGraph(edges) {
  const name = { en: 'Test', 'zh-CN': '测试' };
  const clue = { shared: ['Shared'], distinct: ['First', 'Second'] };
  const pairs = edges.map(([a, b]) => ({
    id: `word-${a}--word-${b}`, category: 'test', difficulty: 'easy',
    words: { en: [`Word ${a}`, `Word ${b}`], 'zh-CN': [`词 ${a}`, `词 ${b}`] }, clues: { en: clue, 'zh-CN': clue },
  }));
  return readPool({ schema_version: 1, version: '1.0.0', categories: [{ id: 'test', name }], pairs });
}

test('Contracting odd cycles works beyond the sparse release graph', () => {
  const edges = [[0, 1], [1, 2], [0, 2], [0, 3], [1, 4], [2, 5]];
  const odd = sampleGraph(edges);
  for (let i = 0; i < 24; i++) assert.equal(makeDeck(odd, { seed: `odd${i}` }).capacity, 3);
  let state = 4312;
  for (let i = 0; i < 200; i++) {
    const list = [];
    for (let a = 0; a < 9; a++) for (let b = a + 1; b < 9; b++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      if ((state >>> 24) <= 16 + (i % 120)) list.push([a, b]);
    }
    if (!list.length) continue;
    const graph = sampleGraph(list);
    const { capacity, deck } = makeDeck(graph, { seed: `graph${i}` });
    assert.equal(capacity, bruteCapacity(graph.pairs), `graph ${i}`);
    disjoint(deck);
  }
});

test('Pool rejects duplicate edges, ambiguous translations and unavailable tiers', () => {
  const clone = () => structuredClone(sampleGraph([[0, 1], [0, 2]]));
  const duplicate = clone();
  duplicate.pairs[1].words = duplicate.pairs[0].words;
  assert.throws(() => readPool(duplicate), /Duplicate edge/);
  const alias = clone();
  alias.pairs[1].words['zh-CN'][1] = '词 1';
  assert.throws(() => readPool(alias), /Inconsistent labels/);
  assert.equal(makeDeck(clone(), { seed: 'empty', difficulty: 'hard' }).capacity, 0);
});

test('Deals exactly the minority count, tests both word roles and resolves both win conditions', () => {
  const pair = pool.pairs[0];
  for (let players = 4; players <= 12; players++) {
    for (let undercovers = 1; undercovers <= maxUndercover(players); undercovers++) {
      for (const random of [() => 0, () => 0.9]) {
        const r = dealRound(pair, players, undercovers, random);
        assert.equal(r.minority.size, undercovers);
        for (const lang of locales) {
          const words = Array.from({ length: players }, (_, seat) => playerWord(r, seat, lang));
          assert.equal(words.filter((w) => w === pair.words[lang][r.minorityWord]).length, undercovers);
        }
        let civiliansWin = r;
        for (const seat of r.minority) civiliansWin = eliminatePlayer(civiliansWin, seat);
        assert.equal(civiliansWin.winner, 'civilians');
        assert.throws(() => eliminatePlayer(civiliansWin, 0), RangeError);
        let undercoverWins = r;
        for (let seat = 0; seat < players && !undercoverWins.winner; seat++) {
          if (!r.minority.has(seat)) undercoverWins = eliminatePlayer(undercoverWins, seat);
        }
        assert.equal(undercoverWins.winner, 'undercover');
      }
    }
  }
  assert.throws(() => dealRound(pair, 4, 2, () => 0), RangeError);
});
