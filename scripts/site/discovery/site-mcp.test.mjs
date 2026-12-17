import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';

const source = readFileSync(new URL('../../../functions/mcp.js', import.meta.url), 'utf8');
const { onRequest } = await import(`data:text/javascript,${encodeURIComponent(source)}`);
const site = 'https://kannmu.com';
const modern = '2026-07-28';
const version = '2025-11-25';
const previous = '2025-06-18';
const accept = 'application/json, text/event-stream';
const capability = 'search_public_tools';
const expectedTools = [
  capability,
  'compare_ai_model_prices',
  'plan_gguf_size',
  'search_journal_apc',
  'search_paper_status',
  'calculate_china_holidays',
];
const bootstrap = protocolVersion => ({ protocolVersion, capabilities: {}, clientInfo: { name: 'test', version: '1' } });
const rpc = (method, params, id = 1) => ({ jsonrpc: '2.0', id, method, params });
const fixture = {
  groups: [{ id: 'travel', name: { en: 'Travel & Culture' }, subgroups: [] }],
  tools: [{
    id: 'fixture-planner', name: 'Fixture Planner', group: 'travel',
    url: `${site}/tools/fixture-planner/`, localized_urls: { 'zh-CN': `${site}/zh/tools/fixture-planner/` },
    summary: { en: 'Compare journeys', 'zh-CN': '\u6bd4\u8f83\u65c5\u884c' },
    access: { en: 'No sign-in' }, resources: { data: `${site}/tools/fixture-planner/data.json` },
  }, {
    id: 'fixture-art', name: 'Fixture Art', group: 'travel', url: `${site}/tools/fixture-art/`,
    summary: { en: 'Browse art' },
  }],
};

function client({ asset = () => Response.json(fixture) } = {}) {
  const assetRequests = [];
  const env = { ASSETS: { fetch: request => { assetRequests.push(request); return asset(); } } };
  function post(payload, { headers = {}, body, url = `${site}/mcp` } = {}) {
    return onRequest({
      request: new Request(url, {
        method: 'POST', headers: { Accept: accept, 'Content-Type': 'application/json', ...headers },
        body: body === undefined ? JSON.stringify(payload) : body, duplex: 'half',
      }),
      env,
    });
  }
  return { assetRequests, env, post };
}

