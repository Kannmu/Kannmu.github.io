const CURRENT_PROTOCOL = '2026-07-28';
const LEGACY_PROTOCOLS = ['2025-11-25', '2025-06-18'];
const PROTOCOLS = [CURRENT_PROTOCOL, ...LEGACY_PROTOCOLS];
const VERSION_META = 'io.modelcontextprotocol/protocolVersion';
const CAPABILITIES_META = 'io.modelcontextprotocol/clientCapabilities';
const SITE = 'https://kannmu.com';
const ORIGINS = new Set([SITE, 'https://mcp.kannmu.com', 'https://kannmu-github-io.pages.dev']);
const CATALOG = '/tools/catalog.json';
const MAX_BODY_BYTES = 16 * 1024;
const MAX_QUERY_LENGTH = 120;
const MAX_LIMIT = 25;
const MAX_OFFSET = 10000;
const SERVER_INFO = {
  name: 'top.kannmu/public-catalog',
  title: 'Kannmu Public Catalog',
  version: '1.0.0',
  description: 'Find public browser tools and dataset links on Kannmu.',
  websiteUrl: SITE,
};
const CAPABILITIES = { tools: { listChanged: false } };
const SERVER_META = { 'io.modelcontextprotocol/serverInfo': SERVER_INFO };
const DISCOVERY_CACHE = { ttlMs: 300_000, cacheScope: 'public' };
const SUBJECT_FIELDS = new Map([['tools/call', 'name'], ['prompts/get', 'name'], ['resources/read', 'uri']]);
const TOOL = {
  name: 'search_public_tools',
  title: 'Search public tools',
  description: 'Find public browser tools and dataset links. Omit the query to list tools.',
  inputSchema: {
    type: 'object',
    properties: {
      query: { type: 'string', maxLength: MAX_QUERY_LENGTH, description: 'Words from a tool name, summary, or category.' },
      language: { type: 'string', enum: ['en', 'zh-CN'], default: 'en' },
      limit: { type: 'integer', minimum: 1, maximum: MAX_LIMIT, default: 10 },
      offset: { type: 'integer', minimum: 0, maximum: MAX_OFFSET, default: 0 },
    },
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};
const DATA_TOOLS = [
  { name: 'compare_ai_model_prices', title: 'Compare AI model prices', description: 'Read the published Kannmu AI price snapshot and filter by provider or model.', path: '/tools/ai-prices/data.json', properties: { query: { type: 'string', maxLength: MAX_QUERY_LENGTH }, limit: { type: 'integer', minimum: 1, maximum: MAX_LIMIT, default: 10 } } },
  { name: 'plan_gguf_size', title: 'Plan GGUF model size', description: 'Find GGUF files and their exact total and shard sizes.', path: '/tools/gguf-size-planner/data.json', properties: { query: { type: 'string', maxLength: MAX_QUERY_LENGTH }, limit: { type: 'integer', minimum: 1, maximum: MAX_LIMIT, default: 10 } } },
  { name: 'search_journal_apc', title: 'Search journal APC', description: 'Search the frozen journal APC snapshot by title, ISSN, or publisher.', path: '/tools/journal-apc-compare/data.json', properties: { query: { type: 'string', maxLength: MAX_QUERY_LENGTH }, limit: { type: 'integer', minimum: 1, maximum: MAX_LIMIT, default: 10 } } },
  { name: 'search_paper_status', title: 'Search paper status', description: 'Search Retraction Watch publication notices by DOI, PMID, or title.', path: '/tools/paper-status-lookup/data.json', properties: { query: { type: 'string', maxLength: MAX_QUERY_LENGTH }, limit: { type: 'integer', minimum: 1, maximum: MAX_LIMIT, default: 10 } } },
  { name: 'calculate_china_holidays', title: 'Calculate China holiday dates', description: 'Return the published China holiday schedule for a year.', path: '/tools/china-holiday-planner/data.json', properties: { year: { type: 'integer', minimum: 2018, maximum: 2100 } } },
].map(tool => ({ ...tool, inputSchema: { type: 'object', properties: tool.properties, additionalProperties: false }, annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }));
const ALL_TOOLS = [TOOL, ...DATA_TOOLS];
const HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin, Accept' };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const requestId = value => typeof value === 'string' || Number.isSafeInteger(value);
const localized = (values, language) => values?.[language] || values?.en || values?.['zh-CN'];
const normalize = value => value.normalize('NFKC').toLowerCase().trim();
const rowValues = value => Array.isArray(value) ? value.flatMap(rowValues) : object(value) ? Object.values(value).flatMap(rowValues) : [value];

function empty(status, extra = {}) {
  return new Response(null, { status, headers: { ...HEADERS, ...extra } });
}

function rpc(id, payload, status = 200) {
  return Response.json({ jsonrpc: '2.0', id, ...payload }, { status, headers: HEADERS });
}

function error(id, code, message, status = 200, data) {
  return rpc(id, { error: { code, message, ...(data && { data }) } }, status);
}

function matchingSubject(header, subject) {
  if (header === null || typeof subject !== 'string') return false;
  const encoded = /^=\?base64\?(.+)\?=$/.exec(header);
  if (!encoded) return header === subject;
  try {
    const bytes = Uint8Array.from(atob(encoded[1]), letter => letter.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes) === subject;
  } catch {
    return false;
  }
}

function acceptsJson(header) {
  if (header === null) return true;
  const ranges = header.split(',').map(part => part.toLowerCase().split(';').map(value => value.trim()));
  for (const mediaType of ['application/json', 'application/*', '*/*']) {
    const matches = ranges.filter(([type]) => type === mediaType);
    if (matches.length) return matches.some(([, ...params]) => Number(params.find(value => value.startsWith('q='))?.slice(2) ?? 1) > 0);
  }
  return false;
}

async function readMessage(body) {
  if (!body) return {};
  const reader = body.getReader();
  const bytes = new Uint8Array(MAX_BODY_BYTES);
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return { message: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length))) };
      if (length + value.byteLength > MAX_BODY_BYTES) {
        void reader.cancel().catch(() => {});
        return { tooLarge: true };
      }
      bytes.set(value, length);
      length += value.byteLength;
    }
  } catch {
    return {};
  } finally {
    reader.releaseLock();
  }
}

