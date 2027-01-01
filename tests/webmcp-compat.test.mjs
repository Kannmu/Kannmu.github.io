import assert from 'node:assert/strict';
import { setMaxListeners } from 'node:events';
import test from 'node:test';
import { registerGymTools } from '../public/gyms/wfc-spatial/gym/api.js';
import { snapshotQuery } from '../public/js/data-query.mjs';
import { installWebMCP } from '../public/js/site-webmcp.js';
import { hasWebMCP, registerWebMCP, schema } from '../public/js/webmcp.mjs';
import { registerStashTransforms } from '../public/tools/kannmu-stash/app/assets/webmcp.mjs';

function browser(kind) {
  const page = Object.assign(new EventTarget(), { location: new URL('https://example.test/') });
  // The combined fixture intentionally registers more tools than an individual page.
  setMaxListeners(0, page);
  const doc = { defaultView: page, documentElement: { lang: 'en' } };
  page.document = doc;
  const tools = new Map(), pending = [];
  const modern = kind !== 'legacy';
  const context = {
    registerTool(...args) {
      // Record the raw calls outside their promises so swallowed registration
      // errors cannot hide a wire-format regression.
      pending.push({ receiver: this, args });
      const [tool, options] = args;
      const signal = modern ? tool.signal : options?.signal;
      const metadata = modern ? tool.naturalLanguageProperties : tool;
      const annotations = metadata?.annotations;
      tools.set(tool.name, {
        name: tool.name, execute: tool.execute, signal,
        description: metadata?.description, inputSchema: metadata?.inputSchema, outputSchema: metadata?.outputSchema,
        effect: modern ? annotations?.effectHint : annotations?.readOnlyHint ? 'none' : 'consequential',
      });
      signal?.addEventListener('abort', () => tools.delete(tool.name), { once: true });
    },
  };
  let legacyCalls = 0;
  if (modern) page.toolManager = context;
  if (kind === 'legacy') doc.modelContext = context;
  if (kind === 'both') doc.modelContext = { registerTool() { legacyCalls++; } };
  return { page, doc, tools, checkWireFormat() {
    assert.equal(legacyCalls, 0, 'the two APIs must never both register a tool');
    for (const { receiver, args } of pending) {
      const [tool, options] = args;
      assert.equal(receiver, context);
      assert.equal(args.length, modern ? 1 : 2);
      assert.equal(typeof tool.execute, 'function');
      if (modern) {
        assert.deepEqual(Object.keys(tool).sort(), ['execute', 'name', 'naturalLanguageProperties', 'signal']);
        assert.ok(tool.signal instanceof AbortSignal);
        assert.deepEqual(Object.keys(tool.naturalLanguageProperties).sort(), ['annotations', 'description', 'inputSchema', 'outputSchema']);
        assert.equal(tool.naturalLanguageProperties.annotations.outputTrustHint, 'untrusted');
        assert.ok(['none', 'consequential'].includes(tool.naturalLanguageProperties.annotations.effectHint));
      } else {
        assert.deepEqual(Object.keys(tool).sort(), ['annotations', 'description', 'execute', 'inputSchema', 'name', 'outputSchema']);
        assert.deepEqual(Object.keys(options), ['signal']);
        assert.ok(options.signal instanceof AbortSignal);
        assert.equal(tool.annotations.untrustedContentHint, true);
        assert.equal(typeof tool.annotations.readOnlyHint, 'boolean');
      }
    }
  } };
}

const adapters = [
  'tools/calcflow', 'tools/genplant', 'tools/pholo', 'tools/umh-display',
  'games/kannmu-world', 'games/t-sim', 'games/tactile-field',
];
const expected = [
  'kannmu_find_tools', 'kannmu_search_articles', 'speak', 'fixture_search',
  'wfc_spatial_reset', 'wfc_spatial_step', 'wfc_spatial_observe',
  'calcflow_evaluate_expression', 'genplant_describe_plant', 'pholo_check_frame', 'pholo_fit_frame_gap',
  'umh_display_bead_mass', 'kannmu_world_celestial_position', 't_sim_calculate_fees', 'tactile_field_describe_seed',
  'kannmu_stash_clean_text', 'kannmu_stash_clean_links', 'kannmu_stash_color_formats',
];