test('real HTTP initialize, initialized, tool listing and versioned tool call', async () => {
  const build = process.env.SITE_MCP_BUILD_DIR;
  const { env, assetRequests } = client(build ? {
    asset: () => new Response(readFileSync(join(build, 'tools/catalog.json'))),
  } : {});
  const server = createServer(async (req, res) => {
    try {
      const request = new Request(`http://${req.headers.host}${req.url}`, {
        method: req.method, headers: req.headers, body: Readable.toWeb(req), duplex: 'half',
      });
      const response = await onRequest({ request, env });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      res.writeHead(500).end(String(error));
    }
  });
  server.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}`;
    const send = (payload, protocol) => fetch(`${base}/mcp`, {
      method: 'POST',
      headers: { Accept: accept, 'Content-Type': 'application/json', ...(protocol && { 'MCP-Protocol-Version': protocol }) },
      body: JSON.stringify(payload),
    });
    let response = await send(rpc('initialize', bootstrap(version), 'initialize'));
    assert.equal(response.status, 200);
    assert.match(response.headers.get('Content-Type'), /^application\/json/);
    assert.equal(response.headers.get('MCP-Session-Id'), null);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    const handshake = await response.json();
    assert.equal(handshake.id, 'initialize');
    assert.equal(handshake.result.protocolVersion, version);
    assert.deepEqual(handshake.result.capabilities, { tools: { listChanged: false } });

    response = await send({ jsonrpc: '2.0', method: 'notifications/initialized' }, version);
    assert.equal(response.status, 202);
    assert.equal(await response.text(), '');

    response = await send(rpc('tools/list'), version);
    const { result } = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(result.tools.map(tool => tool.name), expectedTools);
    assert.equal(result.tools[0].annotations.readOnlyHint, true);
    assert.equal(assetRequests.length, 0);

    response = await send(rpc('tools/call', { name: capability, arguments: {
      query: build ? 'ai-prices' : 'compare travel', language: 'zh-CN', limit: 1,
    } }), version);
    assert.equal(response.status, 200);
    const { result: call } = await response.json();
    assert.deepEqual(JSON.parse(call.content[0].text), call.structuredContent);
    assert.equal(call.structuredContent.total, 1);
    const [tool] = call.structuredContent.tools;
    assert.equal(tool.id, build ? 'ai-prices' : 'fixture-planner');
    if (!build) {
      assert.equal(tool.url, `${site}/zh/tools/fixture-planner/`);
      assert.equal(tool.summary, '\u6bd4\u8f83\u65c5\u884c');
    }
    assert.equal(tool.resources.data, `${site}/tools/${tool.id}/data.json`);
    assert.deepEqual(assetRequests.map(request => [request.method, request.url]), [['GET', `${base}/tools/catalog.json`]]);
  } finally {
    server.close();
  }
});

const pagesOrigin = process.env.SITE_MCP_ORIGIN;

test('the Pages asset binding returns real catalog results for both protocol generations', { skip: !pagesOrigin }, async () => {
  const endpoint = new URL('/mcp', pagesOrigin);
  // Local Pages uses the HTTP transport. The deployed browser bridge also sends its allowed Origin.
  const origin = endpoint.protocol === 'https:' ? { Origin: endpoint.origin } : {};
  const send = (method, params, headers, id = 1) => fetch(endpoint, {
    method: 'POST',
    headers: { ...origin, Accept: accept, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ jsonrpc: '2.0', ...(id === null ? {} : { id }), method, params }),
  });
  const modernCall = (method, params, headers) => send(method, {
    ...params,
    _meta: {
      'io.modelcontextprotocol/protocolVersion': modern,
      'io.modelcontextprotocol/clientInfo': bootstrap(modern).clientInfo,
      'io.modelcontextprotocol/clientCapabilities': {},
    },
  }, { 'MCP-Protocol-Version': modern, 'Mcp-Method': method, ...headers });
  const discovery = await modernCall('server/discover');
  assert.equal(discovery.status, 200);
  assert.ok((await discovery.json()).result.supportedVersions.includes(modern));
  const list = await modernCall('tools/list');
  assert.equal(list.status, 200);
  assert.deepEqual((await list.json()).result.tools.map(tool => tool.name), expectedTools);

  const params = { name: capability, arguments: { query: 'Flight Planner', language: 'zh-CN', limit: 1 } };
  const modernSearch = await modernCall('tools/call', params, { 'Mcp-Name': capability });
  assert.equal(modernSearch.status, 200);
  const { result } = await modernSearch.json();
  assert.equal(result.resultType, 'complete');
  assert.equal(result.structuredContent.tools[0].url, `${site}/tools/flight-planner/zh/`);

  const handshake = await send('initialize', bootstrap(version));
  assert.equal(handshake.status, 200);
  assert.equal((await handshake.json()).result.protocolVersion, version);
  const legacyHeaders = { 'MCP-Protocol-Version': version };
  assert.equal((await send('notifications/initialized', undefined, legacyHeaders, null)).status, 202);
  const legacySearch = await send('tools/call', params, legacyHeaders);
  assert.equal(legacySearch.status, 200);
  assert.deepEqual((await legacySearch.json()).result.structuredContent, result.structuredContent);
});

test('bilingual search, pagination, and URL-shaped queries stay on the fixed asset', async () => {
  const { post, assetRequests } = client();
  const call = async args => (await (await post(rpc('tools/call', { name: capability, arguments: args }), {
    headers: { 'MCP-Protocol-Version': previous, Authorization: 'not-for-assets' },
  })).json()).result.structuredContent;
  const first = await call({ limit: 1 });
  assert.equal(first.language, 'en');
  assert.equal(first.total, 2);
  assert.equal(first.nextOffset, 1);
  const second = await call({ limit: 1, offset: first.nextOffset });
  assert.equal(second.nextOffset, null);
  assert.equal(second.tools[0].id, 'fixture-art');
  assert.equal((await call({ query: '\u65c5\u884c' })).tools[0].id, 'fixture-planner');
  assert.deepEqual((await call({ query: 'https://example.invalid/internal' })).tools, []);
  assert.equal(assetRequests.length, 4);
  for (const request of assetRequests) {
    assert.equal(request.url, `${site}/tools/catalog.json`);
    assert.equal(request.redirect, 'manual');
    assert.equal(request.headers.get('Authorization'), null);
  }
});

test('origin, methods, media types and protocol versions have explicit HTTP behavior', async () => {
  const { post, env, assetRequests } = client();
  for (const method of ['GET', 'DELETE', 'OPTIONS', 'HEAD', 'PUT']) {
    const response = await onRequest({ request: new Request(`${site}/mcp`, { method }), env });
    assert.equal(response.status, 405, method);
    assert.equal(response.headers.get('Allow'), 'POST');
  }
  for (const [origin, url] of [
    ['https://example.invalid'], ['null'], [`${site}.example.invalid`],
    ['https://example.invalid', 'https://example.invalid/mcp'],
    ['https://kannmu-github-io.pages.dev'],
  ]) {
    assert.equal((await post(rpc('ping'), { url, headers: { Origin: origin } })).status, 403, origin);
  }
  assert.equal((await onRequest({ request: new Request(`${site}/mcp`, { headers: { Origin: 'https://example.invalid' } }), env })).status, 403);
  assert.equal((await post(rpc('ping'), { headers: { Origin: site } })).status, 200);
  assert.equal((await post(rpc('ping'), { headers: { 'Content-Type': 'text/plain' } })).status, 415);
  for (const type of ['text/event-stream', 'application/json;q=0, */*;q=1']) {
    assert.equal((await post(rpc('ping'), { headers: { Accept: type } })).status, 406);
  }
  for (const requested of [version, previous, '1999-01-01']) {
    const response = await post(rpc('initialize', bootstrap(requested)));
    assert.equal((await response.json()).result.protocolVersion, requested === previous ? previous : version);
  }
  for (const unsupported of ['incorrect', '']) {
    const response = await post(rpc('tools/list'), { headers: { 'MCP-Protocol-Version': unsupported } });
    assert.equal(response.status, 400);
    assert.deepEqual((await response.json()).error.data, { supported: [modern, version, previous], requested: unsupported });
  }
  const unknown = await post(rpc('resources/list'));
  assert.equal(unknown.status, 200);
  assert.equal((await unknown.json()).error.code, -32601);
  assert.equal(assetRequests.length, 0);
});

test('the browser bridge can discover and search without a legacy handshake', async () => {
  const { post, assetRequests } = client();
  const send = (method, params, headers) => post(rpc(method, {
    ...params,
    _meta: {
      'io.modelcontextprotocol/protocolVersion': modern,
      'io.modelcontextprotocol/clientCapabilities': {},
    },
  }), { headers: { 'MCP-Protocol-Version': modern, 'Mcp-Method': method, ...headers } });
  const discovered = await send('server/discover');
  assert.equal(discovered.status, 200);
  const { result } = await discovered.json();
  assert.equal(result.resultType, 'complete');
  assert.deepEqual(result.supportedVersions, [modern, version, previous]);
  assert.equal(result._meta['io.modelcontextprotocol/serverInfo'].title, 'Kannmu Public Catalog');
  assert.equal(result.cacheScope, 'public');
  assert.ok(result.ttlMs > 0);
  const listed = await send('tools/list');
  assert.equal(listed.status, 200);
  assert.deepEqual((await listed.json()).result.tools.map(tool => tool.name), expectedTools);
  const args = { name: capability, arguments: { query: 'Journeys', language: 'zh-CN', limit: 1 } };
  for (const headers of [{}, { 'Mcp-Name': 'other' }, { 'Mcp-Name': capability, 'Mcp-Method': 'tools/list' }]) {
    const invalid = await send('tools/call', args, headers);
    assert.equal(invalid.status, 400);
    assert.equal((await invalid.json()).error.code, -32020);
  }
  assert.equal(assetRequests.length, 0);
  const response = await send('tools/call', args, { 'Mcp-Name': capability });
  assert.equal(response.status, 200);
  const { result: found } = await response.json();
  assert.equal(found.resultType, 'complete');
  assert.equal(found.structuredContent.tools[0].id, 'fixture-planner');
  assert.equal(assetRequests.length, 1);
  const unknown = await send('resources/list');
  assert.equal(unknown.status, 404);
  assert.equal((await unknown.json()).error.code, -32601);
});

test('rejects oversized, malformed and non-single requests without reading the catalog', async () => {
  const { post, assetRequests } = client();
  const maxBytes = 16 * 1024;
  const ping = JSON.stringify(rpc('ping'));
  const padded = ping + ' '.repeat(maxBytes - ping.length);
  assert.equal((await post(null, { body: padded })).status, 200);
  assert.equal((await post(null, { headers: { 'Content-Length': String(maxBytes + 1) }, body: ping })).status, 413);
  assert.equal((await post(null, { headers: { 'Content-Length': 'wrong' }, body: ping })).status, 400);
  for (const headers of [{}, { 'Content-Length': String(maxBytes) }]) {
    let cancelled = false;
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(padded));
        controller.enqueue(new Uint8Array([32]));
      },
      cancel() { cancelled = true; },
    });
    assert.equal((await post(null, { headers, body })).status, 413);
    assert.equal(cancelled, true);
  }
  for (const body of ['{', new Uint8Array([0xff])]) {
    const response = await post(null, { body });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, -32700);
  }
  for (const invalid of [[rpc('ping')], null, { ...rpc('ping'), id: null }]) {
    const response = await post(invalid);
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, -32600);
  }
  assert.equal(assetRequests.length, 0);
});

test('invalid tool arguments fail before asset access; an asset outage is a tool error', async () => {
  const { post, assetRequests } = client({ asset: () => new Response(null, { status: 404 }) });
  for (const args of [null, { url: 'https://example.invalid' }, { query: 'x'.repeat(121) }, { language: 'zh' }, { limit: 26 }, { offset: -1 }]) {
    const response = await post(rpc('tools/call', { name: capability, arguments: args }));
    assert.equal((await response.json()).error.code, -32602);
  }
  assert.equal((await (await post(rpc('tools/call', { name: 'missing' }))).json()).error.code, -32602);
  assert.equal(assetRequests.length, 0);
  const response = await post(rpc('tools/call', { name: capability }));
  assert.equal((await response.json()).result.isError, true);
  assert.equal(assetRequests.length, 1);
});

test('the legacy scanner and SEP-2127 discovery cards describe the live endpoint', async () => {
  const read = path => JSON.parse(readFileSync(new URL(`../../../public/.well-known/${path}`, import.meta.url), 'utf8'));
  const legacy = read('mcp/server-card.json');
  const discovery = read('mcp/discovery-card.json');
  const catalog = read('ai-catalog.json');
  const { post } = client();
  const { result } = await (await post(rpc('initialize', bootstrap(version)))).json();
  assert.deepEqual(legacy.transport, { type: 'streamable-http', endpoint: `${site}/mcp` });
  assert.deepEqual(legacy.capabilities, result.capabilities);
  assert.deepEqual(legacy.auth, { type: 'none' });
  assert.equal(discovery.$schema, 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json');
  for (const key of ['name', 'title', 'version']) {
    assert.equal(legacy.serverInfo[key], result.serverInfo[key]);
    assert.equal(discovery[key], result.serverInfo[key]);
  }
  assert.equal(discovery.description, result.serverInfo.description);
  assert.deepEqual(discovery.remotes, [{
    type: 'streamable-http', url: legacy.transport.endpoint, supportedProtocolVersions: [modern, result.protocolVersion, previous],
  }]);
  assert.equal(legacy.protocolVersion, result.protocolVersion);
  assert.deepEqual(catalog.entries, [{
    identifier: 'urn:air:kannmu.com:public-catalog:mcp', type: 'application/mcp-server-card+json',
    url: `${site}/.well-known/mcp/discovery-card.json`,
  }]);
  assert.equal(catalog.specVersion, '0.9');
});
