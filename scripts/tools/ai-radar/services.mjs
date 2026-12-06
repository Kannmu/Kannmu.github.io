const MODEL_FEED = 'https://openrouter.ai/api/v1/models?output_modalities=all';
const MODEL_DOCS = 'https://openrouter.ai/docs/api_reference/models';
const OPENAI_HISTORY = 'https://status.openai.com/history';
const PROVIDERS = [
  { id: 'openai', name: 'OpenAI', origin: 'https://status.openai.com' },
  { id: 'anthropic', name: 'Anthropic', origin: 'https://status.claude.com' },
  { id: 'mistral', name: 'Mistral AI', origin: 'https://status.mistral.ai' },
  { id: 'cerebras', name: 'Cerebras', origin: 'https://status.cerebras.ai' },
];
const DAY = 86_400_000;
const WINDOW_DAYS = 30;
const CLOSED = new Set(['resolved', 'postmortem']);
const compare = (a, b) => a === b ? 0 : a < b ? -1 : 1;
const utcDate = (ms) => new Date(ms).toISOString().slice(0, 10);
const sortValues = (strings) => [...new Set(strings)].sort(compare);

function httpsUrl(value, base) {
  if (typeof value !== 'string' || !value || /[\s\\\x00-\x1f\x7f]/.test(value)) return null;
  try {
    const url = new URL(value, base);
    return url.protocol === 'https:' && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

function timestamp(value) {
  if (typeof value !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value)) return NaN;
  return calendarDate(value.slice(0, 10)) ? Date.parse(value) : NaN;
}

function calendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(ms) && utcDate(ms) === value;
}

function tokenList(value, label, allowEmpty = false) {
  if (!Array.isArray(value) || (!allowEmpty && !value.length) ||
      value.some((item) => typeof item !== 'string' || !/^[a-z0-9][a-z0-9_+-]*$/.test(item))) {
    throw new Error(`${label}: expected a list of catalog tokens`);
  }
  return sortValues(value);
}

function modelRow(model) {
  const route = model?.id;
  if (typeof route !== 'string' || !/^[\w~][\w.~+-]*\/[\w~][\w.~:+-]*$/.test(route)) {
    throw new Error('OpenRouter: missing or invalid model route');
  }
  const input = tokenList(model.architecture?.input_modalities, `${route} input modalities`);
  const output = tokenList(model.architecture?.output_modalities, `${route} output modalities`);
  const parameters = tokenList(model.supported_parameters, `${route} parameters`, true);
  const context = model.context_length ?? null;
  const expiry = model.expiration_date ?? null;
  if (context !== null && (!Number.isSafeInteger(context) || context < 0)) throw new Error(`${route}: invalid context_length`);
  if (expiry !== null && !calendarDate(expiry)) throw new Error(`${route}: invalid expiration_date`);
  const structured = ['structured_outputs', 'response_format'].filter((parameter) => parameters.includes(parameter));
  return {
    id: route,
    url: `https://openrouter.ai/${route}`,
    cells: {
      route,
      input_modalities: input.join('|'),
      output_modalities: output.join('|'),
      context_tokens: context || null,
      tool_calling: parameters.includes('tools') ? 'tools' : 'not_listed',
      structured_parameters: structured.length ? structured.join('|') : 'not_listed',
      catalog_status: expiry ? 'expiry_listed' : 'listed',
      expires_on: expiry,
    },
  };
}

async function collectModels({ getJson }) {
  const catalog = new URL(MODEL_FEED);
  const pages = new Set();
  const models = new Map();
  let total = null;
  let url = catalog;
  while (url) {
    if (pages.has(url.href) || pages.size >= 100) throw new Error('OpenRouter: repeated page or pagination limit exceeded');
    pages.add(url.href);
    const page = await getJson(url.href);
    if (!Array.isArray(page?.data) || !page.data.length || !Number.isSafeInteger(page.total_count) ||
        page.total_count < page.data.length || (total !== null && total !== page.total_count) ||
        !Object.hasOwn(page.links ?? {}, 'next')) throw new Error('OpenRouter: incomplete catalog page');
    total = page.total_count;
    for (const model of page.data) {
      const row = modelRow(model);
      if (models.has(row.id)) throw new Error(`OpenRouter: duplicate route ${row.id}`);
      models.set(row.id, row);
    }
    const next = page.links.next;
    if (next === null) {
      if (models.size !== total) throw new Error(`OpenRouter: expected ${total} routes, received ${models.size}`);
      url = null;
    } else {
      const linked = httpsUrl(next, url);
      if (!linked || linked.origin !== catalog.origin || linked.pathname !== catalog.pathname || linked.hash ||
          linked.searchParams.getAll('output_modalities').join(',') !== 'all' || models.size >= total) {
        throw new Error('OpenRouter: invalid all-output catalog continuation');
      }
      url = linked;
    }
  }
  const rows = [...models.values()].sort((a, b) => compare(a.id, b.id));
  const outputTotals = new Map();
  for (const { cells } of rows) {
    for (const output of cells.output_modalities.split('|')) outputTotals.set(output, (outputTotals.get(output) ?? 0) + 1);
  }
  return {
    sources: [{ name: 'OpenRouter Models API', url: MODEL_FEED }, { name: 'OpenRouter Models documentation', url: MODEL_DOCS }],
    metrics: [
      { key: 'routes', value: rows.length },
      { key: 'output_modalities', value: outputTotals.size },
      { key: 'tool_routes', value: rows.filter(({ cells }) => cells.tool_calling === 'tools').length },
      { key: 'structured_routes', value: rows.filter(({ cells }) => cells.structured_parameters.split('|').includes('structured_outputs')).length },
    ],
    chart: [...outputTotals].sort(([a, n], [b, m]) => m - n || compare(a, b)).map(([label, value]) => ({ label, value })),
    rows,
  };
}

