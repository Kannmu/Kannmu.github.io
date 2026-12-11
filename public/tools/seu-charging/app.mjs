import { choice, integer, snapshotQuery, text } from '../shared/data-query.mjs';
import { toolStorage } from '../shared/runtime.js';
import { createCopyFeedback } from '../shared/copy-feedback.mjs';
import { createRequestBudget } from '../shared/request-budget.mjs';
import { CAMPUS_INTERVAL, GLOBAL_INTERVAL, bestFree, boxNumber, fetchSnapshot, filterSites, isStale, matchingBox, recommendBox } from './core.mjs';

const board = document.querySelector('[data-charge-board]');
const $ = (key) => board.querySelector(`[data-${key}]`);
const config = JSON.parse($('config').textContent);
const copy = JSON.parse($('copy').textContent);
const places = JSON.parse($('places').textContent) ?? {};
const campuses = new Map(config.campuses.map((item) => [item.id, item]));
const localeMenu = document.querySelector('[data-kt-languages]');
const localeLinks = [...localeMenu.querySelectorAll('[data-tool-locale]')];
const routes = new Map(localeLinks.map((a) => [a.dataset.toolLocale, new URL(a.href)]));
const stash = toolStorage('seu-charging');
const stored = stash.get('saved-sites', {});
const saved = new Map([...campuses.keys()].map((id) => [id, new Set(
  Array.isArray(stored?.[id]) ? stored[id].filter((name) => typeof name === 'string').slice(0, 150) : [],
)]));
const snapshots = new Map();
const selections = new Map();
const errors = new Map();
const tones = { free: 'circle-check', busy: 'clock', fault: 'triangle-alert', unknown: 'circle-minus' };
const params = new URL(location.href).searchParams;
let campus = campuses.has(params.get('campus')) ? params.get('campus') : config.campuses[0].id;
let needed = Number(params.get('need'));
if (![1, 2, 3, 4].includes(needed)) needed = 1;
let view = 'all';
let active = null;
let recommendation = null;
let inFlight = null;
let once = true;
let lang, t, number, padded, sourceTime;
let shareTarget = null;
const shareButton = $('share');
const sharePanel = $('share-panel');
const shareLink = $('share-link');
const shareMessage = $('share-message');
const share = createCopyFeedback({
  status: shareMessage, field: shareLink, reveal: sharePanel,
  copied: () => t.copied, manual: () => t.copy_manual ?? t.copy_link, clearAfter: 2400,
});
let storage;
try { storage = window.localStorage; } catch { /* In-memory fallback. */ }
const budget = createRequestBudget({
  namespace: 'kannmu:seu-charging:v1', interval: CAMPUS_INTERVAL, gap: GLOBAL_INTERVAL,
  storage, locks: navigator.locks,
});
selections.set(campus, { site: params.get('station'), box: params.get('box') });

snapshotQuery({
  name: 'kannmu_seu_charging_search', description: 'Find suitable e-bike charging boxes in this page’s last loaded public campus snapshot. This does not refresh the feed.',
  params: { campus: choice(campuses.keys()), query: text(), needed: integer(1, 4) },
  fields: { site: 180, address: 160, box: 40, free: 'integer', busy: 'integer', fault: 'integer', unknown: 'integer', totalOutlets: 'integer' },
  metadata: { campus: 40, availability: 20, observedAt: 32 },
  context: ({ campus: id = campus }) => {
    const snapshot = snapshots.get(id);
    return { campus: id, availability: !snapshot ? 'not_loaded' : isStale(snapshot) || errors.has(id) ? 'stale' : 'reported',
      observedAt: snapshot ? new Date(snapshot.timestamp).toISOString() : null };
  },
  select: ({ campus: id = campus, query = '', needed = 1 }) => {
    const snapshot = snapshots.get(id);
    return filterSites(snapshot?.sites ?? [], { query, needed, aliases: places[id] }).flatMap((site) => {
      const match = recommendBox([site], needed, query);
      return match ? [{ site: site.name, address: site.address, box: match.box.label, ...match.box.counts, totalOutlets: match.box.counts.total }] : [];
    });
  },
});

