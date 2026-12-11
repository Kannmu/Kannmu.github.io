import { fetchJson } from '../../js/fetch-json.mjs';
import { serializeCsv } from '/games/shared/csv-export.mjs';
import { choice, snapshotQuery } from '/games/shared/data-query.mjs';
import { createGameIcon, downloadFile } from '/games/shared/game-runtime.mjs';
import { DIFFICULTIES, dealRound, deckCsv, eligiblePairs, eliminatePlayer, makeDeck, maxUndercover, playerWord, readPool } from './engine.mjs';

const root = document.querySelector('[data-upl]');
const lang = document.documentElement.lang === 'zh-CN' ? 'zh-CN' : 'en';
const copy = JSON.parse(root.querySelector('#upl-copy').textContent);
const q = (selector) => root.querySelector(selector);
const icon = (name) => createGameIcon(root.dataset.iconUrl, name);
const t = (key, values = {}) => copy[key].replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const newSeed = () => [...crypto.getRandomValues(new Uint32Array(2))].map((n) => n.toString(16).padStart(8, '0')).join('');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text, onClick, iconName, className = 'kt-button upl-stage-button') {
  const b = el('button', className);
  b.type = 'button';
  if (iconName) b.append(icon(iconName));
  b.append(text);
  b.addEventListener('click', onClick);
  return b;
}

