import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { staticArtifacts } from './tool-static-overviews.mjs';

const origin = 'https://kannmu.com';
const source = fileURLToPath(new URL('../../../docs/', import.meta.url));
const site = process.env.AGENT_DISCOVERY_SITE_DIR && resolve(process.env.AGENT_DISCOVERY_SITE_DIR);
const apiCatalogURL = '/.well-known/api-catalog';
const skillsIndexURL = '/.well-known/agent-skills/index.json';
const openapiURL = '/developers/openapi.json';
const guides = [['/developers/', 'en'], ['/developers/zh/', 'zh-CN']];
const publicData = {
  '/tools/catalog.json': '/tool-catalog.json',
  '/games/catalog.json': '/game-catalog.json',
  '/gyms/catalog.json': '/gym-catalog.json',
  '/search.json': '/search.json',
  '/tools/gguf-size-planner/data.json': '/tools/gguf-size-planner/data.json',
  '/about/profile.json': '/author-profile.json',
};

const bytes = (dir, url) => readFileSync(resolve(dir, `.${url}`));
const text = (dir, url) => bytes(dir, url).toString('utf8');
const json = (dir, url) => JSON.parse(text(dir, url));
const sha256 = (buf) => `sha256:${createHash('sha256').update(buf).digest('hex')}`;
const normalizedText = (buf) => Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'));
const openapi = json(source, openapiURL);
const index = json(source, skillsIndexURL);

function splitFrontMatter(buf) {
  assert.ok(buf.subarray(0, 4).equals(Buffer.from('---\n')), 'Expected LF YAML front matter');
  const end = buf.indexOf('\n---\n', 4);
  assert.ok(end >= 0, 'Unclosed YAML front matter');
  return [buf.subarray(4, end).toString('utf8'), buf.subarray(end + 5)];
}

function schemaRef(ref) {
  const local = /^#\/components\/schemas\/(\w+)$/.exec(ref);
  assert.ok(local, `Expected local schema reference: ${ref}`);
  assert.ok(Object.hasOwn(openapi.components.schemas, local[1]), `Unresolved schema: ${ref}`);
  return openapi.components.schemas[local[1]];
}

function checkReferences(node) {
  if (!node || typeof node !== 'object') return;
  if (node.$ref) schemaRef(node.$ref);
  Object.values(node).forEach(checkReferences);
}

// Check the small schema subset used here; this is a payload regression, not an OpenAPI validator.
function checkPayload(value, schema, at) {
  if (schema.$ref) checkPayload(value, schemaRef(schema.$ref), at);
  for (const component of schema.allOf ?? []) checkPayload(value, component, at);
  const type = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
  if (schema.type) {
    const types = [schema.type].flat();
    assert.ok(types.includes(type) || (types.includes('integer') && Number.isInteger(value)),
      `${at}: expected ${types.join(' or ')}, got ${type}`);
  }
  if (Object.hasOwn(schema, 'const')) assert.equal(value, schema.const, at);
  if (schema.enum) assert.ok(schema.enum.includes(value), `${at}: unexpected enum value ${value}`);
  if (schema.format === 'uri') assert.doesNotThrow(() => new URL(value), at);
  if (schema.format === 'date-time') assert.ok(/^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value)), at);
  for (const field of schema.required ?? []) assert.ok(Object.hasOwn(value, field), `${at}: missing ${field}`);
  for (const [field, child] of Object.entries(schema.properties ?? {})) {
    if (Object.hasOwn(value, field)) checkPayload(value[field], child, `${at}.${field}`);
  }
  if (schema.items) value.forEach((item, i) => checkPayload(item, schema.items, `${at}[${i}]`));
}

