import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';

export const isToolId = (value) => typeof value === 'string' && value.length <= 64 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const fieldKey = /^(?!constructor$|prototype$)[a-z][a-z0-9]*(?:[_-][a-z0-9]+)*$/;
const payloadKeys = ['sources', 'metrics', 'chart', 'rows'];
const localeKeys = ['title', 'description', 'eyebrow', 'table_title', 'chart_title', 'method'];
const maxDataBytes = 8 * 1024 * 1024;
const userAgent = 'KannmuAIRadar/1.0 (+https://kannmu.top/tools/)';

class RadarError extends Error {
  constructor(code, message, retryMs = null) {
    super(message);
    this.code = code;
    this.retryMs = retryMs;
  }
}

function requireValue(condition, path, message) {
  if (!condition) throw new RadarError('invalid', `${path}: ${message}`);
}

const isRecord = (value) => value !== null && typeof value === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value));
const isText = (value, max = 1024) => typeof value === 'string' && value.length <= max &&
  value.trim().length > 0 && !/[\x00-\x1f\x7f]/.test(value);
const isScalar = (value) => value === null || Number.isFinite(value) || isText(value);

function record(value, path, required, optional = []) {
  requireValue(isRecord(value), path, 'expected an object');
  if (!required) return;
  for (const key of required) requireValue(Object.hasOwn(value, key), path, `missing ${key}`);
  for (const key of Object.keys(value)) {
    requireValue(required.includes(key) || optional.includes(key), path, `unexpected key ${key}`);
  }
}

function list(value, path, min, max, visit) {
  requireValue(Array.isArray(value) && value.length >= min && value.length <= max,
    path, `expected ${min} to ${max} entries`);
  for (let i = 0; i < value.length; i += 1) visit(value[i], `${path}[${i}]`);
}

function addUnique(seen, value, path) {
  requireValue(!seen.has(value), path, 'duplicate value');
  seen.add(value);
}

function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

function isUtc(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?Z$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString().slice(0, 19) === value.slice(0, 19);
}

function isPeriod(value) {
  if (/^\d{4}$/.test(value)) return isDate(`${value}-01-01`);
  if (/^\d{4}-\d{2}$/.test(value)) return isDate(`${value}-01`);
  return isDate(value);
}