const svgNs = 'http://www.w3.org/2000/svg';
const isolate = (value) => `\u2068${value}\u2069`;
const hasHan = (name) => /\p{Script=Han}/u.test(name);
const values = (key, fields) => t[key].replace(/\{(\w+)\}/g, (_, name) => fields[name]);
const localized = (key, fields) => values(key, Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, isolate(number.format(value))])));
const nameFor = (site) => places[campus]?.[site.name]?.[lang] ?? site.name;
const boxFor = (box) => {
  const numeric = boxNumber(box.label);
  return values('box_name', { value: isolate(numeric === null ? box.label : number.format(numeric)) });
};

function el(tag, className, value) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (value !== undefined) element.textContent = value;
  return element;
}

function icon(id) {
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(svgNs, 'use');
  use.setAttribute('href', `${board.dataset.icons}#${id}`);
  svg.append(use);
  return svg;
}

function locality(site, className) {
  const label = el('bdi', className, nameFor(site));
  label.lang = label.textContent === site.name && hasHan(site.name) ? 'zh-CN' : lang;
  return label;
}

function meter(target, counts) {
  target.replaceChildren(...Object.keys(tones).filter((key) => counts?.[key]).map((key) => {
    const segment = el('span');
    segment.dataset.tone = key;
    segment.style.flexGrow = counts[key];
    return segment;
  }));
}