test('RFC 9727 linkset covers only canonical public OpenAPI GET endpoints', () => {
  const catalog = json(source, apiCatalogURL);
  const paths = Object.keys(publicData).sort();
  assert.deepEqual(catalog.linkset.map(({ anchor }) => anchor).sort(), paths.map((path) => origin + path));
  assert.match(openapi.openapi, /^3\.1\.\d+$/);
  assert.ok(openapi.info.title && openapi.info.version);
  assert.deepEqual(openapi.servers, [{ url: origin }]);
  assert.equal(openapi.externalDocs.url, origin + guides[0][0]);
  assert.equal(openapi.security, undefined);
  assert.equal(openapi.components.securitySchemes, undefined);
  assert.deepEqual(Object.keys(openapi.paths).sort(), paths);
  const operationIds = new Set();
  for (const [path, template] of Object.entries(publicData)) {
    const [frontMatter] = splitFrontMatter(normalizedText(bytes(source, template)));
    const permalink = /^permalink: (.*)$/m.exec(frontMatter)?.[1];
    assert.equal(permalink ?? template, path);
    const item = openapi.paths[path];
    assert.deepEqual(Object.keys(item), ['get']);
    const { get } = item;
    assert.ok(get.operationId && !operationIds.has(get.operationId), path);
    operationIds.add(get.operationId);
    for (const field of ['security', 'parameters', 'requestBody']) assert.equal(get[field], undefined, path);
    assert.ok(get.responses['200'].description, path);
    assert.ok(get.responses['200'].content['application/json'].schema, path);
  }
  for (const links of catalog.linkset) {
    assert.deepEqual(links['service-desc'], [{ href: origin + openapiURL, type: 'application/json' }]);
    assert.deepEqual(links['service-doc'], guides.map(([url, lang]) => ({
      href: origin + url, type: 'text/html', hreflang: [lang],
    })));
  }
  checkReferences(openapi);
});

test('developer guides link to discovery files, data interfaces, and their translations', () => {
  for (const [url, lang] of guides) {
    const file = normalizedText(bytes(source, `${url}index.md`));
    const [frontMatter, body] = splitFrontMatter(file);
    assert.ok(frontMatter.split('\n').includes(`lang: ${lang}`));
    assert.ok(frontMatter.split('\n').includes(`permalink: ${url}`));
    const otherGuide = guides.find(([other]) => other !== url)[0];
    for (const link of [apiCatalogURL, skillsIndexURL, openapiURL, otherGuide, ...Object.keys(publicData)]) {
      assert.ok(body.toString('utf8').includes(`'${link}' | relative_url`), `${url}: missing ${link}`);
    }
  }
});