function mount(pool) {
  snapshotQuery({
    name: 'kannmu_undercover_pair_lab_search', description: 'Browse the published bilingual Undercover word-pair library by category and difficulty, separate from any active game.',
    params: { category: choice(['all', ...pool.categories.map(({ id }) => id)]), difficulty: choice(['mixed', ...DIFFICULTIES]), language: choice(['en', 'zh-CN']) },
    fields: { id: 100, category: 50, difficulty: 10, wordA: 90, wordB: 90, sharedClues: 220, clueA: 150, clueB: 150 },
    metadata: { version: 30, language: 5 }, context: ({ language = lang }) => ({ version: pool.version, language }),
    select: ({ category, difficulty, language = lang }) => eligiblePairs(pool, { category, difficulty }).map((pair) => ({ pair, language })),
    row: ({ pair, language }) => ({ id: pair.id, category: pair.category, difficulty: pair.difficulty,
      wordA: pair.words[language][0], wordB: pair.words[language][1], sharedClues: pair.clues[language].shared.join('; '),
      clueA: pair.clues[language].distinct[0], clueB: pair.clues[language].distinct[1] }),
  });
  const playView = q('#upl-play');
  const deckView = q('#upl-deck');
  const playForm = q('[data-upl-form="play"]');
  const deckForm = q('[data-upl-form="deck"]');
  const mode = q('[data-upl-mode]');
  const resources = q('[data-upl-resources]');
  const stage = q('#upl-stage');
  const ready = stage.firstElementChild;
  const status = q('#upl-status');
  const cardArt = ready.querySelector('img');
  const playersInput = playForm.elements.players;
  const undercoversInput = playForm.elements.undercovers;
  const countInput = deckForm.elements.rounds;
  const seedInput = deckForm.elements.seed;
  const list = q('#upl-pairs');
  const downloads = q('#upl-downloads');
  const empty = q('#upl-deck-empty');
  let exportDeck = null;
  let session = null;
  let round = null;
  let phase = 'ready';
  let seat = 0;
  let lastVoted = null;
  let starter = 0;

  function announce(text) { status.textContent = text; }
  function filters(form) { return { category: form.elements.category.value, difficulty: form.elements.difficulty.value }; }
  function syncDifficulty(form) {
    const category = form.elements.category.value;
    const tiers = new Set(eligiblePairs(pool, { category }).map((pair) => pair.difficulty));
    const input = form.elements.difficulty;
    for (const option of input.options) option.disabled = option.value !== 'mixed' && !tiers.has(option.value);
    if (input.selectedOptions[0]?.disabled) input.value = 'mixed';
  }
  function syncCounts() {
    const value = playersInput.valueAsNumber;
    if (!Number.isInteger(value) || value < 4 || value > 12) return;
    const selected = Number(undercoversInput.value);
    const max = maxUndercover(value);
    undercoversInput.replaceChildren(...Array.from({ length: max }, (_, i) => new Option(String(i + 1), String(i + 1))));
    undercoversInput.value = String(Math.min(max, selected || 1));
  }
  function syncCapacity() {
    const { capacity } = makeDeck(pool, { ...filters(deckForm), seed: 'capacity' });
    countInput.max = String(capacity);
    if (countInput.valueAsNumber > capacity && capacity > 0) countInput.value = String(capacity);
    q('#upl-capacity').textContent = capacity ? t('capacity', { n: capacity }) : t('no_capacity');
    countInput.setCustomValidity(capacity ? '' : t('no_capacity'));
  }
  function clearDeck() {
    if (!exportDeck) return;
    list.replaceChildren();
    list.hidden = downloads.hidden = true;
    empty.hidden = false;
    exportDeck = null;
    announce('');
  }
  for (const form of [playForm, deckForm]) {
    const select = form.elements.category;
    for (const category of pool.categories) {
      if (eligiblePairs(pool, { category: category.id }).length) select.add(new Option(category.name[lang], category.id));
    }
    select.addEventListener('change', () => syncDifficulty(form));
    syncDifficulty(form);
    form.querySelector('button[type="submit"]').disabled = false;
  }
  syncCounts();
  syncCapacity();
  mode.disabled = false;

  mode.addEventListener('change', (event) => {
    if (event.target.name !== 'upl-mode') return;
    playView.hidden = event.target.value !== 'play';
    deckView.hidden = !playView.hidden;
    announce('');
  });
  playersInput.addEventListener('input', syncCounts);
  deckForm.addEventListener('change', (event) => {
    if (['category', 'difficulty'].includes(event.target.name)) syncCapacity();
  });
  deckForm.addEventListener('input', (event) => {
    seedInput.setCustomValidity('');
    clearDeck();
    if (event.target === seedInput) seedInput.removeAttribute('aria-invalid');
  });
  seedInput.addEventListener('invalid', () => {
    if (seedInput.validity.patternMismatch) seedInput.setCustomValidity(seedInput.dataset.format);
    seedInput.setAttribute('aria-invalid', 'true');
  });
  q('#upl-new-seed').addEventListener('click', () => {
    seedInput.value = newSeed();
    seedInput.setCustomValidity('');
    seedInput.removeAttribute('aria-invalid');
    clearDeck();
  });

  function pairRow(pair) {
    const li = el('li');
    const details = el('details');
    const summary = el('summary', 'upl-pair-line');
    const words = el('span', 'upl-pair-words');
    words.append(el('span', '', pair.words[lang][0]), icon('arrow-left-right'), el('span', '', pair.words[lang][1]));
    const tier = deckForm.elements.difficulty.querySelector(`option[value="${pair.difficulty}"]`).textContent;
    summary.append(words, el('span', 'upl-tier', tier), icon('chevron-down'), el('span', 'kt-visually-hidden', t('host_clues')));
    const clues = el('div', 'upl-clues');
    const dl = el('dl');
    const dd = el('dd', '', pair.clues[lang].shared.join(lang === 'en' ? '; ' : '；'));
    const distinct = el('dd');
    const ul = el('ul');
    pair.clues[lang].distinct.forEach((clue, index) => {
      const item = el('li');
      item.append(el('strong', '', pair.words[lang][index]), lang === 'en' ? ': ' : '：', clue);
      ul.append(item);
    });
    distinct.append(ul);
    dl.append(el('dt', '', t('shared')), dd, el('dt', '', t('distinct')), distinct);
    clues.append(dl);
    details.append(summary, clues);
    li.append(details);
    return li;
  }

  deckForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!seedInput.value) seedInput.value = newSeed();
    const { deck } = makeDeck(pool, { ...filters(deckForm), seed: seedInput.value, count: countInput.valueAsNumber });
    exportDeck = deck;
    list.replaceChildren(...deck.pairs.map(pairRow));
    empty.hidden = true;
    downloads.hidden = list.hidden = false;
    announce(t('built', { n: deck.pairs.length }));
  });
  q('#upl-json').addEventListener('click', () => {
    if (exportDeck) downloadFile(`${JSON.stringify(exportDeck, null, 2)}\n`, `undercover-${exportDeck.seed}.json`, 'application/json;charset=utf-8');
  });
  q('#upl-csv').addEventListener('click', () => {
    if (exportDeck) downloadFile(`\uFEFF${deckCsv(exportDeck, serializeCsv)}`, `undercover-${exportDeck.seed}.csv`, 'text/csv;charset=utf-8');
  });

  function updateStage(content, focus) {
    const active = phase !== 'ready' && phase !== 'result';
    playView.toggleAttribute('data-active', phase !== 'ready');
    mode.hidden = resources.hidden = active;
    playForm.hidden = phase !== 'ready';
    stage.dataset.stage = phase;
    stage.replaceChildren(content);
    if (focus) {
      focus.tabIndex = -1;
      focus.focus();
    }
  }
  function quit() {
    session = round = null;
    phase = 'ready';
    updateStage(ready);
    playForm.querySelector('button[type="submit"]').focus();
  }
  function openRound() {
    round = dealRound(session.queue.shift(), session.players, session.undercovers, random);
    starter = Math.floor(random() * round.players);
    seat = 0;
    lastVoted = null;
    phase = 'handoff';
    announce('');
    renderCard();
  }
  function freshDeck() {
    session.queue = makeDeck(pool, { ...session.filters, seed: newSeed() }).deck.pairs;
    openRound();
  }
  playForm.addEventListener('submit', (event) => {
    event.preventDefault();
    syncCounts();
    session = { players: playersInput.valueAsNumber, undercovers: Number(undercoversInput.value), filters: filters(playForm) };
    freshDeck();
  });

  function renderCard(shouldFocus = true) {
    const face = phase === 'face';
    const position = { seat: seat + 1, players: round.players };
    const content = el('div', 'upl-private');
    const title = el('h2', '', t(face ? 'private_card' : 'handoff', position));
    const shown = face ? el('strong', 'upl-secret', playerWord(round, seat, lang)) : cardArt.cloneNode();
    content.append(el('p', 'upl-stage-meta', t('handoff_progress', position)), title, shown);
    if (!face) {
      content.append(button(t('reveal'), () => { phase = 'face'; renderCard(); }, 'focus'));
    } else {
      const last = seat + 1 === round.players;
      content.append(button(t(last ? 'hide_last' : 'hide_pass'), () => {
        seat++;
        if (last) { phase = 'vote'; renderVote(); }
        else { phase = 'handoff'; renderCard(); }
      }, last ? 'check' : 'arrow-left-right'));
    }
    content.append(button(t('quit'), quit, undefined, 'upl-link-button'));
    updateStage(content, shouldFocus ? (face ? shown : title) : null);
  }

  function renderVote() {
    const content = el('div', 'upl-round');
    const title = el('h2', '', t('vote_title'));
    content.append(title);
    if (lastVoted === null) content.append(el('p', '', t('go_first', { seat: starter + 1 })));
    else {
      content.append(el('p', '', t('voted_out', { seat: lastVoted + 1, role: t(round.minority.has(lastVoted) ? 'undercover' : 'civilian') })));
      if (round.eliminated.length > 1) content.append(el('p', 'upl-stage-meta', t('remaining_out', { players: round.eliminated.map((id) => id + 1).join(', ') })));
      content.append(el('p', '', t('continue_clues')));
    }
    const form = el('form', 'upl-vote');
    const choices = el('fieldset', 'upl-vote-choices');
    const options = el('div', 'upl-vote-options');
    for (let v = 0; v < round.players; v++) {
      if (round.eliminated.includes(v)) continue;
      const input = el('input');
      Object.assign(input, { id: `upl-vote-${v}`, type: 'radio', name: 'seat', value: String(v), required: true });
      const label = el('label', '', t('player', { seat: v + 1 }));
      label.htmlFor = input.id;
      options.append(input, label);
    }
    choices.append(el('legend', '', t('choose_player')), options);
    const actions = el('div', 'upl-round-actions');
    const submit = el('button', 'kt-button upl-stage-button');
    submit.type = 'submit';
    submit.append(icon('check'), t('record_vote'));
    actions.append(submit, button(t('quit'), quit, undefined, 'upl-link-button'));
    form.append(choices, actions);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      lastVoted = Number(form.elements.seat.value);
      round = eliminatePlayer(round, lastVoted);
      if (round.winner) { phase = 'result'; renderResult(); }
      else renderVote();
    });
    content.append(form);
    updateStage(content, title);
  }

  function renderResult() {
    const content = el('div', 'upl-round');
    const title = el('h2', '', t(round.winner === 'civilians' ? 'civilians_win' : 'undercover_win'));
    const words = el('dl', 'upl-result-words');
    ['civilian_word', 'undercover_word'].forEach((key, i) => {
      const term = el('div');
      term.append(el('dt', '', t(key)), el('dd', '', round.pair.words[lang][i === 0 ? 1 - round.minorityWord : round.minorityWord]));
      words.append(term);
    });
    const speaker = [...round.minority].sort((a, b) => a - b).map((id) => t('player', { seat: id + 1 }));
    const actions = el('div', 'upl-round-actions');
    const hasNext = session.queue.length > 0;
    actions.append(button(t(hasNext ? 'next' : 'reshuffle'), hasNext ? openRound : freshDeck, 'refresh-cw'),
      button(t('settings'), quit, undefined, 'upl-link-button'));
    content.append(title, words, el('p', '', t('who_undercover', { players: speaker.join(lang === 'en' ? ', ' : '、') })), actions);
    updateStage(content, title);
  }

  function coverCard() {
    if (phase === 'face') { phase = 'handoff'; renderCard(false); }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) coverCard(); });
  window.addEventListener('pagehide', coverCard);
}

async function load() {
  const error = q('[data-upl-error]');
  error.hidden = true;
  try {
    const pool = await fetchJson(new URL('./pairs.json', import.meta.url), { timeout: null });
    mount(readPool(pool));
  } catch (cause) {
    console.error('Undercover Pair Lab', cause);
    const message = el('p', 'upl-error', t('load_error'));
    message.setAttribute('role', 'alert');
    error.replaceChildren(message, button(t('retry'), load, 'refresh-cw', 'kt-button'));
    error.hidden = false;
  }
}

load();
