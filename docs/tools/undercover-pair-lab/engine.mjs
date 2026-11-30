export const DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
const LOCALES = ['en', 'zh-CN'];
const SAFE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PAIR_ID = /^[a-z0-9]+(?:--?[a-z0-9]+)*$/;
export const SEED_PATTERN = /^[A-Za-z0-9_-]{1,48}$/;
const stable = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const wordKey = (word) => word.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu, ' ');
const label = (value) => typeof value === 'string' && value.length > 0 && value.trim() === value;
const two = (value) => Array.isArray(value) && value.length === 2 && value.every(label);

export function readPool(raw) {
  if (raw?.schema_version !== 1 || typeof raw.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(raw.version) ||
      !Array.isArray(raw.categories) || !Array.isArray(raw.pairs) || !raw.pairs.length) {
    throw new TypeError('Invalid word-pair pool');
  }
  const categoryIds = new Set();
  for (const category of raw.categories) {
    if (typeof category?.id !== 'string' || !SAFE_ID.test(category.id) || category.id === 'all' ||
        categoryIds.has(category.id) || !LOCALES.every((lang) => label(category.name?.[lang]))) {
      throw new TypeError('Invalid category');
    }
    categoryIds.add(category.id);
  }
  const ids = new Set();
  const edges = new Set();
  const english = new Map();
  const chinese = new Map();
  for (const pair of raw.pairs) {
    if (typeof pair?.id !== 'string' || !PAIR_ID.test(pair.id) || ids.has(pair.id) ||
        !categoryIds.has(pair.category) || !DIFFICULTIES.includes(pair.difficulty) ||
        !LOCALES.every((lang) => two(pair.words?.[lang]) && two(pair.clues?.[lang]?.distinct) &&
          Array.isArray(pair.clues[lang].shared) && pair.clues[lang].shared.length > 0 &&
          pair.clues[lang].shared.every(label) && (pair.senses === undefined || two(pair.senses?.[lang])))) {
      throw new TypeError(`Invalid pair: ${pair?.id ?? '-'}`);
    }
    const keys = pair.words.en.map(wordKey);
    const edge = JSON.stringify([...keys].sort());
    if (keys[0] === keys[1] || edges.has(edge)) throw new TypeError(`Duplicate edge: ${pair.id}`);
    for (const [index, en] of keys.entries()) {
      const zh = wordKey(pair.words['zh-CN'][index]);
      if ((english.has(en) && english.get(en) !== zh) || (chinese.has(zh) && chinese.get(zh) !== en)) {
        throw new TypeError(`Inconsistent labels: ${pair.id}`);
      }
      english.set(en, zh);
      chinese.set(zh, en);
    }
    ids.add(pair.id);
    edges.add(edge);
  }
  return raw;
}