function httpsUrl(value) {
  if (typeof value !== 'string' || value.length > 2048 || !value.startsWith('https://') || /[\s\\\x00-\x1f\x7f]/.test(value)) return null;
  try {
    const url = new URL(value);
    return url.hostname && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

export function validateConfig(config, id, knownIds) {
  record(config, '$', ['id', 'accent', 'chart_type', 'columns', 'filters', 'related', 'en', 'zh']);
  requireValue(isToolId(id) && config.id === id, '$.id', 'invalid or mismatched tool ID');
  requireValue(typeof config.accent === 'string' && /^#[\da-f]{6}$/i.test(config.accent), '$.accent', 'expected #RRGGBB');
  requireValue(['bars', 'timeline'].includes(config.chart_type), '$.chart_type', 'expected bars or timeline');

  const columns = new Map();
  list(config.columns, '$.columns', 1, 24, (col, path) => {
    record(col, path, ['key', 'type']);
    requireValue(typeof col.key === 'string' && col.key.length <= 64 && fieldKey.test(col.key), `${path}.key`, 'invalid column key');
    requireValue(['text', 'number', 'date'].includes(col.type), `${path}.type`, 'unknown column type');
    requireValue(!columns.has(col.key), `${path}.key`, 'duplicate column key');
    columns.set(col.key, col.type);
  });
  const filters = new Set();
  list(config.filters, '$.filters', 0, columns.size, (filter, path) => {
    let key = filter;
    if (typeof filter !== 'string') {
      record(filter, path, ['key', 'separator']);
      key = filter.key;
      requireValue(filter.separator === '|' && columns.get(key) === 'text', path, 'only text columns can use the | separator');
    }
    requireValue(columns.has(key), path, 'unknown filter column');
    addUnique(filters, key, path);
  });
  const related = new Set();
  list(config.related, '$.related', 0, knownIds.length, (key, path) => {
    requireValue(key !== id && knownIds.includes(key), path, 'unknown or self-referencing tool ID');
    addUnique(related, key, path);
  });

  for (const locale of ['en', 'zh']) {
    const base = `$.${locale}`;
    const labels = config[locale];
    record(labels, base, [...localeKeys, 'columns', 'metrics', 'values']);
    for (const key of localeKeys) requireValue(isText(labels[key], 2048), `${base}.${key}`, 'expected nonempty text');
    record(labels.columns, `${base}.columns`, [...columns.keys()]);
    for (const group of ['columns', 'metrics', 'values']) {
      record(labels[group], `${base}.${group}`);
      const entries = Object.entries(labels[group]);
      requireValue(entries.length <= (group === 'values' ? 512 : 32), `${base}.${group}`, 'too many labels');
      for (const [key, value] of entries) {
        requireValue(isText(key) && isText(value), `${base}.${group}`, 'invalid label');
        if (group === 'metrics') requireValue(key.length <= 64 && fieldKey.test(key), `${base}.${group}`, 'invalid metric key');
      }
    }
  }
  const metrics = Object.keys(config.en.metrics);
  requireValue(metrics.length > 0, '$.en.metrics', 'expected metric labels');
  record(config.zh.metrics, '$.zh.metrics', metrics);
  return config;
}

export function validateSnapshot(value, config) {
  record(value, '$', ['schema_version', 'tool_id', 'updated_at', ...payloadKeys]);
  requireValue(value.schema_version === 1, '$.schema_version', 'expected 1');
  requireValue(value.tool_id === config.id, '$.tool_id', 'mismatched tool ID');
  requireValue(isUtc(value.updated_at), '$.updated_at', 'expected an ISO UTC timestamp');

  list(value.sources, '$.sources', 1, 48, (source, path) => {
    record(source, path, ['name', 'url']);
    requireValue(isText(source.name, 256), `${path}.name`, 'expected nonempty source name');
    requireValue(httpsUrl(source.url), `${path}.url`, 'expected an HTTPS URL without credentials');
  });
  const metrics = new Set();
  const metricKeys = Object.keys(config.en.metrics);
  list(value.metrics, '$.metrics', metricKeys.length, metricKeys.length, (metric, path) => {
    record(metric, path, ['key', 'value']);
    requireValue(metricKeys.includes(metric.key), `${path}.key`, 'unknown metric key');
    addUnique(metrics, metric.key, `${path}.key`);
    requireValue(isScalar(metric.value), `${path}.value`, 'expected a finite number, nonempty string, or null');
  });
  list(value.chart, '$.chart', 1, 512, (point, path) => {
    record(point, path, ['label', 'value']);
    requireValue(isText(point.label, 256), `${path}.label`, 'expected nonempty label');
    if (config.chart_type === 'timeline') requireValue(isPeriod(point.label), `${path}.label`, 'expected YYYY, YYYY-MM or YYYY-MM-DD');
    requireValue(Number.isFinite(point.value) && point.value >= 0, `${path}.value`, 'expected a nonnegative finite number');
  });
  const rowIds = new Set();
  const cellKeys = config.columns.map(({ key }) => key);
  list(value.rows, '$.rows', 1, 2_000, (row, path) => {
    record(row, path, ['id', 'cells'], ['url']);
    requireValue(isText(row.id, 512) && row.id === row.id.trim(), `${path}.id`, 'expected nonempty stable row ID');
    addUnique(rowIds, row.id, `${path}.id`);
    if (Object.hasOwn(row, 'url')) requireValue(httpsUrl(row.url), `${path}.url`, 'expected an HTTPS URL without credentials');
    record(row.cells, `${path}.cells`, cellKeys);
    for (const { key, type } of config.columns) {
      const cell = row.cells[key];
      const valid = cell === null || (type === 'number' ? Number.isFinite(cell) :
        type === 'date' ? isDate(cell) || isUtc(cell) : isText(cell));
      requireValue(valid, `${path}.cells.${key}`, `expected ${type} or null`);
    }
    requireValue(cellKeys.some((key) => row.cells[key] !== null), `${path}.cells`, 'row has no data');
  });
  return value;
}

function requestQueue() {
  const waiting = [];
  const active = new Map();
  let running = 0;
  function startReady() {
    while (running < 4) {
      const index = waiting.findIndex(({ host }) => (active.get(host) ?? 0) < 2);
      if (index < 0) return;
      const [{ host, task, resolve, reject }] = waiting.splice(index, 1);
      running += 1;
      active.set(host, (active.get(host) ?? 0) + 1);
      Promise.resolve().then(task).then(resolve, reject).finally(() => {
        running -= 1;
        const remaining = active.get(host) - 1;
        if (remaining) active.set(host, remaining);
        else active.delete(host);
        startReady();
      });
    }
  }
  return (host, task) => new Promise((resolve, reject) => {
    waiting.push({ host, task, resolve, reject });
    startReady();
  });
}

function retryAfter(value) {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return 1000 * Number(value);
  const time = Date.parse(value);
  return Number.isFinite(time) ? Math.max(0, time - Date.now()) : 0;
}

async function responseText(response, maxBytes, host) {
  const tooLarge = () => new RadarError('size', `${host} exceeded the ${maxBytes} byte response limit`);
  if (Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel().catch(() => {});
    throw tooLarge();
  }
  const chunks = [];
  let size = 0;
  if (response.body) {
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > maxBytes) throw tooLarge();
      chunks.push(chunk);
    }
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, size));
  } catch {
    throw new RadarError('encoding', `${host} did not return valid UTF-8`);
  }
}

