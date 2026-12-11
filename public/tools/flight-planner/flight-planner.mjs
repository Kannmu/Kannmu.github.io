import { choice, snapshotQuery, text as textParam } from '../shared/data-query.mjs';
import { createToolIcon, toolStorage } from '../shared/runtime.js?v=2';
import { CURRENCIES, RADII, createIndex, externalSearch, fareKey, findPlaces, getPlan, localDate, placeName, sortByFare, validFare } from './planner.mjs';

const root = document.querySelector('[data-flight-planner]');
const $ = (selector, scope = root) => scope.querySelector(selector);
const $$ = (selector, scope = root) => [...scope.querySelectorAll(selector)];
const lang = document.documentElement.lang;
const text = JSON.parse($('[data-fp-copy]').textContent);
const t = (key, args = {}) => text[key].replace(/\{(\w+)\}/g, (_, id) => args[id] ?? '');
const number = new Intl.NumberFormat(lang);
const dateFormat = new Intl.DateTimeFormat(lang, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
const region = new Intl.DisplayNames([lang], { type: 'region' });
const storage = toolStorage('flight-planner');
const icons = root.dataset.iconUrl || $('svg use').getAttribute('href').split('#')[0];
const icon = (name) => createToolIcon(icons, name);
const form = $('[data-fp-form]');
const controls = form.elements;
const results = $('[data-fp-results]');
const message = $('[data-fp-message]');
const sides = ['from', 'to'];
const groups = ['exact', 'nearby'];
const prices = new Map(Object.entries(storage.get('fares', {}) ?? {}).filter(([, price]) => validFare(price)).slice(-240));
let globe;
let index;
let mapSide = 'from';
let current;
let currentTab = 'exact';
let composing = false;

const node = (tag, className, content) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (content !== undefined) el.textContent = content;
  return el;
};

function link(href, label, className) {
  const anchor = node('a', className);
  anchor.href = href;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.append(label, icon('arrow-up-right'));
  return anchor;
}

function label(place) {
  const name = placeName(place, lang);
  return place.kind === 'airport' ? `${place.code} · ${name}` : name;
}

function cityLabel(airport) {
  return placeName(airport.city ?? airport, lang);
}

function announce(value = '', error = false) {
  message.textContent = value;
  message.dataset.tone = error ? 'error' : '';
}

function setMapSide(side) {
  mapSide = side;
  for (const button of $$('[data-fp-pick]')) button.setAttribute('aria-pressed', button.dataset.fpPick === side);
}

const places = Object.fromEntries(sides.map((side) => {
  const group = $(`[data-fp-place="${side}"]`);
  return [side, { group, input: $('input', group), menu: $('ul', group), choices: [], active: -1, selected: null }];
}));

function closeMenu(side) {
  const { input, menu } = places[side];
  places[side].active = -1;
  input.setAttribute('aria-expanded', 'false');
  input.removeAttribute('aria-activedescendant');
  menu.hidden = true;
}

function choose(side, place, { update = true, fit = true } = {}) {
  places[side].selected = place;
  places[side].input.value = place ? label(place) : '';
  places[side].input.removeAttribute('aria-invalid');
  closeMenu(side);
  if (update) {
    updateMap(fit);
    syncResults();
    announce();
  }
}

function updateMap(fit = true) {
  for (const side of sides) {
    const { selected } = places[side];
    $(`[data-fp-map-route="${side}"]`).textContent = selected?.code || placeName(selected, lang) || '…';
  }
  globe?.setRoute(places.from.selected, places.to.selected, { fit });
}

