import { hasWebMCP, pageOf, registerWebMCP, schema } from './webmcp.mjs';

export const text = (maxLength = 160, description) => ({ type: 'string', maxLength, ...(description && { description }) });
export const choice = (values, description) => ({ type: 'string', enum: [...values], ...(description && { description }) });
export const integer = (minimum, maximum) => ({ type: 'integer', minimum, maximum });
export const number = (minimum, maximum) => ({ type: 'number', minimum, maximum });
export const boolean = { type: 'boolean' };
export const date = { ...text(10), pattern: '^\\d{4}-\\d{2}-\\d{2}$' };

const pageParams = {
  limit: { ...integer(1, 25), description: 'Maximum rows to return (default 10).' },
  offset: { ...integer(0, 1_000_000), description: 'Start at this zero-based position; use nextOffset from the previous result.' },
};

// A projection maps only explicitly allowed public fields to bounded JSON scalars.
function projection(fields) {
  return Object.fromEntries(Object.entries(fields).map(([key, spec]) => {
    const rule = typeof spec === 'number' ? text(spec) : { type: spec };
    return [key, { ...rule, type: [rule.type, 'null'] }];
  }));
}

function project(fields, values) {
  const row = {};
  for (const [key, spec] of Object.entries(fields)) {
    const value = values[key];
    row[key] = typeof spec === 'number' && typeof value === 'string'
      ? (value.length > spec ? [...value].slice(0, spec).join('') : value)
      : (spec === 'integer' ? Number.isSafeInteger(value) : spec === 'number' ? Number.isFinite(value) : typeof value === spec)
        ? value : null;
  }
  return row;
}

export function snapshotQuery({ name, description, params = {}, required = [], fields, select, row = (value) => value, metadata = {}, context = () => ({}) }, options) {
  if (!hasWebMCP(options?.document)) return;
  return registerWebMCP({
    name, description,
    inputSchema: schema({ ...params, ...pageParams }, required),
    outputSchema: schema({ ...projection(metadata),
      total: { type: 'integer' }, offset: pageParams.offset, limit: pageParams.limit,
      returned: integer(0, 25), nextOffset: { type: ['integer', 'null'] },
      rows: { type: 'array', maxItems: 25, items: schema(projection(fields)) },
    }),
    async execute(input, { signal }) {
      const selected = await select(input, signal);
      signal.throwIfAborted();
      const page = pageOf(selected, input);
      page.rows = page.rows.map((value) => project(fields, row(value)));
      const result = { ...project(metadata, context(input)), ...page };
      // Escaped JSON or multibyte text can still exceed the byte budget at 25 rows.
      // Continue paging at the first unreturned result rather than skipping it.
      const encoder = new TextEncoder();
      while (result.rows.length > 1 && encoder.encode(JSON.stringify(result)).length > 23_000) {
        result.rows.pop();
        result.returned = result.rows.length;
        result.nextOffset = result.offset + result.returned;
      }
      return result;
    },
  }, options);
}

// Lazy, fixed public resources only. Each caller can abort independently, and
// completed parses can be reused by the page without touching UI state.
export function publicSnapshot(url, prepare, maxBytes = 24 * 1024 * 1024) {
  let value;
  return async function read(signal) {
    signal?.throwIfAborted();
    if (value !== undefined) return value;
    const timeout = AbortSignal.timeout(25_000);
    const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const response = await fetch(url, { signal: requestSignal, credentials: 'omit', mode: 'same-origin', redirect: 'error' });
    if (!response.ok || !response.body) throw new Error(`Public snapshot unavailable (HTTP ${response.status}).`);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    const chunks = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        size += chunk.byteLength;
        if (size > maxBytes) throw new RangeError('Public snapshot exceeds its size limit.');
        chunks.push(decoder.decode(chunk, { stream: true }));
      }
    } catch (error) {
      await reader.cancel().catch(() => {});
      throw error;
    } finally {
      reader.releaseLock();
    }
    requestSignal.throwIfAborted();
    chunks.push(decoder.decode());
    if (value === undefined) value = prepare(JSON.parse(chunks.join('')));
    return value;
  };
}

export function snapshotAction({ name, description, params, required, fields, calculate }, options) {
  return registerWebMCP({
    name, description, inputSchema: schema(params, required), outputSchema: schema(projection(fields)),
    execute(input) { return project(fields, calculate(input)); },
  }, options);
}