export function createRequests({
  fetchImpl = globalThis.fetch, token, timeoutMs = 15_000, maxBytes = maxDataBytes, sleep = delay,
} = {}) {
  const schedule = requestQueue();
  async function get(url, accept, options, signal) {
    const initial = httpsUrl(url instanceof URL ? url.href : url);
    if (!initial) throw new RadarError('url', 'Upstream must be HTTPS without credentials');
    const custom = new Headers(options?.headers);
    // Only forward public negotiation headers. Auth is set per destination, including redirects.
    const base = new Headers({ 'User-Agent': userAgent, Accept: accept, 'Accept-Language': 'en-US,en;q=0.8' });
    for (const key of ['accept', 'accept-language']) {
      const value = custom.get(key);
      if (value && (!token || !value.includes(token))) base.set(key, value);
    }
    const deadline = () => new RadarError('deadline', `Collection deadline exceeded while reading ${initial.host}`);

    async function fetchPart(target) {
      if (signal?.aborted) throw deadline();
      const headers = new Headers(base);
      if (target.origin === 'https://api.github.com') {
        headers.set('X-GitHub-Api-Version', '2022-11-28');
        if (token) headers.set('Authorization', `Bearer ${token}`);
      }
      const timeout = AbortSignal.timeout(timeoutMs);
      try {
        const response = await fetchImpl(target, { method: 'GET', redirect: 'manual', headers,
          signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
        if ([301, 302, 303, 307, 308].includes(response.status)) {
          await response.body?.cancel().catch(() => {});
          return { location: response.headers.get('location') };
        }
        if (!response.ok) {
          await response.body?.cancel().catch(() => {});
          const { status } = response;
          const header = response.headers.get('retry-after');
          const retryable = [408, 429].includes(status) || status >= 500 || (status === 403 && header);
          throw new RadarError('http', `${target.host} returned HTTP ${status}`, retryable ? retryAfter(header) : null);
        }
        if (response.status === 206) {
          await response.body?.cancel().catch(() => {});
          throw new RadarError('partial', `${target.host} returned unexpected partial content`);
        }
        const text = await responseText(response, maxBytes, target.host);
        if (!text.trim()) throw new RadarError('empty', `${target.host} returned an empty response`);
        return { text };
      } catch (error) {
        if (signal?.aborted) throw deadline();
        if (timeout.aborted) throw new RadarError('timeout', `${target.host} timed out`, 0);
        if (error instanceof RadarError) throw error;
        throw new RadarError('network', `${target.host} could not be reached`, 0);
      }
    }

    async function attempt() {
      let target = new URL(initial);
      const visited = new Set();
      for (let redirects = 0; redirects <= 4; redirects += 1) {
        target.hash = '';
        if (visited.has(target.href)) break;
        visited.add(target.href);
        const part = await schedule(target.hostname, () => fetchPart(target));
        if (Object.hasOwn(part, 'text')) return part.text;
        let next;
        try { if (part.location) next = httpsUrl(new URL(part.location, target).href); } catch { /* Invalid redirect. */ }
        if (!next) throw new RadarError('redirect', `${target.host} sent an invalid HTTPS redirect`);
        target = next;
      }
      throw new RadarError('redirect', `${initial.host} exceeded the redirect limit`);
    }

    for (let retries = 0; ; retries += 1) {
      try { return await attempt(); }
      catch (error) {
        if (retries >= 2 || error.retryMs == null || error.retryMs > 15_000) throw error;
        try { await sleep(Math.max(error.retryMs, 350 * 2 ** retries), undefined, { signal }); }
        catch (sleepError) { if (signal?.aborted) throw deadline(); throw sleepError; }
      }
    }
  }

  return {
    getText: (url, options, signal) => get(url, 'text/plain, text/html;q=0.9, */*;q=0.5', options, signal),
    async getJson(url, options, signal) {
      const text = await get(url, 'application/json', options, signal);
      try { return JSON.parse(text); }
      catch { throw new RadarError('json', `${new URL(url).host} did not return valid JSON`); }
    },
  };
}

const relativePath = (id, config) => `docs/_data/ai_radar${config ? '_tools' : ''}/${id}.json`;

async function readJson(path, optional = false) {
  let data;
  try { data = await readFile(path); }
  catch (error) {
    if (optional && error.code === 'ENOENT') return undefined;
    throw error;
  }
  if (data.byteLength > maxDataBytes) throw new RadarError('size', `JSON file exceeds ${maxDataBytes} bytes`);
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data)); }
  catch { throw new RadarError('json', 'File is not valid UTF-8 JSON'); }
}