function options(side) {
  const state = places[side];
  const typed = state.input.value.trim();
  state.active = -1;
  state.input.removeAttribute('aria-activedescendant');
  state.choices = typed ? findPlaces(index, typed) : ['nanjing', 'new-york', 'shenzhen', 'london', 'tokyo', 'sydney'].map((id) => index.places.get(`city:${id}`));
  state.menu.replaceChildren();
  for (const [i, place] of state.choices.entries()) {
    const row = node('li', 'fp-option');
    row.id = `${state.menu.id}-${i}`;
    row.role = 'option';
    row.setAttribute('aria-selected', 'false');
    const labelBox = node('span', 'fp-option-title');
    labelBox.append(node('b', '', placeName(place, lang)), node('small', '', [t(place.kind), /^[A-Z]{2}$/.test(place.country) ? region.of(place.country) : ''].filter(Boolean).join(' · ')));
    row.append(labelBox, node('span', 'fp-option-type', place.codes.join(' · ')));
    row.addEventListener('pointerdown', (event) => { if (event.button === 0) event.preventDefault(); });
    row.addEventListener('click', () => choose(side, place));
    state.menu.append(row);
  }
  if (!state.choices.length) {
    const empty = node('li', 'fp-option-empty', t('noMatch'));
    empty.role = 'option';
    empty.setAttribute('aria-disabled', 'true');
    state.menu.append(empty);
  }
  state.menu.hidden = false;
  state.input.setAttribute('aria-expanded', 'true');
}

function activateOption(state, offset) {
  if (!state.choices.length) return;
  state.active = state.active < 0 && offset < 0 ? state.choices.length - 1 : (state.active + offset + state.choices.length) % state.choices.length;
  [...state.menu.children].forEach((row, i) => row.setAttribute('aria-selected', i === state.active));
  const active = state.menu.children[state.active];
  state.input.setAttribute('aria-activedescendant', active.id);
  active.scrollIntoView({ block: 'nearest' });
}

function resolvePlace(side) {
  const state = places[side];
  if (state.selected && label(state.selected) === state.input.value) return state.selected;
  state.selected = null;
  const typed = state.input.value.trim().toLocaleLowerCase(lang);
  if (!typed) return null;
  const matches = findPlaces(index, typed).filter((place) => [place.name, place.zh, place.code, ...(place.aliases ?? [])].some((name) => name?.toLocaleLowerCase(lang) === typed));
  if (matches.length === 1) choose(side, matches[0], { update: false });
  return state.selected;
}

function dateInRange(value, min, max) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= min && value <= max;
}

function formattedDates() {
  // Native date inputs expose UTC calendar days; UTC formatting prevents a local time-zone shift.
  const start = controls.depart.valueAsDate;
  const end = controls.returnDate.disabled ? null : controls.returnDate.valueAsDate;
  if (!start) return '';
  if (!end || end < start) return dateFormat.format(start);
  return dateFormat.formatRange?.(start, end) ?? `${dateFormat.format(start)} – ${dateFormat.format(end)}`;
}

function renderDates() {
  $('[data-fp-readable-dates]').textContent = formattedDates();
}

function updateDates() {
  const round = controls.trip.value === 'round';
  $('[data-fp-return]').hidden = !round;
  $('[data-fp-dates]').classList.toggle('fp-dates--round', round);
  controls.returnDate.disabled = !round;
  controls.returnDate.min = controls.depart.value || controls.depart.min;
  if (!dateInRange(controls.returnDate.value, controls.returnDate.min, controls.returnDate.max)) {
    controls.returnDate.value = controls.depart.value || localDate(28);
  }
  renderDates();
}

function selectTab(group, focus = false) {
  currentTab = group;
  for (const name of groups) {
    const tab = $(`[data-fp-tab="${name}"]`);
    tab.setAttribute('aria-selected', String(name === group));
    tab.tabIndex = name === group ? 0 : -1;
    $(`[data-fp-panel="${name}"]`).hidden = name !== group;
    if (focus && name === group) tab.focus();
  }
}

function writeFare(key, price) {
  prices.delete(key);
  if (validFare(price)) prices.set(key, price);
  while (prices.size > 240) prices.delete(prices.keys().next().value);
  storage.set('fares', Object.fromEntries(prices));
}

