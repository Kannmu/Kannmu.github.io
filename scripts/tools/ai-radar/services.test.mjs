import assert from 'node:assert/strict';
import test from 'node:test';
import { collectors } from './services.mjs';

const catalog = 'https://openrouter.ai/api/v1/models?output_modalities=all';
const models = collectors['ai-modality-map'];
const recovery = collectors['ai-status-recovery'];
const metrics = (snapshot) => Object.fromEntries(snapshot.metrics.map(({ key, value }) => [key, value]));

function model(id, input_modalities, output_modalities, supported_parameters, entries = {}) {
  return { id, architecture: { input_modalities, output_modalities }, supported_parameters, context_length: 32_768, ...entries };
}

test('all-output catalog follows pages and keeps exact routes, modalities and independent parameters', async () => {
  const next = '/api/v1/models?output_modalities=all&offset=2&limit=2';
  const first = [
    model('studio/image-only', ['text', 'image', 'text'], ['image'], ['tool_choice', 'response_format'], { context_length: 0 }),
    model('studio/multimedia', ['text'], ['image', 'text'], ['tools', 'response_format', 'structured_outputs']),
  ];
  const second = model('~studio/talker:free', ['audio'], ['speech'], ['tools'], { expiration_date: '2026-09-30' });
  const seen = [];
  const result = await models({ getJson: async (url) => {
    seen.push(url);
    return url === catalog ? { data: first, total_count: 3, links: { next } } : { data: [second], total_count: 3, links: { next: null } };
  } });
  assert.deepEqual(seen, [catalog, new URL(next, catalog).href]);
  assert.deepEqual(result.rows.map(({ id }) => id), ['studio/image-only', 'studio/multimedia', '~studio/talker:free']);
  const [image, mixed, speech] = result.rows;
  assert.equal(image.cells.input_modalities, 'image|text');
  assert.equal(image.cells.output_modalities, 'image');
  assert.equal(image.cells.context_tokens, null);
  assert.equal(image.cells.tool_calling, 'not_listed');
  assert.equal(image.cells.structured_parameters, 'response_format');
  assert.equal(mixed.cells.context_tokens, 32_768);
  assert.equal(mixed.cells.structured_parameters, 'structured_outputs|response_format');
  assert.equal(speech.url, 'https://openrouter.ai/~studio/talker:free');
  assert.equal(speech.cells.catalog_status, 'expiry_listed');
  assert.equal(speech.cells.expires_on, '2026-09-30');
  assert.deepEqual(metrics(result), { routes: 3, output_modalities: 3, tool_routes: 2, structured_routes: 1 });
  assert.deepEqual(result.chart, [{ label: 'image', value: 2 }, { label: 'speech', value: 1 }, { label: 'text', value: 1 }]);
});

test('catalog rejects lost pages, a narrowed continuation and duplicated exact routes', async () => {
  const data = [model('studio/text', ['text'], ['text'], [])];
  const next = `${catalog}&offset=1`;
  await assert.rejects(models({ getJson: async () => ({ data, total_count: 2, links: { next: null } }) }), /expected 2 routes/);
  await assert.rejects(models({ getJson: async () => ({ data, total_count: 2, links: { next: '/api/v1/models?offset=1' } }) }), /invalid all-output/);
  await assert.rejects(models({ getJson: async (url) => {
    if (url !== catalog) throw new Error('required page failed');
    return { data, total_count: 2, links: { next } };
  } }), /required page failed/);
  await assert.rejects(models({ getJson: async () => ({ data, total_count: 2, links: { next } }) }), /duplicate route/);
  await assert.rejects(models({ getJson: async () => ({ data, total_count: 2, links: { next: catalog } }) }), /repeated page/);
});

const now = new Date('2026-12-01T18:00:00Z');
const statusHistory = 'https://status.openai.com/history';
const feedPath = '/api/v2/incidents.json';
function incident(id, created_at, resolved_at, entries = {}) {
  return { id, name: `${id} incident`, created_at, resolved_at, status: 'resolved', impact: 'minor', ...entries };
}