function validArguments(args) {
  return object(args) && Object.keys(args).every(key => Object.hasOwn(TOOL.inputSchema.properties, key))
    && (args.query === undefined || (typeof args.query === 'string' && [...args.query].length <= MAX_QUERY_LENGTH))
    && (args.language === undefined || args.language === 'en' || args.language === 'zh-CN')
    && (args.limit === undefined || (Number.isInteger(args.limit) && args.limit >= 1 && args.limit <= MAX_LIMIT))
    && (args.offset === undefined || (Number.isInteger(args.offset) && args.offset >= 0 && args.offset <= MAX_OFFSET));
}

async function searchCatalog({ request, env }, { query = '', language = 'en', limit = 10, offset = 0 }) {
  // Only the Pages asset binding is called. No input is used as a path or forwarded as a header.
  const asset = await env.ASSETS.fetch(new Request(new URL(CATALOG, request.url), { redirect: 'manual' }));
  if (!asset.ok) throw new Error('Catalog unavailable');
  const { groups, tools } = await asset.json();
  const tokens = normalize(query).split(/\s+/u).filter(Boolean);
  const matches = tools.filter(tool => {
    if (!tokens.length) return true;
    const group = groups.find(item => item.id === tool.group);
    const subgroup = group?.subgroups.find(item => item.id === tool.subgroup);
    const searchable = normalize([
      tool.id, tool.name, tool.group, tool.subgroup,
      ...Object.values(tool.summary ?? {}), ...Object.values(group?.name ?? {}), ...Object.values(subgroup?.name ?? {}),
    ].join(' '));
    return tokens.every(token => searchable.includes(token));
  });

  return {
    language,
    total: matches.length,
    nextOffset: offset + limit < matches.length ? offset + limit : null,
    tools: matches.slice(offset, offset + limit).map(tool => ({
      id: tool.id,
      name: tool.name,
      url: language === 'zh-CN' ? tool.localized_urls?.['zh-CN'] || tool.url : tool.url,
      summary: localized(tool.summary, language),
      access: localized(tool.access, language),
      ...(tool.resources ? { resources: tool.resources } : {}),
    })),
  };
}