function resultRow(pair, group) {
  const { settings, from, to } = current;
  const fromAirport = index.codes.get(pair.from);
  const toAirport = index.codes.get(pair.to);
  const row = node('li', 'fp-route-row');
  const id = `${group}-${pair.from}-${pair.to}`;
  row.dataset.route = `${pair.from}-${pair.to}`;
  const route = node('div', 'fp-row-route');
  const codes = node('div', 'fp-row-codes');
  codes.append(node('b', 'fp-code-from', pair.from), icon('plane'), node('b', 'fp-code-to', pair.to));
  const names = node('p', 'fp-row-cities', t('formatRoute', { from: cityLabel(fromAirport), to: cityLabel(toAirport) }));
  names.title = `${fromAirport.name} / ${toAirport.name}`;
  route.append(codes, names);
  const distances = [];
  if (pair.fromKm) distances.push(t('closeBy', { km: pair.fromKm, place: placeName(from, lang) }));
  if (pair.toKm) distances.push(t('closeBy', { km: pair.toKm, place: placeName(to, lang) }));
  if (distances.length) route.append(node('p', 'fp-distance', distances.join(' · ')));

  const key = fareKey(pair, settings);
  const saved = prices.get(key);
  const fare = node('form', 'fp-fare');
  const input = Object.assign(node('input', 'kt-field'), { type: 'number', min: '0.000001', max: '1000000000', step: 'any', placeholder: '—', value: saved ?? '', id: `fp-fare-${id}` });
  input.setAttribute('aria-label', `${t('notePrice')} (${settings.currency}): ${pair.from} → ${pair.to}`);
  const amount = node('div', 'fp-fare-amount');
  amount.append(node('span', '', settings.currency), input);
  const save = Object.assign(node('button', 'kt-button fp-fare-save'), { type: 'submit', title: t('save') });
  save.setAttribute('aria-label', t('save'));
  save.append(icon('check'));
  fare.append(amount, save);
  if (saved) {
    const clear = Object.assign(node('button', 'kt-button fp-fare-clear'), { type: 'button', title: t('clear') });
    clear.setAttribute('aria-label', t('clear'));
    clear.append(icon('x'));
    clear.addEventListener('click', () => {
      writeFare(key);
      renderPanel(group);
      $(`#${input.id}`).focus({ preventScroll: true });
    });
    fare.append(clear);
    row.dataset.ranked = '';
  }
  fare.addEventListener('submit', (event) => {
    event.preventDefault();
    const price = input.valueAsNumber;
    if (!validFare(price) && input.value) return;
    writeFare(key, price);
    renderPanel(group);
    $(`#${input.id}`).focus({ preventScroll: true });
  });
  const check = link(externalSearch(pair, settings), t('openFare'), 'fp-fare-link');
  check.title = `Skyscanner · ${pair.from} → ${pair.to}`;
  check.setAttribute('aria-label', `${t('openFare')}: ${pair.from} → ${pair.to} · Skyscanner`);
  row.append(route, fare, check);
  return row;
}

function renderPanel(group) {
  const panel = $(`[data-fp-panel="${group}"]`);
  const { plan, settings, filters } = current;
  const pairs = plan[group];
  panel.replaceChildren();
  if (!pairs.length) {
    panel.append(node('p', 'fp-empty', group === 'exact' ? t('matchEmpty') : t(settings.radius ? 'nearbyEmpty' : 'nearbyOff')));
    return;
  }
  const shown = pairs.filter((pair) => group === 'exact' || sides.every((side) => !filters[side] || pair[side] === filters[side]));
  const recorded = shown.filter((pair) => prices.has(fareKey(pair, settings))).length;
  const header = node('div', 'fp-panel-head');
  const count = node('p', 'fp-panel-count', t('options', { count: shown.length }) + (recorded ? ` · ${t('ranked', { count: recorded })}` : ''));
  count.setAttribute('role', 'status');
  header.append(count);
  if (group === 'nearby') {
    const filtersUi = node('div', 'fp-filters');
    for (const side of sides) {
      const title = $(`label[for="fp-${side}"]`).textContent;
      const select = node('select', 'kt-field');
      select.id = `fp-filter-${side}`;
      select.setAttribute('aria-label', title);
      select.append(new Option(title, ''));
      for (const code of new Set(pairs.map((pair) => pair[side]))) select.append(new Option(`${code} · ${cityLabel(index.codes.get(code))}`, code));
      select.value = filters[side];
      select.addEventListener('change', () => {
        filters[side] = select.value;
        renderPanel(group);
        $(`#${select.id}`).focus({ preventScroll: true });
      });
      filtersUi.append(select);
    }
    header.append(filtersUi);
  }
  panel.append(header);
  if (group === 'nearby' && plan.exact[0]) panel.append(link(externalSearch(plan.exact[0], settings, true), t('wideSearch'), 'fp-wide-search'));
  if (!shown.length) panel.append(node('p', 'fp-empty', t('noPair')));
  else {
    const list = node('ol', 'fp-route-list');
    list.append(...sortByFare(shown, settings, prices).map((pair) => resultRow(pair, group)));
    panel.append(list);
  }
}