function failure(id, stage, error, hasPrevious = false) {
  return { id, status: 'failed', stage, hasPrevious,
    code: error?.code ?? 'error', message: error?.message ?? String(error) };
}

async function knownRelatedIds(root, allIds) {
  const catalog = await readJson(join(root, 'docs/_data/tools.json'), true);
  if (catalog === undefined) return allIds;
  requireValue(Array.isArray(catalog?.tools), 'docs/_data/tools.json', 'expected a tool registry');
  return [...new Set([...allIds, ...catalog.tools.map((tool) => tool?.id).filter(isToolId)])];
}

async function loadConfig(root, id, allIds, relatedIds) {
  requireValue(isToolId(id) && allIds.includes(id), '$.id', 'unknown tool ID');
  return validateConfig(await readJson(join(root, relativePath(id, true))), id, relatedIds);
}

export async function checkSnapshots({ root, ids, allIds = ids }) {
  const relatedIds = await knownRelatedIds(root, allIds);
  const results = [];
  for (const id of ids) {
    let stage = 'config';
    try {
      const config = await loadConfig(root, id, allIds, relatedIds);
      stage = 'snapshot';
      const path = relativePath(id);
      const value = validateSnapshot(await readJson(join(root, path)), config);
      results.push({ id, status: 'verified', path, rows: value.rows.length });
    } catch (error) { results.push(failure(id, stage, error)); }
  }
  return results;
}