async function readSnapshot({ request, env }, tool) {
  const response = await env.ASSETS.fetch(new Request(new URL(tool.path, request.url), { redirect: 'manual' }));
  if (!response.ok) throw new Error('Snapshot unavailable');
  return response.json();
}

function validateDataArguments(tool, args) {
  if (!object(args) || Object.keys(args).some(key => !Object.hasOwn(tool.properties, key))) return false;
  if (args.query !== undefined && (typeof args.query !== 'string' || [...args.query].length > MAX_QUERY_LENGTH)) return false;
  if (args.limit !== undefined && (!Number.isInteger(args.limit) || args.limit < 1 || args.limit > MAX_LIMIT)) return false;
  return args.year === undefined || (Number.isInteger(args.year) && args.year >= 2018 && args.year <= 2100);
}

async function querySnapshot(context, tool, args) {
  const snapshot = await readSnapshot(context, tool);
  if (tool.name === 'calculate_china_holidays') {
    const year = args.year ?? snapshot.default_year;
    const schedule = snapshot.years?.find(item => item.year === year);
    return { tool: tool.name, year, timezone: snapshot.calendar_timezone, schedule: schedule ?? null };
  }
  const query = normalize(args.query ?? '');
  const limit = args.limit ?? 10;
  let rows;
  if (tool.name === 'compare_ai_model_prices') {
    const plans = new Map((snapshot.providers ?? []).flatMap(provider =>
      (provider.plans ?? []).map(plan => [plan.id, { provider: provider.name, provider_id: provider.id, plan: plan.name }])));
    rows = (snapshot.quotes ?? []).map(row => ({ ...row, ...(plans.get(row.plan) ?? {}) }));
  } else if (tool.name === 'plan_gguf_size') {
    rows = (snapshot.rows ?? []).map(row => ({ id: row.id, url: row.url, ...row.cells }));
  } else if (tool.name === 'search_paper_status') {
    const journals = snapshot.journals ?? [];
    const updateTypes = snapshot.update_types ?? [];
    rows = (snapshot.records ?? []).map(([title, journalIndex, updateTypeIndex, noticeDate, paperDoi, paperPmid, noticeDoi, noticePmid]) => ({
      title,
      journal: journals[journalIndex] ?? null,
      update_type: updateTypes[updateTypeIndex] ?? null,
      notice_date: noticeDate,
      paper_doi: paperDoi,
      paper_pmid: paperPmid,
      notice_doi: noticeDoi,
      notice_pmid: noticePmid,
    }));
  } else {
    const collection = snapshot.records ?? snapshot.rows ?? snapshot.quotes ?? [];
    rows = Array.isArray(collection) ? collection : Object.values(collection);
  }
  const matches = !query ? rows : rows.filter(row => normalize(rowValues(row).filter(value => value !== null && value !== undefined).join(' ')).includes(query));
  return { tool: tool.name, snapshot: { schema_version: snapshot.schema_version ?? snapshot.schema ?? 1, updated_at: snapshot.updated_at ?? snapshot.checkedAt ?? null, total: rows.length }, total: matches.length, records: matches.slice(0, limit) };
}