function text(value) {
  return typeof value === 'string' ? value.replace(/[\s\x00-\x1f\x7f]+/g, ' ').trim() : '';
}

function openAiHistoryComponents(html) {
  const issues = new Map();
  const components = new Map();
  let foundArchive = false;
  // The public archive embeds serialized React data. Decode JSON only; do not execute its scripts.
  const stream = [...html.matchAll(/<script\b[^>]*>\s*self\.__next_f\.push\((\[[\s\S]*?\])\)\s*<\/script>/g)]
    .map(([, json]) => JSON.parse(json)).filter(([kind, value]) => kind === 1 && typeof value === 'string')
    .map(([, value]) => value).join('');
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    for (const item of Array.isArray(node.summary?.components) ? node.summary.components : []) {
      if (typeof item?.id === 'string' && text(item.name)) components.set(item.id, item.name);
    }
    if (Array.isArray(node.incidents)) {
      const entries = node.incidents.filter((item) => item?.type === 'incident');
      if (entries.length || !node.incidents.length) foundArchive = true;
      for (const item of entries) {
        if (typeof item.id !== 'string' || !Array.isArray(item.affected_components)) {
          throw new Error('OpenAI: malformed incident components in the public history');
        }
        issues.set(item.id, item.affected_components.map((component) => component?.component_id).filter(Boolean));
      }
    }
    for (const child of Object.values(node)) visit(child);
  }
  // Flight JSON records end at a newline. A T record instead consumes a hexadecimal
  // count of UTF-8 bytes and may contain newlines before the next record starts.
  const flight = Buffer.from(stream);
  const malformed = 'OpenAI: malformed public history stream';
  for (let offset = 0; offset < flight.length;) {
    const colon = flight.indexOf(':', offset);
    if (colon < 0 || !/^[\da-f]*$/i.test(flight.toString('utf8', offset, colon))) throw new Error(malformed);
    const start = colon + 1;
    if (flight[start] === 0x54) { // T: a length-prefixed text record
      const comma = flight.indexOf(',', start + 1);
      if (comma < 0) throw new Error(malformed);
      const hexLength = flight.toString('utf8', start + 1, comma);
      const length = Number.parseInt(hexLength, 16);
      if (!/^[\da-f]+$/i.test(hexLength) || !Number.isSafeInteger(length) || length > flight.length - comma - 1) {
        throw new Error(malformed);
      }
      offset = comma + 1 + length;
      continue;
    }
    const end = flight.indexOf('\n', start);
    if (end < 0) throw new Error(malformed);
    offset = end + 1;
    const json = flight.toString('utf8', start, end);
    if (!/^[\[{]/.test(json) || (!json.includes('"incidents":') && !json.includes('"summary":'))) continue;
    let parsed;
    try { parsed = JSON.parse(json); } catch { throw new Error(malformed); }
    visit(parsed);
  }
  if (!foundArchive || !components.size) throw new Error('OpenAI: missing incident data in the public history');
  return new Map([...issues].map(([id, ids]) => [id, ids.map((componentId) => components.get(componentId) ?? componentId)]));
}

function componentLists(incident) {
  const updates = Array.isArray(incident?.incident_updates) ? incident.incident_updates : [];
  return [incident?.components, incident?.affected_components, ...updates.map((update) => update?.affected_components)]
    .filter(Array.isArray);
}

function componentName(item) {
  return text(typeof item === 'string' ? item : item?.name);
}

function incidentComponents(incident, history) {
  const names = componentLists(incident).flat().map(componentName).concat(history ?? []);
  return sortValues(names.map((value) => text(value).replaceAll('|', '\uff5c')).filter(Boolean)).join('|') || null;
}

function intervalMinutes(ms) {
  return Math.round(ms / 60) / 1_000;
}

function medianMinutes(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return intervalMinutes((sorted[middle] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2);
}

function coverage(numerator, denominator) {
  return `${numerator} / ${denominator} (${Math.round(100 * numerator / denominator)}%)`;
}

async function collectIncidents({ getJson, getText, now }) {
  const end = now instanceof Date ? now.getTime() : timestamp(now);
  if (!Number.isFinite(end)) throw new Error('Expected a valid UTC window end');
  const start = (Math.floor(end / DAY) - WINDOW_DAYS + 1) * DAY;
  const sources = PROVIDERS.map(({ name, origin }) => ({ name, url: `${origin}/api/v2/incidents.json` }));
  const feeds = await Promise.all(sources.map(async ({ name, url }) => {
    const feed = await getJson(url);
    if (!Array.isArray(feed?.incidents)) throw new Error(`${name}: missing public incidents array`);
    return feed.incidents;
  }));
  const openAiLegacy = feeds[0].filter((incident) => {
    const created = timestamp(incident?.created_at);
    if (!(created >= start && created <= end)) return false;
    const lists = componentLists(incident);
    return !lists.length || !lists.flat().every(componentName);
  });
  // Prefer the API's component fields whenever it provides them, including an explicit empty list.
  const history = openAiLegacy.length ? openAiHistoryComponents(await getText(OPENAI_HISTORY)) : null;
  if (history) {
    if (openAiLegacy.some((incident) => CLOSED.has(incident.status)) && !openAiLegacy.some(({ id }) => history.has(id))) {
      throw new Error('OpenAI: public history and the incident feed have no matching records');
    }
    sources.push({ name: 'OpenAI Status History', url: OPENAI_HISTORY });
  }
  const legacyIds = new Set(openAiLegacy.map(({ id }) => id));
  const byDay = Array(WINDOW_DAYS).fill(0);
  const measured = [];
  const rows = [];
  for (const [index, provider] of PROVIDERS.entries()) {
    const seen = new Set();
    for (const incident of feeds[index]) {
      const id = incident?.id;
      if (typeof id !== 'string' || !/^[\w-]+$/.test(id) || seen.has(id)) throw new Error(`${provider.name}: invalid or duplicate incident ID`);
      seen.add(id);
      const title = text(incident.name);
      const state = text(incident.status);
      const created = timestamp(incident.created_at);
      if (!title || !state || !Number.isFinite(created)) throw new Error(`${provider.name}/${id}: missing incident name, status or creation timestamp`);
      if (created < start || created > end) continue;
      const resolved = timestamp(incident.resolved_at);
      const elapsed = CLOSED.has(state) && resolved >= created && resolved <= end ? resolved - created : null;
      if (elapsed !== null) measured.push(elapsed);
      byDay[Math.floor((created - start) / DAY)] += 1;
      const shortlink = httpsUrl(incident.shortlink);
      rows.push({
        id: `${provider.id}:${id}`,
        url: shortlink?.href ?? (provider.id === 'openai' ? `${provider.origin}/incidents/${id}` : sources[index].url),
        cells: {
          incident: title,
          provider: provider.name,
          impact: text(incident.impact) || null,
          components: incidentComponents(incident, provider.id === 'openai' && legacyIds.has(id) ? history?.get(id) : null),
          status: state,
          created_at: new Date(created).toISOString(),
          resolved_at: Number.isFinite(resolved) ? new Date(resolved).toISOString() : null,
          recovery_minutes: elapsed === null ? null : intervalMinutes(elapsed),
        },
      });
    }
  }
  if (!rows.length) throw new Error('No published incidents in the current UTC window');
  rows.sort((a, b) => compare(b.cells.created_at, a.cells.created_at) || compare(a.id, b.id));
  return {
    sources,
    metrics: [
      { key: 'window_utc', value: `${utcDate(start)} \u2192 ${utcDate(end)}` },
      { key: 'incidents', value: rows.length },
      { key: 'recovery_coverage', value: coverage(measured.length, rows.length) },
      { key: 'component_coverage', value: coverage(rows.filter(({ cells }) => cells.components).length, rows.length) },
      { key: 'median_recovery_minutes', value: medianMinutes(measured) },
    ],
    chart: byDay.map((value, i) => ({ label: utcDate(start + i * DAY), value })),
    rows,
  };
}

export const collectors = {
  'ai-modality-map': collectModels,
  'ai-status-recovery': collectIncidents,
};