function flightScript(chunk) {
  return `<script>self.__next_f.push(${JSON.stringify([1, chunk])})</script>`;
}

function flightText(id, value) {
  return `${id}:T${Buffer.byteLength(value).toString(16)},${value}`;
}

function archive(data, beforeIncidents = '') {
  const summary = { summary: { components: [{ id: 'api', name: 'OpenAI API' }] } };
  return flightScript(`0:${JSON.stringify(summary)}\n`) + beforeIncidents + flightScript(`1:${JSON.stringify({ incidents: data })}\n`);
}

function requests(feeds) {
  return {
    getJson: async (url) => {
      const parsed = new URL(url);
      assert.equal(parsed.pathname, feedPath);
      assert.ok(Object.hasOwn(feeds, parsed.hostname));
      return { incidents: feeds[parsed.hostname] };
    },
    getText: async (url) => {
      assert.equal(url, statusHistory);
      return archive([
        { id: 'same-id', type: 'incident', affected_components: [{ component_id: 'api' }] },
        { id: 'old', type: 'incident', affected_components: [] },
      ]);
    },
  };
}

test('published incident window uses UTC creation dates and measures only valid closed intervals', async () => {
  const feeds = {
    'status.openai.com': [
      incident('same-id', '2026-11-02T08:00:00+08:00', '2026-11-02T00:45:00Z', { started_at: '2026-11-01T10:00:00Z', updated_at: '2026-11-02T06:00:00Z' }),
      incident('old', '2026-11-01T23:59:59Z', '2026-11-02T00:30:00Z'),
      incident('future', '2026-12-01T18:00:01Z', null),
    ],
    'status.claude.com': [incident('same-id', '2026-11-03T12:00:00Z', '2026-11-03T13:30:00Z', {
      status: 'postmortem', shortlink: 'https://status.claude.com/incidents/same-id',
      components: [{ name: 'UI | beta' }],
      incident_updates: [{ affected_components: [{ name: 'Claude API' }, { name: 'UI | beta' }] }],
    })],
    'status.mistral.ai': [incident('negative', '2026-11-09T20:00:00+08:00', '2026-11-09T19:00:00+08:00', {
      shortlink: 'http://status.mistral.ai/incidents/negative', incident_updates: [{ body: 'The API component had errors.' }],
    })],
    'status.cerebras.ai': [incident('ongoing', '2026-12-01T10:00:00Z', '2026-12-01T12:00:00Z', {
      status: 'monitoring', components: [{ name: 'Inference' }],
    })],
  };
  const result = await recovery({ ...requests(feeds), now });
  assert.deepEqual(result.rows.map(({ id }) => id), ['cerebras:ongoing', 'mistral:negative', 'anthropic:same-id', 'openai:same-id']);
  const [ongoing, negative, claude, openai] = result.rows;
  assert.equal(ongoing.cells.recovery_minutes, null);
  assert.equal(negative.cells.recovery_minutes, null);
  assert.equal(negative.cells.components, null);
  assert.equal(negative.url, `https://status.mistral.ai${feedPath}`);
  assert.equal(claude.cells.recovery_minutes, 90);
  assert.equal(claude.cells.components, 'Claude API|UI \uff5c beta');
  assert.equal(openai.cells.created_at, '2026-11-02T00:00:00.000Z');
  assert.equal(openai.cells.recovery_minutes, 45);
  assert.equal(openai.cells.components, 'OpenAI API');
  assert.equal(openai.url, 'https://status.openai.com/incidents/same-id');
  assert.deepEqual(metrics(result), {
    window_utc: '2026-11-02 \u2192 2026-12-01', incidents: 4, recovery_coverage: '2 / 4 (50%)',
    component_coverage: '3 / 4 (75%)', median_recovery_minutes: 67.5,
  });
  assert.equal(result.chart.length, 30);
  assert.deepEqual(result.chart[0], { label: '2026-11-02', value: 1 });
  assert.deepEqual(result.chart.at(-1), { label: '2026-12-01', value: 1 });
  assert.equal(result.chart.reduce((sum, point) => sum + point.value, 0), 4);
});

