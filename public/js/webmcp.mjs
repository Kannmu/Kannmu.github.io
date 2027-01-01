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

function registrationAPI(doc) {
  const modern = doc?.defaultView?.toolManager;
  if (typeof modern?.registerTool === 'function') return { context: modern, modern: true };
  const legacy = doc?.modelContext;
  if (typeof legacy?.registerTool === 'function') return { context: legacy, modern: false };
}

export function hasWebMCP(doc = globalThis.document) {
  return !!registrationAPI(doc);
}

// Require an object by default without guessing its fields or changing the result.
// Prefer a specific schema whenever the result shape is known.
const defaultOutput = Object.freeze({ type: 'object', additionalProperties: true });

// Transport/lifecycle only. Callers with custom validation or response envelopes
// (such as the Gym's sensor images) can keep their existing execution contract.
export function bindWebMCP({ name, description, inputSchema, outputSchema = defaultOutput, execute: run,
  effectHint = 'none' }, { signal, document: doc = globalThis.document, onError } = {}) {
  const api = registrationAPI(doc);
  if (!api || signal?.aborted) return;
  const { context, modern } = api;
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
      const output = await run(input, { signal: callSignal });
      callSignal.throwIfAborted();
      return output;
    }
    const metadata = { description, inputSchema, outputSchema };
    // Registration is optional. Do not retry on the legacy API after a rejection:
    // in dual-API browsers it may share the same registry or access restrictions.
    const failed = (error) => {
      if (active !== controller) return;
      hide();
      onError?.(error);
    };
    try {
      const result = modern
        ? context.registerTool({ name, execute, signal: controller.signal, naturalLanguageProperties: {
          ...metadata, annotations: { effectHint, outputTrustHint: 'untrusted' },
        } })
        : context.registerTool({ name, ...metadata, execute,
          annotations: { readOnlyHint: effectHint === 'none', untrustedContentHint: true },
        }, { signal: controller.signal });
      return Promise.resolve(result).catch(failed);
    } catch (error) {
      failed(error);
    }
  }

  view?.addEventListener('pagehide', hide, { signal: listeners.signal });
  view?.addEventListener('pageshow', (event) => { if (event.persisted) register(); }, { signal: listeners.signal });
  signal?.addEventListener('abort', dispose, { once: true, signal: listeners.signal });
  return { ready: register(), dispose };
}

// Site tools use a validated, bounded, read-only JSON contract by default.
export function registerWebMCP(tool, options) {
  const { inputSchema, outputSchema = defaultOutput } = tool;
  return bindWebMCP({
    ...tool, outputSchema, effectHint: 'none',
    async execute(input, { signal }) {
      validate(input, inputSchema, 'input');
      const output = await tool.execute(input, { signal });
      signal.throwIfAborted();
      validate(output, outputSchema, 'output');
      if (new TextEncoder().encode(JSON.stringify(output)).length > 24_000) {
        throw new RangeError('Tool response is too large. Request a smaller page or narrower input.');
      }
      return output;
    },
  }, options);
}
