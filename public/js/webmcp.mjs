// Keep validation close to the browser boundary. The current WebMCP API
// passes JSON values through to execute() without enforcing these schemas.
export function schema(properties, required = Object.keys(properties)) {
  return { type: 'object', properties, required, additionalProperties: false };
}

function hasType(value, type) {
  if (type === 'object') return value !== null && typeof value === 'object' && !Array.isArray(value);
  if (type === 'array') return Array.isArray(value);
  if (type === 'null') return value === null;
  if (type === 'number') return Number.isFinite(value);
  if (type === 'integer') return Number.isSafeInteger(value);
  return typeof value === type;
}

function validate(value, rule, path) {
  const fail = (reason) => { throw new TypeError(`${path}: ${reason}`); };
  if (rule.type && ![rule.type].flat().some((type) => hasType(value, type))) {
    fail(`expected ${[rule.type].flat().join(' or ')}`);
  }
  if (rule.enum && !rule.enum.includes(value)) fail('value is outside the supported choices');
  if ('const' in rule && value !== rule.const) fail('unexpected constant');
  if (Array.isArray(value)) {
    if (value.length > rule.maxItems || value.length < rule.minItems) fail('invalid item count');
    if (rule.items) value.forEach((item, index) => validate(item, rule.items, `${path}[${index}]`));
  } else if (hasType(value, 'object')) {
    const properties = rule.properties ?? {};
    for (const key of rule.required ?? []) {
      if (!Object.hasOwn(value, key)) fail(`missing ${key}`);
    }
    for (const [key, item] of Object.entries(value)) {
      if (Object.hasOwn(properties, key)) validate(item, properties[key], `${path}.${key}`);
      else if (rule.additionalProperties === false) fail('unexpected property');
    }
  } else if (typeof value === 'string') {
    if (rule.minLength !== undefined || rule.maxLength !== undefined) {
      const length = [...value].length;
      if (length < rule.minLength || length > rule.maxLength) fail('invalid text length');
    }
    if (rule.pattern && !new RegExp(rule.pattern, 'u').test(value)) fail('unsupported text format');
  } else if (typeof value === 'number') {
    if (value < rule.minimum || value > rule.maximum) fail('number outside the supported range');
  }
}

const MAX_PAGE_SIZE = 25;

export function pageOf(rows, { limit = 10, offset = 0 } = {}) {
  limit = Math.min(MAX_PAGE_SIZE, Math.max(1, limit));
  const items = rows.slice(offset, offset + limit);
  const next = offset + items.length;
  return {
    total: rows.length, offset, limit, returned: items.length,
    nextOffset: next < rows.length ? next : null, rows: items,
  };
}

export function hasWebMCP(doc = globalThis.document) {
  return !!doc && 'modelContext' in doc && typeof doc.modelContext?.registerTool === 'function';
}

export function registerWebMCP(tool, { signal, document: doc = globalThis.document } = {}) {
  if (!hasWebMCP(doc) || signal?.aborted) return;
  const context = doc.modelContext;
  const view = doc.defaultView;
  const listeners = new AbortController();
  let active;

  function hide() {
    active?.abort();
    active = undefined;
  }

  function dispose() {
    hide();
    listeners.abort();
  }

  function register() {
    if (active || listeners.signal.aborted) return;
    const controller = new AbortController();
    active = controller;
    async function execute(input, options) {
      const callSignal = options?.signal
        ? AbortSignal.any([controller.signal, options.signal])
        : controller.signal;
      callSignal.throwIfAborted();
      validate(input, tool.inputSchema, 'input');
      const output = await tool.execute(input, { signal: callSignal });
      callSignal.throwIfAborted();
      validate(output, tool.outputSchema, 'output');
      if (new TextEncoder().encode(JSON.stringify(output)).length > 24_000) {
        throw new RangeError('Tool response is too large. Request a smaller page or narrower input.');
      }
      return output;
    }
    // Registration is optional for the page and may reject if browser access is restricted.
    const failed = () => { if (active === controller) hide(); };
    try {
      return Promise.resolve(context.registerTool({
        name: tool.name, description: tool.description,
        inputSchema: tool.inputSchema, outputSchema: tool.outputSchema,
        // Only publish read-only functions through this helper.
        annotations: { readOnlyHint: true, untrustedContentHint: true },
        execute,
      }, { signal: controller.signal })).catch(failed);
    } catch {
      failed();
    }
  }

  view?.addEventListener('pagehide', hide, { signal: listeners.signal });
  view?.addEventListener('pageshow', (event) => { if (event.persisted) register(); }, { signal: listeners.signal });
  signal?.addEventListener('abort', dispose, { once: true, signal: listeners.signal });
  return { ready: register(), dispose };
}