test('legacy-only, ToolManager-only and dual API pages register the same tool manifest offline', async () => {
  const hooks = await Promise.all(adapters.map(async (path) => (await import(`../public/${path}/webmcp.mjs`)).registerActions));
  let reference;
  for (const kind of ['legacy', 'modern', 'both']) {
    const { page, doc, tools, checkWireFormat } = browser(kind);
    assert.equal(hasWebMCP(doc), true);
    await installWebMCP({ root: '/', canonical: page.location.origin, catalog: '/tools/catalog.json' }, page);
    await snapshotQuery({ name: 'fixture_search', description: 'Read public fixture rows.', fields: { id: 'integer' },
      select: () => [{ id: 1 }] }, { document: doc }).ready;
    const dispose = registerGymTools({ observe: () => ({ step_index: 2 }) }, doc);
    const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
    Object.defineProperty(globalThis, 'document', { configurable: true, value: doc });
    try {
      for (const register of hooks) register({}); // UI dependencies are only used during execute().
      registerStashTransforms();
    } finally {
      if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument);
      else delete globalThis.document;
    }
    checkWireFormat();
    assert.deepEqual([...tools.keys()], expected);
    const manifest = [...tools.values()].map(({ execute, signal, ...metadata }) => metadata);
    if (reference) assert.deepEqual(manifest, reference);
    else reference = manifest;
    const speak = tools.get('speak');
    assert.equal(speak.effect, 'consequential');
    const calls = [];
    page.kannmuTTS = { speak(text, { signal }) {
      calls.push({ text, signal });
      return { started: Promise.resolve({ status: text === '请朗读' ? 'playing' : 'blocked' }) };
    } };
    for (const input of [{ text: '' }, { text: 'English' }, { text: '汉'.repeat(301) }, { text: '你好', extra: true }]) {
      await assert.rejects(speak.execute(input), TypeError);
    }
    assert.equal(calls.length, 0);
    assert.deepEqual(await speak.execute({ text: '请朗读' }), { status: 'playing' });
    assert.deepEqual(await speak.execute({ text: '测试失败状态' }), { status: 'blocked' });
    assert.deepEqual(calls.map(({ text }) => text), ['请朗读', '测试失败状态']);
    assert.equal(tools.get('wfc_spatial_reset').effect, 'consequential');
    assert.equal(tools.get('wfc_spatial_step').effect, 'consequential');
    assert.equal(tools.get('wfc_spatial_observe').effect, 'none');
    assert.deepEqual((await tools.get('fixture_search').execute({})).rows, [{ id: 1 }]);
    const observed = await tools.get('wfc_spatial_observe').execute({});
    assert.deepEqual(JSON.parse(observed.structuredContent.result_json), { step_index: 2 });
    assert.deepEqual(observed.content, [{ type: 'text', text: observed.result_json }]);
    dispose();
    page.dispatchEvent(new Event('pagehide'));
    assert.ok(calls.every(({ signal }) => signal.aborted));
    assert.equal(tools.size, 0);
  }
});

test('default output schema, abort and BFCache restoration work with ToolManager', async () => {
  const { page, doc, tools, checkWireFormat } = browser('modern');
  const owner = new AbortController();
  await registerWebMCP({ name: 'echo', description: 'Echo a string in a JSON object.',
    inputSchema: schema({ text: { type: 'string' } }),
    execute: ({ text }) => text === 'invalid' ? [] : { text },
  }, { document: doc, signal: owner.signal }).ready;
  const old = tools.get('echo');
  assert.deepEqual(old.outputSchema, { type: 'object', additionalProperties: true });
  assert.deepEqual(await old.execute({ text: '测试' }), { text: '测试' });
  await assert.rejects(old.execute({ text: 'invalid' }), /output: expected object/);
  const caller = new AbortController();
  caller.abort();
  await assert.rejects(old.execute({ text: 'cancelled' }, { signal: caller.signal }), { name: 'AbortError' });
  const show = () => page.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
  page.dispatchEvent(new Event('pagehide'));
  assert.equal(tools.size, 0);
  await assert.rejects(old.execute({ text: 'stale' }), { name: 'AbortError' });
  show(); show();
  assert.equal(tools.size, 1);
  assert.notEqual(tools.get('echo').signal, old.signal);
  owner.abort();
  show();
  assert.equal(tools.size, 0);
  checkWireFormat();
});

test('fallback requires a callable API, and rejection never retries on the legacy API', async () => {
  const spec = { name: 'test', description: 'Test registration.', inputSchema: schema({}), execute: () => ({}) };
  assert.equal(hasWebMCP({}), false);
  assert.equal(registerWebMCP(spec, { document: {} }), undefined);
  const { page, doc, tools } = browser('legacy');
  page.toolManager = {};
  const binding = registerWebMCP(spec, { document: doc });
  await binding.ready;
  assert.ok(tools.has('test'));
  binding.dispose();
  page.toolManager = { registerTool: async () => { throw new Error('registration not permitted'); } };
  const denied = registerWebMCP(spec, { document: doc });
  await denied.ready;
  assert.equal(tools.size, 0);
  denied.dispose();
});