test('OpenAI archive skips byte-length Flight text across script chunks before joining real incidents', async () => {
  const feeds = {
    'status.openai.com': [incident('same-id', '2026-11-25T03:00:00Z', '2026-11-25T04:00:00Z')],
    'status.claude.com': [], 'status.mistral.ai': [], 'status.cerebras.ai': [],
  };
  const get = requests(feeds);
  const incidents = [{ id: 'same-id', type: 'incident', affected_components: [{ component_id: 'api' }] }];
  const decoy = `Résolution 📶\n7:${JSON.stringify({ incidents: [{ ...incidents[0], affected_components: [] }] })}\npostmortem`;
  const prefix = ':HL["/asset.css","style"]\n' + flightText('a', decoy) + flightText('b', '第二个\ntext');
  const streamed = archive(incidents, flightScript(prefix.slice(0, 40)) + flightScript(prefix.slice(40)));
  const result = await recovery({ ...get, now, getText: async () => streamed });
  assert.equal(result.rows[0].cells.components, 'OpenAI API');
  assert.equal(metrics(result).component_coverage, '1 / 1 (100%)');
  assert.equal(result.sources.at(-1).url, statusHistory);

  // An archive-looking JSON row inside text must never satisfy archive validation.
  const decoyOnly = flightScript('0:{"summary":{"components":[{"id":"api","name":"OpenAI API"}]}}\n' + flightText('a', decoy));
  await assert.rejects(recovery({ ...get, now, getText: async () => decoyOnly }), /missing incident data/);
  const truncated = streamed + flightScript('c:T100,too short');
  await assert.rejects(recovery({ ...get, now, getText: async () => truncated }), /malformed public history stream/);
});

test('an authoritative API component list removes the history-page dependency', async () => {
  const feeds = {
    'status.openai.com': [
      incident('named', '2026-11-25T03:00:00Z', '2026-11-25T04:00:00Z', { affected_components: [{ name: 'ChatGPT' }] }),
      incident('empty', '2026-11-24T01:00:00Z', '2026-11-24T02:00:00Z', { components: [] }),
    ],
    'status.claude.com': [], 'status.mistral.ai': [], 'status.cerebras.ai': [],
  };
  const result = await recovery({ ...requests(feeds), now, getText: async () => assert.fail('native components should not need HTML') });
  assert.deepEqual(result.rows.map(({ cells }) => cells.components), ['ChatGPT', null]);
  assert.equal(result.sources.some(({ url }) => url === statusHistory), false);
});

test('unmeasurable incidents remain visible while broken required feeds fail', async () => {
  const feeds = {
    'status.openai.com': [], 'status.claude.com': [], 'status.mistral.ai': [],
    'status.cerebras.ai': [incident('unresolved', '2026-11-25T03:00:00Z', '2026-12-01T18:01:00Z')],
  };
  const access = requests(feeds);
  const result = await recovery({ ...access, now });
  assert.equal(result.rows[0].cells.recovery_minutes, null);
  assert.equal(metrics(result).median_recovery_minutes, null);
  assert.equal(metrics(result).recovery_coverage, '0 / 1 (0%)');
  const legacyFeeds = { ...feeds, 'status.openai.com': [incident('same-id', '2026-11-25T03:00:00Z', '2026-11-25T04:00:00Z')] };
  await assert.rejects(recovery({ ...requests(legacyFeeds), now, getText: async () => '<html>unavailable</html>' }), /missing incident data/);
  await assert.rejects(recovery({ ...requests(legacyFeeds), now, getText: async () => archive([]) }), /no matching records/);
  await assert.rejects(recovery({ ...access, now, getJson: async () => ({}) }), /missing public incidents array/);
  await assert.rejects(recovery({ ...requests({ ...feeds, 'status.cerebras.ai': [incident('invalid', '2026-11-31T00:00:00Z', null)] }), now }), /creation timestamp/);
});