export async function onRequest(context) {
  const { request } = context;
  const origin = request.headers.get('Origin');
  if (origin !== null && (!ORIGINS.has(origin) || origin !== new URL(request.url).origin)) return empty(403);
  if (request.method !== 'POST') return empty(405, { Allow: 'POST' });
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return empty(415);
  if (!acceptsJson(request.headers.get('Accept'))) return empty(406);

  const version = request.headers.get('MCP-Protocol-Version');
  const length = request.headers.get('Content-Length');
  if (length !== null && !/^\d+$/.test(length)) return empty(400);
  if (length !== null && Number(length) > MAX_BODY_BYTES) return empty(413);
  const { message, tooLarge } = await readMessage(request.body);
  if (tooLarge) return empty(413);
  if (message === undefined) return error(null, -32700, 'Parse error', 400);

  if (!object(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string' || !message.method
      || (Object.hasOwn(message, 'id') && !requestId(message.id))
      || Object.hasOwn(message, 'result') || Object.hasOwn(message, 'error')) {
    return error(null, -32600, 'Invalid Request', 400);
  }
  const { id, method, params = {} } = message;
  if (version !== null && !PROTOCOLS.includes(version)) {
    return error(id ?? null, -32022, 'Unsupported protocol version', 400, { supported: PROTOCOLS, requested: version });
  }

  const meta = params?._meta;
  const modern = version === CURRENT_PROTOCOL || meta?.[VERSION_META] === CURRENT_PROTOCOL;
  if (!object(params)) return error(id ?? null, -32602, 'Invalid params', modern || id === undefined ? 400 : 200);
  if (modern) {
    if (!object(meta) || typeof meta[VERSION_META] !== 'string' || !object(meta[CAPABILITIES_META])) {
      return error(id ?? null, -32602, 'Missing or invalid protocol metadata', 400);
    }
    const subject = SUBJECT_FIELDS.get(method);
    if (version !== meta[VERSION_META] || request.headers.get('Mcp-Method') !== method
        || (subject && !matchingSubject(request.headers.get('Mcp-Name'), params[subject]))) {
      return error(id ?? null, -32020, 'MCP headers do not match the request', 400);
    }
  }
  if (id === undefined) return empty(202);

  const success = (result, metadata = {}) => rpc(id, {
    result: modern ? { ...result, ...metadata, resultType: 'complete', _meta: SERVER_META } : result,
  });
  switch (method) {
    case 'initialize':
      if (modern) break;
      if (typeof params.protocolVersion !== 'string' || !params.protocolVersion
          || !object(params.capabilities) || !object(params.clientInfo)
          || typeof params.clientInfo.name !== 'string' || typeof params.clientInfo.version !== 'string') {
        return error(id, -32602, 'Invalid initialize params');
      }
      return success({
        protocolVersion: LEGACY_PROTOCOLS.includes(params.protocolVersion) ? params.protocolVersion : LEGACY_PROTOCOLS[0],
        capabilities: CAPABILITIES,
        serverInfo: SERVER_INFO,
      });
    case 'server/discover':
      if (modern) return success({ supportedVersions: PROTOCOLS, capabilities: CAPABILITIES }, DISCOVERY_CACHE);
      break;
    case 'ping':
      return success({});
    case 'tools/list':
      if (params.cursor !== undefined) return error(id, -32602, 'Unknown tools cursor');
      return success({ tools: ALL_TOOLS }, DISCOVERY_CACHE);
    case 'tools/call': {
      const calledTool = ALL_TOOLS.find(tool => tool.name === params.name);
      if (!calledTool) return error(id, -32602, 'Unknown tool');
      const args = params.arguments === undefined ? {} : params.arguments;
      if (calledTool === TOOL ? !validArguments(args) : !validateDataArguments(calledTool, args)) return error(id, -32602, 'Invalid tool arguments');
      try {
        const structuredContent = calledTool === TOOL ? await searchCatalog(context, args) : await querySnapshot(context, calledTool, args);
        return success({ content: [{ type: 'text', text: JSON.stringify(structuredContent) }], structuredContent });
      } catch {
        return success({ isError: true, content: [{ type: 'text', text: 'The public tool catalog is unavailable.' }] });
      }
    }
  }
  return error(id, -32601, 'Method not found', modern ? 404 : 200);
}
