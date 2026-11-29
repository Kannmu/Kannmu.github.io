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
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(value)) return false;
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