function readSettings() {
  return {
    depart: controls.depart.value,
    returnDate: controls.trip.value === 'round' ? controls.returnDate.value : '',
    radius: Number(controls.radius.value), adults: Number(controls.adults.value),
    currency: controls.currency.value, nonstop: controls.nonstop.checked,
  };
}

function syncResults() {
  if (!current || results.hidden) return;
  const dirty = sides.some(side => places[side].selected !== current[side]) ||
    Object.entries(readSettings()).some(([key, value]) => current.settings[key] !== value);
  $('[data-fp-stale]').hidden = !dirty;
}

function planRoutes({ interactive = false } = {}) {
  if (composing) return;
  const from = resolvePlace('from');
  const to = resolvePlace('to');
  if (!from || !to) {
    if (!interactive) return;
    const input = places[from ? 'to' : 'from'].input;
    input.setAttribute('aria-invalid', 'true');
    announce(t('pickBoth'), true);
    input.focus();
    return;
  }
  updateMap(false);
  closeMenu('from');
  closeMenu('to');
  const settings = readSettings();
  const departOk = dateInRange(settings.depart, controls.depart.min, controls.depart.max);
  const returnOk = controls.trip.value !== 'round' || dateInRange(settings.returnDate, settings.depart, controls.returnDate.max);
  if (!departOk || !returnOk) {
    if (interactive) {
      announce(t('badDate'), true);
      (departOk ? controls.returnDate : controls.depart).focus();
    }
    return;
  }
  const plan = getPlan(index, from.id, to.id, settings.radius);
  if (!plan) {
    if (interactive) { announce(t('distinct'), true); places.to.input.focus(); }
    return;
  }
  current = { plan, settings, from, to, filters: { from: '', to: '' } };
  updateMap(interactive);
  $('[data-fp-summary]').textContent = t('formatRoute', { from: placeName(from, lang), to: placeName(to, lang) });
  $('[data-fp-result-dates]').textContent = t('dates', { dates: formattedDates(), adults: settings.adults === 1 ? t('adult') : t('adults', { count: settings.adults }) });
  for (const group of groups) {
    $(`[data-fp-total="${group}"]`).textContent = number.format(plan[group].length);
    renderPanel(group);
  }
  results.hidden = false;
  syncResults();
  selectTab(!plan.exact.length && plan.nearby.length ? 'nearby' : 'exact');
  announce();
  if (interactive) {
    storage.set('settings', { ...settings, from: from.id, to: to.id });
    $('#fp-results-heading').focus();
  }
}