test('Agent Skills v0.2 index covers the general and all six domain bundles', () => {
  assert.equal(index.$schema, 'https://schemas.agentskills.io/discovery/0.2.0/schema.json');
  const domains = ['ai-models', 'research-publishing', 'travel-culture', 'imaging-creative', 'development', 'games-simulations'];
  assert.deepEqual(new Set(index.skills.map(({ name }) => name)), new Set(['kannmu-public-data', ...domains.map(name => 'kannmu-' + name)]));
  assert.equal(index.skills.length, domains.length + 1);
  for (const skill of index.skills) {
    assert.equal(skill.type, 'skill-md');
    assert.match(skill.name, /^(?=.{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(skill.description.length > 0 && skill.description.length <= 1024);
    const url = new URL(skill.url, origin + skillsIndexURL);
    assert.equal(url.href, `${origin}/.well-known/agent-skills/${skill.name}/SKILL.md`);
    assert.match(skill.digest, /^sha256:[0-9a-f]{64}$/);

    const file = bytes(source, url.pathname.replace(/SKILL\.md$/, 'skill-source.txt'));
    assert.ok(!file.includes(13), 'Skill source must use LF line endings');
    const [jekyll, payload] = splitFrontMatter(file);
    assert.ok(jekyll.split('\n').includes(`permalink: ${url.pathname}`));
    assert.ok(jekyll.split('\n').includes('layout: null'));
    assert.ok(jekyll.split('\n').includes('render_with_liquid: false'));
    const [metadata, body] = splitFrontMatter(payload);
    assert.ok(metadata.split('\n').includes(`name: ${skill.name}`));
    assert.ok(metadata.split('\n').includes(`description: ${skill.description}`));
    const bodyText = body.toString('utf8');
    assert.ok(bodyText.includes(origin + '/tools/catalog.json'));
    if (skill.name !== 'kannmu-public-data') {
      const contexts = [...new Set(bodyText.match(/https:\/\/kannmu\.com\/tools\/[a-z0-9-]+\/llms\.txt/g))];
      assert.ok(contexts.length > 3, 'A domain skill must cover more than three tools');
      for (const link of contexts) assert.ok(bytes(source, new URL(link).pathname).length, link);
    }
    assert.equal(sha256(payload), skill.digest, 'Update the index when the served skill payload changes');
    if (site) {
      const built = bytes(site, url.pathname);
      // Ruby text mode emits CRLF on Windows. The Linux Pages build must match byte for byte.
      assert.equal(sha256(process.platform === 'win32' ? normalizedText(built) : built), skill.digest,
        `Build changed the bytes of ${url.pathname}`);
    }
  }
});

test('crawler policy and Auth.md openly describe public agent access', () => {
  const robots = text(source, '/robots.txt');
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Allow: \/$/m);
  assert.match(robots, /^Content-Signal: ai-train=yes, search=yes, ai-input=yes$/m);
  assert.match(robots, /^Sitemap: https:\/\/kannmu\.com\/sitemap\.xml$/m);

  const headers = text(source, '/_headers');
  for (const relation of ['api-catalog', 'service-desc', 'service-doc', 'describedby']) {
    assert.match(headers, new RegExp(`rel="${relation}"`));
  }
  assert.match(headers, /Content-Signal: ai-train=yes, search=yes, ai-input=yes/);
  assert.match(headers, /application\/linkset\+json/);

  const auth = text(source, '/auth-source.txt');
  assert.match(auth, /^# Kannmu auth\.md$/m);
  assert.match(auth, /No separate agent registration endpoint is required\./);
  if (site) {
    const built = text(site, '/auth.md');
    assert.match(built, /^# Kannmu auth\.md$/m);
    assert.match(built, /https:\/\/kannmu\.com\/mcp/);
  }
});

test('built discovery files and data match the source contracts', { skip: !site }, () => {
  for (const url of [apiCatalogURL, skillsIndexURL, openapiURL]) {
    assert.deepEqual(json(site, url), json(source, url), url);
  }
  for (const [url, lang] of guides) {
    const page = text(site, `${url}index.html`);
    assert.ok(page.includes(`<html lang="${lang}"`), url);
    const otherGuide = guides.find(([other]) => other !== url)[0];
    for (const link of [apiCatalogURL, skillsIndexURL, openapiURL, otherGuide, ...Object.keys(publicData)]) {
      assert.ok(page.includes(`href="${link}"`), `${url}: missing built link to ${link}`);
    }
  }
  for (const [url, { get }] of Object.entries(openapi.paths)) {
    checkPayload(json(site, url), get.responses['200'].content['application/json'].schema, url);
  }
  const tools = json(site, '/tools/catalog.json');
  const gguf = tools.tools.find(({ id }) => id === 'gguf-size-planner');
  assert.equal(gguf?.resources?.data, origin + '/tools/gguf-size-planner/data.json');
});


test('Static machine summaries match the actual shipped source files', () => {
  for (const [file, contents] of Object.entries(staticArtifacts())) {
    assert.equal(normalizedText(bytes(source, '/' + file)).toString(), contents,
      file + ': run node scripts/site/discovery/tool-static-overviews.mjs --write after changing the source');
  }
});

const catalogData = json(source, '/_data/tools.json');
const querySpecs = json(source, '/_data/tool_query.json');
const staticOverviews = json(source, '/_data/tool_static_overviews.json');

test('Every data catalog entry has a versioned query contract; private tools have none', () => {
  const ids = catalogData.tools.filter(tool => tool.machine?.data).map(tool => tool.id);
  assert.deepEqual(Object.keys(querySpecs).sort(), ids.sort());
  for (const tool of [...catalogData.tools, ...catalogData.unlisted]) {
    assert.ok(tool.machine?.summary, tool.id);
    assert.ok(bytes(source, '/tools/' + tool.id + '/' + tool.machine.context).length, tool.id);
    if (tool.machine.data) assert.ok(bytes(source, '/tools/' + tool.id + '/' + tool.machine.data).length, tool.id);
    if (tool.machine.overview) assert.equal(tool.machine.overview, 'summary.json');
  }
  for (const id of ['image-studio', 'zenmux-balance']) {
    assert.equal(catalogData.tools.find(tool => tool.id === id).machine.data, undefined);
  }
});

function observedCount(id, data, spec) {
  if (id === 't-sim') return data.symbols.flatMap(s => s.days).length;
  if (id === 'flight-planner') return data.airports.length;
  if (id === 'undercover-pair-lab') return data.pairs.length;
  if (id === 'kannmu-dial') return Object.values(data.locales).flatMap(locale => [
    ...Object.values(locale.meal_buckets).flat(), ...locale.scenes.flatMap(scene => scene.choices ?? []),
  ]).length;
  if (id === 'reading-friction') return data.rules.length;
  if (id === 'text-file-merger') return data.output_formats.length;
  if (spec.computed === 'camera') return Object.values(data.models).flatMap(Object.values).flat().length + Object.values(data.archive.series).flat().length;
  if (spec.computed === 'light') return Object.values(data.days).flatMap(Object.values).length;
  if (spec.computed === 'fx') return data.observations.flatMap(row => Object.keys(row.rates)).length;
  if (spec.computed === 'deepseek') return data.api_offers.length + data.plans.length;
  if (spec.nested) return data[spec.rows].flatMap(parent => parent[spec.nested]).length;
  if (spec.rows === 'journal_year_count') return data.journals.flatMap(journal => journal.counts).length;
  return (data[spec.rows || 'rows'] ?? data.records)?.length ?? spec.count;
}

test('Catalog, root llms.txt and each built dataset agree on resource links and query metadata', { skip: !site }, () => {
  const { tools } = json(site, '/tools/catalog.json');
  const rootLLMS = text(site, '/llms.txt');
  assert.equal(tools.length, catalogData.tools.length);
  for (const entry of tools) {
    const { id, resources, tags, machine_summary } = entry;
    const tool = catalogData.tools.find(tool => tool.id === id);
    assert.equal(machine_summary, tool.machine.summary, id);
    for (const locale of ['en', 'zh-CN']) assert.ok(entry.access[locale]?.trim(), `${id}: missing ${locale} access label`);
    assert.deepEqual(tags, tool.tags, id);
    assert.deepEqual(resources, Object.fromEntries(Object.entries(tool.machine).filter(([key]) => key !== 'summary')
      .map(([key, path]) => [key, new URL(path, entry.url).href])), id);
    for (const href of Object.values(resources)) {
      assert.ok(rootLLMS.includes(href), id + ': root discovery omits ' + href);
      assert.ok(bytes(site, new URL(href).pathname).length, href);
    }
    if (!resources.data) continue;
    const dataBytes = bytes(site, new URL(resources.data).pathname);
    const data = JSON.parse(dataBytes);
    const spec = querySpecs[id];
    const context = text(site, new URL(resources.context).pathname);
    const count = observedCount(id, data, spec);
    const version = data.schema_version ?? data.schemaVersion ?? data.version ?? data.schema ?? data.v;
    assert.ok(version !== undefined, id + ': source must be versioned');
    assert.ok(context.includes('Data schema version: ' + version), id);
    assert.ok(context.includes('Record count: ' + count + ' '), id);
    assert.match(context, /\(UTC\): \d{4}-\d{2}-\d{2}/, id);
    for (const field of ['Upstream license/reuse:', 'Query parameters (in code):', 'Zero vs unknown:']) assert.ok(context.includes(field), id);
    if (count > 200 || dataBytes.length > 100_000 || staticOverviews[id]?.aggregates.evidence) assert.ok(resources.overview, id + ': missing compact overview');
    if (resources.overview) {
      const overview = json(site, new URL(resources.overview).pathname);
      assert.equal(overview.schema_version, 1, id);
      assert.equal(overview.tool_id, id);
      assert.equal(overview.record_count, count, id);
      assert.ok(context.includes(overview.snapshot_utc), id);
      assert.equal(overview.data_url, resources.data, id);
      assert.equal(overview.context_url, resources.context, id);
      assert.equal(overview.query.mode, 'local-filter', id);
      for (const field of ['aggregates', 'enums', 'top_items']) assert.ok(Object.keys(overview[field]).length, id + '.' + field);
    }
  }
});