async function publish(path, text) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${randomUUID()}.tmp`;
  const handle = await open(temporary, 'wx');
  try {
    try { await handle.writeFile(text, 'utf8'); } finally { await handle.close(); }
    await rename(temporary, path);
  } catch (error) {
    await unlink(temporary).catch(() => {});
    throw error;
  }
}

async function collect(collector, requests, now, previous, timeoutMs) {
  let pending = 0;
  let firstFailure;
  const controller = new AbortController();
  const { signal } = controller;
  const expired = delay(timeoutMs, undefined, { signal }).then(() => {
    controller.abort();
    throw new RadarError('deadline', 'Collection deadline exceeded');
  });
  const watch = (get) => (url, options) => {
    pending += 1;
    const operation = Promise.resolve().then(() => get(url, options, signal));
    operation.then(() => { pending -= 1; }, (error) => {
      pending -= 1;
      firstFailure ??= error;
    });
    return operation;
  };
  try {
    const payload = await Promise.race([expired, Promise.resolve().then(() => collector({
      getText: watch(requests.getText), getJson: watch(requests.getJson), now: new Date(now), previous: structuredClone(previous),
    }))]);
    if (firstFailure) throw firstFailure;
    requireValue(pending === 0, '$', 'collector returned before all upstream requests finished');
    return payload;
  } catch (error) { throw firstFailure ?? error; }
  finally { controller.abort(); }
}

function withoutTimestamp({ updated_at, ...data }) { return data; }

export async function refreshTools({
  root, ids, allIds = ids, loadCollector, requests = createRequests(), now = new Date(), collectionTimeoutMs = 120_000,
}) {
  const results = [];
  const relatedIds = await knownRelatedIds(root, allIds);
  const updatedAt = now.toISOString();
  async function refresh(id) {
    let previous = null;
    let previousProblem;
    let stage = 'config';
    try {
      const config = await loadConfig(root, id, allIds, relatedIds);
      stage = 'snapshot';
      const path = relativePath(id);
      const output = join(root, path);
      try {
        const last = await readJson(output, true);
        if (last !== undefined) previous = validateSnapshot(last, config);
      } catch (error) {
        if (!(error instanceof RadarError)) throw error;
        // Only a complete, verified refresh can replace an unusable old snapshot.
        previousProblem = error.message;
      }
      stage = 'registration';
      const collector = await loadCollector(id);
      if (typeof collector !== 'function') throw new RadarError('missing', 'No collector registered');
      stage = 'collection';
      const payload = await collect(collector, requests, now, previous, collectionTimeoutMs);
      stage = 'validation';
      record(payload, '$', payloadKeys);
      const next = validateSnapshot({ schema_version: 1, tool_id: id, updated_at: updatedAt, ...payload }, config);
      const text = `${JSON.stringify(next, null, 2)}\n`;
      requireValue(Buffer.byteLength(text) <= maxDataBytes, '$', 'serialized snapshot exceeds the file size limit');
      const serialized = validateSnapshot(JSON.parse(text), config);
      const changed = previous === null || !isDeepStrictEqual(withoutTimestamp(previous), withoutTimestamp(serialized));
      if (changed) {
        stage = 'publish';
        await publish(output, text);
      }
      return { id, status: changed ? 'changed' : 'unchanged', path, rows: serialized.rows.length, previousProblem };
    } catch (error) { return { ...failure(id, stage, error, previous !== null), previousProblem }; }
  }

  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(3, ids.length) }, async () => {
    while (cursor < ids.length) {
      const index = cursor++;
      results[index] = await refresh(ids[index]);
    }
  }));
  return results;
}