function initForm() {
  const saved = storage.get('settings') ?? {};
  controls.depart.min = localDate();
  controls.depart.max = localDate(365);
  controls.returnDate.max = controls.depart.max;
  const fallback = { from: 'city:nanjing', to: 'city:new-york' };
  for (const side of sides) {
    choose(side, index.places.get(saved[side]) ?? index.places.get(fallback[side]), { update: false });
    const state = places[side];
    state.input.addEventListener('focus', () => { setMapSide(side); });
    state.input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== state.input) closeMenu(side); }, 170));
    state.input.addEventListener('input', (event) => {
      state.selected = null;
      state.input.removeAttribute('aria-invalid');
      updateMap(false);
      syncResults();
      announce();
      if (!composing && !event.isComposing) options(side);
    });
    state.input.addEventListener('compositionstart', () => {
      composing = true;
      closeMenu(side);
    });
    state.input.addEventListener('compositionend', () => {
      composing = false;
      if (document.activeElement === state.input) options(side);
    });
    state.input.addEventListener('keydown', (event) => {
      if (composing || event.isComposing || event.keyCode === 229) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (state.menu.hidden) options(side);
        activateOption(state, event.key === 'ArrowDown' ? 1 : -1);
      } else if (event.key === 'Enter' && !state.menu.hidden && state.choices.length) {
        event.preventDefault();
        choose(side, state.choices[Math.max(0, state.active)]);
      } else if (event.key === 'Escape' && !state.menu.hidden) {
        event.preventDefault();
        closeMenu(side);
      }
    });
  }
  controls.depart.value = dateInRange(saved.depart, controls.depart.min, controls.depart.max) ? saved.depart : localDate(28);
  controls.returnDate.value = saved.returnDate || localDate(35);
  controls.trip.value = saved.returnDate && dateInRange(saved.returnDate, controls.depart.value, controls.returnDate.max) ? 'round' : 'one';
  controls.radius.value = RADII.includes(saved.radius) ? saved.radius : 200;
  controls.adults.value = Number.isInteger(saved.adults) && saved.adults >= 1 && saved.adults <= 6 ? saved.adults : 1;
  controls.nonstop.checked = saved.nonstop === true;
  controls.currency.replaceChildren(...CURRENCIES.map((code) => new Option(code)));
  controls.currency.value = CURRENCIES.includes(saved.currency) ? saved.currency : lang === 'zh-CN' ? 'CNY' : 'USD';
  updateDates();
  controls.depart.addEventListener('input', renderDates);
  controls.returnDate.addEventListener('input', renderDates);
  controls.depart.addEventListener('change', updateDates);
  form.addEventListener('input', syncResults);
  form.addEventListener('change', (event) => {
    if (event.target.name === 'trip') updateDates();
    syncResults();
    if ([controls.depart, controls.returnDate].includes(event.target)) announce();
  });
  form.addEventListener('submit', (event) => { event.preventDefault(); planRoutes({ interactive: true }); });
  $('[data-fp-swap]').addEventListener('click', () => {
    const { input: a, selected: from } = places.from;
    const { input: b, selected: to } = places.to;
    const left = a.value;
    const right = b.value;
    choose('from', to, { update: false });
    choose('to', from, { update: false });
    if (!to) a.value = right;
    if (!from) b.value = left;
    updateMap();
    syncResults();
    announce();
  });
  for (const tab of $$('[data-fp-tab]')) {
    tab.addEventListener('click', () => selectTab(tab.dataset.fpTab));
    tab.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      selectTab(event.key === 'Home' ? 'exact' : event.key === 'End' ? 'nearby' : currentTab === 'exact' ? 'nearby' : 'exact', true);
    });
  }
  for (const button of $$('[data-fp-pick]')) button.addEventListener('click', () => setMapSide(button.dataset.fpPick));
  for (const button of $$('[data-fp-zoom]')) button.addEventListener('click', () => globe?.zoom(Number(button.dataset.fpZoom)));
  $('[data-fp-fit]').addEventListener('click', () => globe?.fit());
  $('[data-fp-fieldset]').disabled = false;
  planRoutes();
}

function deadline() {
  const ms = 8_000;
  if (typeof AbortSignal.timeout === 'function') return { signal: AbortSignal.timeout(ms), clear() {} };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException('Timed out', 'TimeoutError')), ms);
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

