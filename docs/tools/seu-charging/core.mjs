import { retryAfterMs } from '../shared/request-budget.mjs';

export const CAMPUS_INTERVAL = 120_000;
export const GLOBAL_INTERVAL = 12_000;
export const STALE_AFTER = 6 * 60_000;
const MAX_OUTLETS = 64;
const statuses = ['busy', 'free', 'fault'];
const text = (value, length = 180) => typeof value === 'string' ? value.trim().slice(0, length) : '';
const emptyCounts = () => ({ free: 0, busy: 0, fault: 0, unknown: 0, total: 0 });

function addCounts(target, counts) {
  for (const key of Object.keys(target)) target[key] += counts[key];
  return target;
}

export function parseSnapshot(body, now = Date.now()) {
  const timestamp = body?.last_update_time;
  const stations = body?.status?.stations;
  if (body?.code !== 200 || !Number.isSafeInteger(timestamp) || timestamp <= 0 || timestamp > now + 60_000
    || !Array.isArray(stations) || stations.length > 150) throw new Error('Invalid campus snapshot');

  const sites = stations.map((station, index) => {
    const name = text(station?.name);
    if (!name || !Array.isArray(station?.chargers) || station.chargers.length > 200) {
      throw new Error('Invalid charging site');
    }
    const chargers = station.chargers.map((charger) => {
      const label = text(charger?.name, 40);
      const sockets = charger?.sockets;
      const declared = charger?.total_count;
      if (!label || !Array.isArray(sockets) || sockets.length > MAX_OUTLETS) throw new Error('Invalid charging box');
      const total = Math.max(sockets.length, Number.isInteger(declared) && declared <= MAX_OUTLETS ? declared : 0);
      const outlets = Array.from({ length: total }, (_, i) => Number.isInteger(sockets[i]) ? statuses[sockets[i]] ?? 'unknown' : 'unknown');
      const counts = emptyCounts();
      counts.total = outlets.length;
      for (const outlet of outlets) counts[outlet] += 1;
      return { label, outlets, counts };
    });
    return { index, name, address: text(station.addr), chargers, counts: chargers.reduce((sum, item) => addCounts(sum, item.counts), emptyCounts()) };
  });
  return { timestamp, hasSourceIssue: Boolean(text(body.fault_info)), sites, counts: sites.reduce((sum, item) => addCounts(sum, item.counts), emptyCounts()) };
}

const asciiDigits = (value) => value.normalize('NFKC').replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15));
const term = (value) => asciiDigits(value).normalize('NFKD').toLowerCase().replace(/[\p{M}ـ]/gu, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function boxNumber(value) {
  const digits = asciiDigits(value).trim().match(/^(?:#\s*|box\s+|блок\s+|(?:صندوق(?: الشحن)?|الصندوق)\s+(?:رقم\s+)?)?(\d{1,6})(?:\s*(?:号(?:箱|站)?|#))?$/iu);
  return digits ? Number(digits[1]) : null;
}

export function matchingBox(site, query) {
  const number = boxNumber(query);
  return number === null ? -1 : site.chargers.findIndex((box) => number === boxNumber(box.label));
}

const candidateBoxes = (site, query) => {
  const exact = matchingBox(site, query);
  return exact >= 0 ? [site.chargers[exact]] : site.chargers;
};

export const bestFree = (site, query = '') => candidateBoxes(site, query).reduce((max, box) => Math.max(max, box.counts.free), 0);

export function recommendBox(sites, needed, query = '') {
  let result = null;
  for (const site of sites) {
    for (const box of candidateBoxes(site, query)) {
      if (box.counts.free >= needed && (!result || box.counts.free > result.box.counts.free)) result = { site, box };
    }
  }
  return result;
}

export function filterSites(sites, { query = '', needed = 0, saved, aliases = {} } = {}) {
  const words = term(query).split(/\s+/).filter(Boolean);
  return sites.filter((site) => {
    if (saved && !saved.has(site.name)) return false;
    if (needed && bestFree(site, query) < needed) return false;
    if (!words.length || matchingBox(site, query) >= 0) return true;
    const names = term([site.name, site.address, ...Object.values(aliases[site.name] ?? {})].join(' '));
    return words.every((word) => names.includes(word));
  }).sort((a, b) => bestFree(b, query) - bestFree(a, query) || b.counts.free - a.counts.free || a.index - b.index);
}

export function isStale(snapshot, now = Date.now()) {
  return snapshot.hasSourceIssue || now - snapshot.timestamp >= STALE_AFTER;
}

export async function fetchSnapshot(url, fetcher = fetch) {
  const response = await fetcher(url, {
    method: 'GET', mode: 'cors', credentials: 'omit', redirect: 'error',
    referrerPolicy: 'no-referrer', cache: 'no-store', signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    const limited = response.status === 429 || response.status === 403;
    const retry = retryAfterMs(response.headers.get('Retry-After'));
    throw Object.assign(new Error(`Campus status HTTP ${response.status}`), {
      limited, pause: Math.max(retry, limited ? 15 * 60_000 : 0),
    });
  }
  if (!/^application\/json(?:\s*;|$)/i.test(response.headers.get('Content-Type') ?? '')) throw new Error('Expected JSON');
  return parseSnapshot(await response.json());
}