function syncLocaleLinks() {
  const current = new URL(location.href);
  for (const link of localeLinks) {
    const dest = new URL(routes.get(link.dataset.toolLocale));
    dest.search = current.search;
    dest.hash = current.hash;
    link.href = dest.href;
    if (link.dataset.toolLocale === lang) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

function applyLanguage(code) {
  share.reset({ manualValue: sharePanel.hidden ? undefined : shareLink.value });
  shareMessage.textContent = '';
  lang = code;
  t = copy[lang];
  const numberingSystem = lang === 'ar' ? 'arab' : 'latn';
  number = new Intl.NumberFormat(lang, { numberingSystem, useGrouping: true });
  padded = new Intl.NumberFormat(lang, { numberingSystem, minimumIntegerDigits: 2, useGrouping: false });
  sourceTime = new Intl.DateTimeFormat(lang, {
    numberingSystem, timeZone: 'Asia/Shanghai', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  document.documentElement.lang = lang;
  document.documentElement.dir = t.direction;
  document.title = t.title;
  for (const item of board.querySelectorAll('[data-seu-text]')) item.textContent = t[item.dataset.seuText];
  for (const item of board.querySelectorAll('[data-seu-label]')) item.setAttribute('aria-label', t[item.dataset.seuLabel]);
  for (const item of board.querySelectorAll('[data-seu-title]')) item.title = t[item.dataset.seuTitle];
  $('search').placeholder = t[$('search').dataset.seuPlaceholder];
  for (const item of document.querySelectorAll('[data-kt-copy]')) {
    if (t.shell[item.dataset.ktCopy]) item.textContent = t.shell[item.dataset.ktCopy];
  }
  for (const item of document.querySelectorAll('[data-kt-label]')) item.setAttribute('aria-label', t.shell[item.dataset.ktLabel]);
  const isChinese = lang === 'zh-CN';
  const siteHome = new URL(isChinese ? '../../zh/' : '../../', routes.get('en'));
  const toolHome = new URL('tools/', siteHome);
  const brand = document.querySelector('.site-header .brand');
  if (brand) {
    brand.href = siteHome.href;
    brand.setAttribute('aria-label', isChinese ? '涵无' : 'Kannmu');
    const brandName = brand.querySelector('.brand__name');
    if (brandName) brandName.textContent = isChinese ? '涵无' : 'Kannmu';
  }
  const nav = document.querySelector('#siteNav');
  if (nav) {
    const labels = isChinese
      ? ['首页', '关于', '文章', '工具', '游戏', '训练场', '摄影']
      : ['Home', 'About', 'Articles', 'Tools', 'Games', 'Gyms', 'Photography'];
    const destinations = ['/', '/about/', '/archive/', '/tools/', '/games/', '/gyms/', '/portfolio/'];
    nav.setAttribute('aria-label', isChinese ? '主导航' : 'Primary navigation');
    [...nav.querySelectorAll('a')].slice(0, destinations.length).forEach((link, index) => {
      const destination = destinations[index];
      link.href = new URL(`${isChinese ? '/zh' : ''}${destination}`, location.origin).href;
      link.title = labels[index];
      const label = link.querySelector('span');
      if (label) label.textContent = labels[index];
      if (destination === '/tools/') link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  const languageLabel = t.shell.language;
  const localeSummary = localeMenu.querySelector('summary');
  if (localeSummary) {
    localeSummary.setAttribute('aria-label', languageLabel);
    const label = localeSummary.querySelector('span');
    if (label) label.textContent = languageLabel;
  }
  const skip = document.querySelector('.skip-link');
  if (skip) skip.textContent = t.shell.skip;
  const privacy = document.querySelector('[data-kt-privacy-link]');
  if (privacy) privacy.href = new URL('privacy/', siteHome).href;
  const downloads = document.querySelector('[data-kt-data-link]');
  if (downloads) downloads.href = new URL('datasets/', toolHome).href;
  for (const control of document.querySelectorAll('[data-kt-copy]')) {
    const value = t.shell[control.dataset.ktCopy];
    if (value) control.textContent = value;
  }
  for (const [selector, label] of [
    ['#navBurger', isChinese ? '导航菜单' : 'Navigation menu'],
    ['#searchOpen', isChinese ? '站内搜索' : 'Search site'],
    ['[data-site-sound]', isChinese ? '交互音效' : 'Interaction sounds'],
    ['#themeToggle', isChinese ? '站点深色模式' : 'Site dark mode'],
  ]) {
    const control = document.querySelector(selector);
    if (control) {
      control.setAttribute('aria-label', label);
      control.title = label;
    }
  }
  const search = document.querySelector('#searchPage');
  if (search) {
    const close = search.querySelector('#searchClose');
    if (close) {
      close.setAttribute('aria-label', isChinese ? '关闭搜索' : 'Close search');
      close.title = isChinese ? '关闭搜索' : 'Close search';
    }
    const searchLabel = search.querySelector('#search-label');
    if (searchLabel) searchLabel.textContent = isChinese ? '站内搜索' : 'Search site';
    const searchInput = search.querySelector('#search-input');
    if (searchInput) searchInput.placeholder = isChinese ? '试试 LaTeX、CalcFlow 或摄影' : 'Try LaTeX, CalcFlow, or photography';
    const retry = search.querySelector('[data-search-retry]');
    if (retry) retry.textContent = isChinese ? '重试' : 'Retry';
    const archive = search.querySelector('[data-search-archive]');
    if (archive) {
      archive.href = new URL(isChinese ? '/zh/archive/' : '/archive/', location.origin).href;
      archive.textContent = isChinese ? '浏览文章归档' : 'Browse article archive';
    }
  }
  document.querySelector('meta[name="description"]')?.setAttribute('content', t.description);
  const canonical = document.querySelector('link[rel="canonical"]');
  const alternate = document.querySelector(`link[rel="alternate"][hreflang="${lang}"]`);
  if (canonical && alternate) canonical.href = alternate.href;
  $('time').removeAttribute('datetime');
  syncLocaleLinks();
  render();
  updateControls();
}

function choiceUrl(choice) {
  const url = new URL(location.href);
  url.searchParams.set('campus', campus);
  for (const [key, value] of [['station', choice?.site?.name], ['box', choice?.box?.label], ['need', needed === 1 ? null : needed]]) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  return url;
}

function rememberRoute(choice = active) {
  history.replaceState(history.state, '', choiceUrl(choice));
  syncLocaleLinks();
}

function restoreListFocus(container, dataKey, value) {
  if (value !== undefined) [...container.querySelectorAll('button')].find((button) => button.dataset[dataKey] === value)?.focus({ preventScroll: true });
}

function renderSiteList(sites, total) {
  const list = $('sites');
  const focused = document.activeElement?.dataset.siteIndex;
  const favorites = saved.get(campus);
  list.replaceChildren(...sites.map((site) => {
    const item = el('li');
    const button = el('button', 'seu-site');
    button.type = 'button';
    button.dataset.siteIndex = site.index;
    button.setAttribute('aria-pressed', String(site === active?.site));
    const body = el('span', 'seu-site-main');
    const title = el('span', 'seu-site-title');
    title.append(locality(site, 'seu-site-name'));
    if (favorites.has(site.name)) title.append(icon('bookmark'));
    body.append(title);
    if (lang !== 'zh-CN' && nameFor(site) !== site.name) {
      const original = el('bdi', 'seu-local-name', site.name);
      original.lang = 'zh-CN';
      body.append(original);
    }
    body.append(el('span', 'seu-site-best', localized('best_box', { value: bestFree(site) })));
    const tally = el('span', 'seu-site-tally', localized('site_tally', site.counts));
    tally.dataset.tone = site.counts.free ? 'free' : 'busy';
    const strip = el('span', 'seu-meter');
    strip.setAttribute('aria-hidden', 'true');
    meter(strip, site.counts);
    button.append(body, tally, strip);
    item.append(button);
    return item;
  }));
  restoreListFocus(list, 'siteIndex', focused);
  $('match').textContent = localized('site_count', { shown: sites.length, total });
  $('sites-empty').hidden = sites.length > 0;
  $('empty').textContent = !total ? t.no_sites : view === 'saved' && !favorites.size ? t.no_saved : t.no_match;
  $('reset-filters').hidden = !total || (!($('search').value || view !== 'all'));
}

function renderDetail() {
  const site = active?.site;
  const box = active?.box;
  $('detail').hidden = !site;
  if (!site) return;
  $('site-name').replaceChildren(locality(site));
  $('site-original').hidden = lang === 'zh-CN' || nameFor(site) === site.name;
  $('site-original').textContent = site.name;
  const favorite = saved.get(campus).has(site.name);
  const save = $('save');
  save.setAttribute('aria-pressed', String(favorite));
  save.title = favorite ? t.unsave : t.save;
  save.setAttribute('aria-label', save.title);
  const boxList = $('boxes');
  const focused = document.activeElement?.dataset.boxIndex;
  boxList.replaceChildren(...site.chargers.map((item, index) => {
    const li = el('li');
    const button = el('button', 'seu-box');
    button.type = 'button';
    button.dataset.boxIndex = index;
    button.dataset.match = String(item.counts.free >= needed);
    button.setAttribute('aria-pressed', String(item === box));
    const label = el('span', 'seu-box-title');
    label.append(icon(item.counts.free >= needed ? 'circle-check' : 'plug'), el('bdi', '', boxFor(item)));
    button.append(label, el('span', 'seu-box-count', localized('box_free', { value: item.counts.free })));
    li.append(button);
    return li;
  }));
  restoreListFocus(boxList, 'boxIndex', focused);
  const revealKey = JSON.stringify([lang, campus, site.name, box?.label]);
  if (boxList.dataset.revealed !== revealKey) {
    boxList.dataset.revealed = revealKey;
    const chosen = boxList.querySelector('[aria-pressed="true"]');
    if (chosen) {
      const outer = boxList.getBoundingClientRect();
      const inner = chosen.getBoundingClientRect();
      if (inner.bottom > outer.bottom) boxList.scrollTop += inner.bottom - outer.bottom + 3;
      else if (inner.top < outer.top) boxList.scrollTop -= outer.top - inner.top + 3;
    }
  }
  $('selected-box').textContent = box ? boxFor(box) : '';
  const outlets = box?.outlets ?? [];
  $('box-tally').textContent = box ? localized('site_tally', box.counts) : '';
  const free = outlets.flatMap((status, index) => status === 'free' ? [number.format(index + 1)] : []);
  $('free-strip').hidden = !outlets.length || !free.length;
  $('free-numbers').textContent = free.join(' · ');
  $('outlets').replaceChildren(...outlets.map((status, index) => {
    const item = el('li', 'seu-outlet');
    item.dataset.tone = status;
    item.append(el('span', 'kt-visually-hidden', localized('outlet', { value: index + 1 })), el('bdi', 'seu-outlet-number', padded.format(index + 1)));
    item.querySelector('.seu-outlet-number').setAttribute('aria-hidden', 'true');
    const label = el('span', 'seu-outlet-state');
    label.append(icon(tones[status]), el('span', '', t[status]));
    item.append(label);
    return item;
  }));
  $('detail-empty').hidden = outlets.length > 0;
  $('detail-empty').textContent = t.no_sockets;
  const qr = config.qr_reference;
  $('box-qr').hidden = campus !== qr.campus || site.name !== qr.site || box?.label !== qr.box;
}

function render(preferQuery = false) {
  const snapshot = snapshots.get(campus);
  for (const button of board.querySelectorAll('[data-campus]')) {
    button.textContent = campuses.get(button.dataset.campus)[lang];
    button.setAttribute('aria-pressed', String(button.dataset.campus === campus));
  }
  for (const button of board.querySelectorAll('[data-need]')) {
    const value = Number(button.dataset.need);
    button.textContent = number.format(value);
    button.setAttribute('aria-label', localized('need_aria', { value }));
    button.setAttribute('aria-pressed', String(needed === value));
  }
  for (const button of board.querySelectorAll('[data-view]')) button.setAttribute('aria-pressed', String(button.dataset.view === view));
  for (const item of board.querySelectorAll('[data-count]')) {
    const key = item.dataset.count;
    const count = snapshot?.counts[key];
    item.textContent = count === undefined ? '–' : number.format(count);
    if (key === 'unknown') item.parentElement.hidden = !count;
  }
  meter($('campus-meter'), snapshot?.counts);
  $('workspace').hidden = !snapshot;
  const query = $('search').value;
  const sites = filterSites(snapshot?.sites ?? [], {
    query, needed: view === 'matching' ? needed : 0, saved: view === 'saved' ? saved.get(campus) : null, aliases: places[campus],
  });
  recommendation = recommendBox(sites, needed, query);
  const previous = selections.get(campus);
  const queryHit = preferQuery ? sites.find((site) => matchingBox(site, query) >= 0) : null;
  const site = queryHit ?? sites.find((item) => item.name === previous?.site) ?? sites[0];
  const exact = site && matchingBox(site, query);
  const defaultBox = site && recommendBox([site], 1)?.box;
  const remembered = site?.name === previous?.site ? site?.chargers.find((item) => item.label === previous?.box) : null;
  const box = (preferQuery && exact >= 0 ? site?.chargers[exact] : null) ?? remembered ?? (exact >= 0 ? site?.chargers[exact] : null) ?? defaultBox ?? site?.chargers[0];
  active = site ? { site, box } : null;
  // Refreshes can replace site objects while keeping the same share URL.
  const target = active ? choiceUrl(active).href : null;
  if (target !== shareTarget) {
    shareTarget = target;
    share.reset({ manualValue: target ?? undefined });
  }
  if (site && !query && !previous?.site) selections.set(campus, { site: site.name, box: box?.label });
  renderSiteList(sites, snapshot?.sites.length ?? 0);
  renderDetail();
  const pick = $('pick-name');
  if (recommendation) pick.replaceChildren(locality(recommendation.site));
  else pick.textContent = snapshot ? t.no_match_box : errors.has(campus) ? t[errors.get(campus)] : t.waiting;
  $('pick-box').hidden = !recommendation;
  if (recommendation) $('pick-box').textContent = `${boxFor(recommendation.box)} · ${localized('box_free', { value: recommendation.box.counts.free })}`;
  $('pick-action').hidden = !recommendation;
  $('planner').dataset.hasMatch = String(Boolean(recommendation));
}

function updateControls() {
  const snapshot = snapshots.get(campus);
  const error = errors.get(campus);
  const stale = snapshot && isStale(snapshot);
  const state = inFlight === campus ? 'loading' : error === 'rate_limited' ? error
    : error ? (snapshot ? 'cached' : 'unavailable') : stale ? 'stale' : snapshot ? 'reported' : 'waiting';
  const badge = $('freshness');
  badge.dataset.state = state;
  badge.textContent = t[state];
  const announcement = $('announce');
  if (announcement.textContent !== t[state]) announcement.textContent = t[state];
  $('planner').dataset.older = String(Boolean(stale || (snapshot && error)));
  $('pick-label').textContent = stale || (snapshot && error) ? t.previous_match : t.recommend;
  if (!snapshot) $('pick-name').textContent = t[state];
  $('timestamp').hidden = !snapshot;
  if (snapshot && $('time').dateTime !== new Date(snapshot.timestamp).toISOString()) {
    $('time').dateTime = new Date(snapshot.timestamp).toISOString();
    $('time').textContent = sourceTime.format(snapshot.timestamp);
  }
  const seconds = Math.max(0, Math.ceil((budget.next(campus) - Date.now()) / 1000));
  $('cooldown').hidden = !seconds || Boolean(inFlight);
  if (seconds) $('cooldown').textContent = values('cooldown', { value: isolate(`${number.format(Math.floor(seconds / 60))}:${padded.format(seconds % 60)}`) });
  $('refresh').disabled = Boolean(inFlight) || seconds > 0;
}

async function refresh() {
  if ($('refresh').disabled || document.hidden) return;
  const id = campus;
  inFlight = id;
  once = false;
  updateControls();
  try {
    const result = await budget.run(id, async () => {
      try {
        return await fetchSnapshot(new URL(id, config.source.status_endpoint));
      } catch (error) {
        budget.pause(error.pause);
        throw error;
      }
    }, () => campus === id && !document.hidden);
    if (result.started) {
      if (result.value.timestamp >= (snapshots.get(id)?.timestamp ?? 0)) snapshots.set(id, result.value);
      errors.delete(id);
      if (campus === id) render();
    } else if (campus === id && !snapshots.has(id)) {
      once = true;
    }
  } catch (error) {
    errors.set(id, error.limited ? 'rate_limited' : 'unavailable');
    if (campus === id || error.limited) $('auto').checked = false;
  } finally {
    inFlight = null;
    updateControls();
  }
}

function tick() {
  if (document.hidden) return;
  updateControls();
  if (once || $('auto').checked) void refresh();
}

function targetHeading(heading, mobileOnly = false) {
  if (mobileOnly && !matchMedia('(max-width: 740px)').matches) return;
  heading.focus({ preventScroll: true });
  heading.scrollIntoView({ block: 'start' });
}

function choose(site, box, jump = false) {
  selections.set(campus, { site: site.name, box: box?.label });
  share.reset();
  render();
  rememberRoute();
  if (jump) targetHeading($('site-name'));
}

for (const link of localeLinks) link.addEventListener('click', (event) => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const code = link.dataset.toolLocale;
  if (code !== lang) {
    const destination = choiceUrl(active);
    history.replaceState(history.state, '', destination);
    destination.pathname = routes.get(code).pathname;
    destination.searchParams.delete('lang');
    const explicit = new URL(link.href).searchParams.get('lang');
    if (explicit === code) destination.searchParams.set('lang', explicit);
    history.pushState(history.state, '', destination);
    applyLanguage(code);
  }
  closeLocaleMenu(true);
});
function closeLocaleMenu(focus = false) {
  localeMenu.open = false;
  if (focus) localeMenu.querySelector('summary').focus();
}
localeMenu.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && localeMenu.open) {
    event.preventDefault();
    closeLocaleMenu(true);
  }
});
document.addEventListener('click', (event) => {
  if (localeMenu.open && !localeMenu.contains(event.target)) closeLocaleMenu();
});
window.addEventListener('popstate', () => {
  const code = [...routes].find(([, url]) => url.pathname === location.pathname)?.[0];
  if (!code) return;
  const route = new URL(location.href).searchParams;
  const id = campuses.has(route.get('campus')) ? route.get('campus') : config.campuses[0].id;
  const site = route.get('station');
  const box = route.get('box');
  const requested = Number(route.get('need'));
  if (id !== campus || site !== (active?.site.name ?? null) || box !== (active?.box?.label ?? null)) {
    $('search').value = '';
    share.reset();
    view = 'all';
  }
  campus = id;
  needed = [1, 2, 3, 4].includes(requested) ? requested : 1;
  selections.set(campus, { site, box });
  once = !snapshots.has(campus) && !errors.has(campus) && inFlight !== campus;
  closeLocaleMenu();
  applyLanguage(code);
  tick();
});
for (const button of board.querySelectorAll('[data-campus]')) button.addEventListener('click', () => {
  if (campus === button.dataset.campus) return;
  campus = button.dataset.campus;
  $('search').value = '';
  share.reset();
  once = !snapshots.has(campus) && !errors.has(campus);
  render();
  rememberRoute();
  tick();
});
for (const button of board.querySelectorAll('[data-need]')) button.addEventListener('click', () => {
  needed = Number(button.dataset.need);
  render();
  rememberRoute();
});
for (const button of board.querySelectorAll('[data-view]')) button.addEventListener('click', () => {
  view = button.dataset.view;
  render();
});
$('search').addEventListener('input', () => render(true));
$('reset-filters').addEventListener('click', () => {
  view = 'all';
  $('search').value = '';
  render();
  $('search').focus();
});
$('sites').addEventListener('click', (event) => {
  const button = event.target.closest('[data-site-index]');
  if (!button) return;
  const site = snapshots.get(campus).sites[Number(button.dataset.siteIndex)];
  const preferred = selections.get(campus);
  const box = preferred?.site === site.name ? site.chargers.find((item) => item.label === preferred.box) : null;
  choose(site, box);
  targetHeading($('site-name'), true);
});
$('boxes').addEventListener('click', (event) => {
  const button = event.target.closest('[data-box-index]');
  if (button && active) choose(active.site, active.site.chargers[Number(button.dataset.boxIndex)]);
});
$('pick-action').addEventListener('click', () => { if (recommendation) choose(recommendation.site, recommendation.box, true); });
$('back-to-sites').addEventListener('click', () => targetHeading(board.querySelector('#seu-sites')));
$('save').addEventListener('click', () => {
  if (!active) return;
  const list = saved.get(campus);
  if (!list.delete(active.site.name)) list.add(active.site.name);
  stash.set('saved-sites', Object.fromEntries([...saved].map(([key, entries]) => [key, [...entries]])));
  render();
  if (!active) board.querySelector('[data-view="saved"]').focus();
});
shareButton.addEventListener('click', () => {
  if (!active) return;
  shareTarget = choiceUrl(active).href;
  void share.copy(shareTarget, { button: shareButton, updateTitle: true });
});
$('refresh').addEventListener('click', refresh);
$('auto').addEventListener('change', tick);
window.addEventListener('storage', (event) => {
  if (event.key !== 'kannmu-tools:seu-charging:saved-sites') return;
  const snapshot = stash.get('saved-sites', {});
  for (const id of campuses.keys()) saved.set(id, new Set(Array.isArray(snapshot?.[id]) ? snapshot[id].filter((name) => typeof name === 'string').slice(0, 150) : []));
  render();
});
document.addEventListener('visibilitychange', tick);
setInterval(tick, 1000);
for (const part of ['toolbar', 'campuses', 'planner']) $(part).hidden = false;
applyLanguage(copy[document.documentElement.lang] ? document.documentElement.lang : 'en');
tick();