function seededRandom(seed) {
  let state = 2166136261;
  for (const char of seed) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let bits = Math.imul(state ^ (state >>> 15), state | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(items, random) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function eligiblePairs(pool, { category = 'all', difficulty = 'mixed' } = {}) {
  return pool.pairs.filter((pair) => (category === 'all' || pair.category === category) &&
    (difficulty === 'mixed' || pair.difficulty === difficulty));
}

// Edmonds' augmenting paths with odd-cycle contraction, for a general (not bipartite) graph.
function cardinalityMatching(graph) {
  const n = graph.length;
  const match = Array(n).fill(-1);
  for (let root = 0; root < n; root++) {
    if (match[root] !== -1) continue;
    const parent = Array(n).fill(-1);
    const base = Array.from({ length: n }, (_, i) => i);
    const seen = new Set([root]);
    const queue = [root];
    let endpoint = -1;
    for (let cursor = 0; cursor < queue.length && endpoint === -1; cursor++) {
      const u = queue[cursor];
      for (const v of graph[u]) {
        if (base[u] === base[v] || match[u] === v) continue;
        if (v === root || (match[v] !== -1 && parent[match[v]] !== -1)) {
          const ancestors = new Set();
          let a = base[u];
          for (;;) {
            ancestors.add(a);
            if (match[a] === -1) break;
            a = base[parent[match[a]]];
          }
          let common = base[v];
          while (!ancestors.has(common)) common = base[parent[match[common]]];
          const cycle = new Set();
          function markPath(from, child) {
            while (base[from] !== common) {
              cycle.add(base[from]);
              cycle.add(base[match[from]]);
              parent[from] = child;
              child = match[from];
              from = parent[match[from]];
            }
          }
          markPath(u, v);
          markPath(v, u);
          for (let i = 0; i < n; i++) {
            if (!cycle.has(base[i])) continue;
            base[i] = common;
            if (!seen.has(i)) { seen.add(i); queue.push(i); }
          }
        } else if (parent[v] === -1) {
          parent[v] = u;
          if (match[v] === -1) { endpoint = v; break; }
          const partner = match[v];
          seen.add(partner);
          queue.push(partner);
        }
      }
    }
    while (endpoint !== -1) {
      const partner = parent[endpoint];
      const next = match[partner];
      match[endpoint] = partner;
      match[partner] = endpoint;
      endpoint = next;
    }
  }
  return match;
}

function matchPairs(candidates) {
  const vertices = new Map();
  const graph = [];
  const lookup = [];
  function vertex(word) {
    const key = wordKey(word);
    if (!vertices.has(key)) {
      vertices.set(key, graph.length);
      graph.push([]);
      lookup.push(new Map());
    }
    return vertices.get(key);
  }
  for (const pair of candidates) {
    const [a, b] = pair.words.en.map(vertex);
    graph[a].push(b);
    graph[b].push(a);
    lookup[Math.min(a, b)].set(Math.max(a, b), pair);
  }
  const match = cardinalityMatching(graph);
  return match.flatMap((b, a) => b > a ? [lookup[a].get(b)] : []);
}

function orderPairs(matched, random) {
  const remaining = shuffle(matched, random);
  const categories = new Map();
  const difficulties = new Map();
  const used = (counts, name) => counts.get(name) ?? 0;
  const ordered = [];
  while (remaining.length) {
    let best = 0;
    for (let i = 1; i < remaining.length; i++) {
      const first = remaining[i];
      const second = remaining[best];
      if ((used(categories, first.category) - used(categories, second.category) ||
           used(difficulties, first.difficulty) - used(difficulties, second.difficulty)) < 0) best = i;
    }
    const [pair] = remaining.splice(best, 1);
    ordered.push(pair);
    categories.set(pair.category, used(categories, pair.category) + 1);
    difficulties.set(pair.difficulty, used(difficulties, pair.difficulty) + 1);
  }
  return ordered;
}

export function makeDeck(pool, { seed, category = 'all', difficulty = 'mixed', count } = {}) {
  if (typeof seed !== 'string' || !SEED_PATTERN.test(seed) ||
      (category !== 'all' && !pool.categories.some((item) => item.id === category)) ||
      (difficulty !== 'mixed' && !DIFFICULTIES.includes(difficulty))) throw new TypeError('Invalid deck options');
  const random = seededRandom(`${pool.version}:${seed}`);
  const candidates = shuffle(eligiblePairs(pool, { category, difficulty }).sort(stable), random);
  const matched = matchPairs(candidates);
  const capacity = matched.length;
  if (count !== undefined && (!Number.isInteger(count) || count < 1 || count > capacity)) {
    throw new RangeError('Requested deck size is outside available capacity');
  }
  const pairs = orderPairs(matched, random).slice(0, count ?? capacity).map((pair) => ({
    id: pair.id, category: pair.category, difficulty: pair.difficulty, words: pair.words, clues: pair.clues,
    ...(pair.senses ? { senses: pair.senses } : {})
  }));
  const categories = new Set(pairs.map((pair) => pair.category));
  return { capacity, deck: {
    schema_version: 1, type: 'undercover-deck', pool_version: pool.version, seed, filters: { category, difficulty },
    categories: pool.categories.filter((item) => categories.has(item.id)).sort(stable), pairs
  } };
}

export function deckCsv(deck) {
  const headers = ['id', 'category', 'difficulty', 'word_en_a', 'word_en_b', 'word_zh_a', 'word_zh_b'];
  const quote = (value) => /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
  const rows = deck.pairs.map((pair) => [pair.id, pair.category, pair.difficulty, ...pair.words.en, ...pair.words['zh-CN']]);
  return [headers, ...rows].map((row) => row.map(quote).join(',')).join('\r\n') + '\r\n';
}

export function maxUndercover(players) {
  return Math.min(3, Math.floor((players - 1) / 2));
}

export function dealRound(pair, players, undercovers, random) {
  if (!Number.isInteger(players) || players < 4 || players > 12 ||
      !Number.isInteger(undercovers) || undercovers < 1 || undercovers > maxUndercover(players)) {
    throw new RangeError('Invalid player counts');
  }
  const minorityWord = Math.floor(random() * 2);
  const minority = new Set(shuffle(Array.from({ length: players }, (_, seat) => seat), random).slice(0, undercovers));
  return { pair, players, minorityWord, minority, eliminated: [], winner: null };
}

export function playerWord(round, seat, lang) {
  return round.pair.words[lang][round.minority.has(seat) ? round.minorityWord : 1 - round.minorityWord];
}

export function eliminatePlayer(round, seat) {
  if (round.winner || !Number.isInteger(seat) || seat < 0 || seat >= round.players || round.eliminated.includes(seat)) {
    throw new RangeError('This player cannot be eliminated');
  }
  const eliminated = [...round.eliminated, seat];
  const undercoverLeft = round.minority.size - eliminated.filter((id) => round.minority.has(id)).length;
  const civiliansLeft = round.players - eliminated.length - undercoverLeft;
  const winner = undercoverLeft === 0 ? 'civilians' : undercoverLeft >= civiliansLeft ? 'undercover' : null;
  return { ...round, eliminated, winner };
}