function prepareGlobe() {
  const stage = $('[data-fp-stage]');
  const image = $('[data-fp-poster]');
  const status = $('[data-fp-map-status]');
  const start = $('[data-fp-load-map]');
  const mapControls = $$('[data-fp-map-controls]');
  let started = false;

  function showMap(ready) {
    const inMap = mapControls.some(control => control.contains(document.activeElement));
    stage.parentElement.toggleAttribute('data-map-ready', ready);
    for (const control of mapControls) control.hidden = !ready;
    status.textContent = ready ? '' : t('mapUnavailable');
    if (inMap && !ready) status.focus({ preventScroll: true });
  }

  async function load() {
    if (started) return;
    started = true;
    start.setAttribute('aria-disabled', 'true');
    status.textContent = t('mapLoading');
    const { signal, clear } = deadline();
    function fail() {
      if (document.activeElement === start) status.focus({ preventScroll: true });
      start.hidden = true;
      showMap(false);
    }
    signal.addEventListener('abort', fail, { once: true });
    try {
      const [{ createGlobe }] = await Promise.all([import('./globe.mjs'), image.decode()]);
      if (signal.aborted) return;
      globe = await createGlobe(stage, {
        signal,
        image,
        airports: index.airports,
        describe: (place) => placeName(place, lang),
        describeAirport: (airport) => placeName(airport, lang),
        avoid: $$('.fp-heading, .fp-globe-actions, .fp-map-endpoints, .fp-atlas-route'),
        onAvailability: showMap,
        onPick: (place) => {
          choose(mapSide, place, { fit: false });
          announce(t('placePicked', { place: label(place) }));
          if (mapSide === 'from') setMapSide('to');
        },
      });
      updateMap();
      showMap(true);
      if (document.activeElement === start) $('[data-fp-fit]').focus({ preventScroll: true });
      start.hidden = true;
    } catch (error) {
      if (!signal.aborted) {
        console.warn('Flight Planner: interactive map unavailable.', error);
        fail();
      }
    } finally {
      signal.removeEventListener('abort', fail);
      clear();
    }
  }

  start.hidden = false;
  start.addEventListener('click', load);
  // Search stays usable without downloading the 3D engine on a small or metered screen.
  if (!matchMedia('(min-width: 761px) and (pointer: fine)').matches || navigator.connection?.saveData) return;
  const whenIdle = (globalThis.requestIdleCallback ?? ((callback) => setTimeout(callback, 150))).bind(globalThis);
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      whenIdle(load, { timeout: 1800 });
    });
    observer.observe(stage);
  } else {
    whenIdle(load, { timeout: 1800 });
  }
}

const fallbackLinks = $('[data-fp-fallback]');
const { signal, clear } = deadline();
fallbackLinks.hidden = true;
announce(t('loading'));
try {
  const response = await fetch(new URL('./airports.json', import.meta.url), { signal });
  if (!response.ok) throw new Error(`Airport data HTTP ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data?.airports) || !data.airports.length) throw new Error('Empty or invalid airport dataset');
  index = createIndex(data);
  snapshotQuery({
    name: 'kannmu_flight_planner_search_airports', description: 'Resolve a city or airport name or IATA code to a place ID in the scheduled-service snapshot.',
    params: { query: { ...textParam(90), minLength: 1 } }, required: ['query'],
    fields: { id: 75, name: 140, kind: 10, code: 3, country: 3, airportCodes: 100 },
    select: ({ query }) => findPlaces(index, query, index.entries.length),
    row: (place) => ({ ...place, name: placeName(place, lang), airportCodes: place.codes.join(', ') }),
  });
  snapshotQuery({
    name: 'kannmu_flight_planner_plan', description: 'Compare exact and nearby airport pairs using two place IDs, without fetching or exposing live fares or private price notes.',
    params: { from: textParam(75, 'Origin place ID from the airport search.'), to: textParam(75, 'Destination place ID from the airport search.'),
      radiusKm: { type: 'integer', enum: RADII }, group: choice(['exact', 'nearby', 'all']) }, required: ['from', 'to'],
    fields: { from: 3, to: 3, fromKm: 'integer', toKm: 'integer', group: 10 },
    select: ({ from, to, radiusKm = 0, group = 'all' }) => {
      const plan = getPlan(index, from, to, radiusKm);
      if (!plan) throw new RangeError('Select two distinct, valid airport or city IDs.');
      return groups.filter((key) => group === 'all' || group === key).flatMap((key) => plan[key].map((pair) => ({ ...pair, group: key })));
    },
  });
  initForm();
  $('[data-fp-count]').textContent = number.format(index.airports.length);
  $('.fp-airport-count').hidden = false;
  announce();
  prepareGlobe();
} catch (error) {
  $('[data-fp-fieldset]').disabled = true;
  results.hidden = true;
  console.warn('Flight Planner: airport search unavailable.', error);
  announce(t(signal.aborted ? 'timedOut' : 'failed'), true);
  fallbackLinks.hidden = false;
} finally {
  clear();
}
