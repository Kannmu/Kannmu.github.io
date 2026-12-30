const MARKDOWN_MEDIA_TYPE = 'text/markdown';
const JSON_MEDIA_TYPE = 'application/json';
const OFFLINE_MEDIA_TYPE = 'application/vnd.kannmu.offline-html';
const MARKDOWN_TOKEN_DIVISOR = 4;
// CDN only: the browser must still revalidate HTML. The zone rule admits only
// ordinary public requests; it must not override origin caching directives.
const EDGE_HTML_CACHE = 'public, max-age=300, stale-while-revalidate=600, stale-if-error=3600';
const CONTENT_SIGNAL = 'ai-train=yes, search=yes, ai-input=yes';
const DISCOVERY_LINK = '</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json", </developers/openapi.json>; rel="service-desc"; type="application/json", </developers/>; rel="service-doc", </llms.txt>; rel="describedby"; type="text/plain"';

function canCacheHtml(request, response, accept) {
  if (response.status !== 200 || new URL(request.url).search) return false;
  // Match the zone rule conservatively, even if a machine format has q=0 or
  // the browser is navigating. Cloudflare's default key does not vary on Accept.
  if ([MARKDOWN_MEDIA_TYPE, JSON_MEDIA_TYPE, OFFLINE_MEDIA_TYPE].some(type => accept?.toLowerCase().includes(type))) return false;
  if (['Authorization', 'Cookie', 'Range'].some(name => request.headers.has(name))) return false;
  const { headers } = response;
  if (['Set-Cookie', 'CF-Mitigated', 'CDN-Cache-Control', 'Cloudflare-CDN-Cache-Control'].some(name => headers.has(name))) return false;
  if (/\b(?:private|no-store|no-cache|s-maxage)\b/i.test(headers.get('Cache-Control') ?? '')) return false;
  return (headers.get('Vary') ?? '').toLowerCase().split(',').map(name => name.trim())
    .every(name => ['', 'accept', 'accept-encoding', 'sec-fetch-mode'].includes(name));
}

function preferredType(header) {
  if (!header) return false;
  const ranges = header.split(',').map((part) => {
    const [mediaType, ...parameters] = part.trim().toLowerCase().split(';').map((value) => value.trim());
    const quality = parameters.find((parameter) => /^q\s*=/.test(parameter));
    const q = quality?.slice(quality.indexOf('=') + 1).trim();
    const value = quality === undefined ? 1 : /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(q) ? Number(q) : 0;
    return { mediaType, value };
  });
  const quality = type => Math.max(0, ...ranges.filter(r => r.mediaType === type).map(r => r.value));
  const html = Math.max(quality('text/html'), quality('application/xhtml+xml'));
  const markdown = quality(MARKDOWN_MEDIA_TYPE), json = quality(JSON_MEDIA_TYPE);
  if (Math.max(markdown, json) <= html) return null;
  return json > markdown ? JSON_MEDIA_TYPE : MARKDOWN_MEDIA_TYPE;
}

function htmlToJson(html, base) {
  const plain = body => decodeEntities(body.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  const title = plain(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
  const meta = html.match(/<meta\b[^>]*name=["']description["'][^>]*>/i)?.[0] ?? '';
  const description = decodeEntities(meta.match(/\scontent=(["'])(.*?)\1/i)?.[2] ?? '');
  const main = visibleContent(html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? html);
  const headings = [...main.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map(([, level, value]) => ({
    level: Number(level), text: plain(value),
  }));
  const links = [];
  for (const [, attrs, body] of main.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const raw = attrs.match(/\shref\s*=\s*(["'])(.*?)\1/i)?.[2];
    const href = raw && safeUrl(decodeEntities(raw), base);
    if (href) links.push({ href, label: plain(body), download: /\sdownload(?:\s|=|$)/i.test(attrs) });
  }
  return { url: base, title, description, headings, text: plain(main), links, machine_links: machineLinks(html, base) };
}

function decodeEntities(value) {
  const named = {
    amp: '&', apos: "'", gt: '>', nbsp: ' ', lt: '<', quot: '"',
  };
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z][a-z\d]+);/gi, (match, entity) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith('#')) {
      const point = lower.startsWith('#x') ? Number.parseInt(lower.slice(2), 16) : Number.parseInt(lower.slice(1), 10);
      return point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff) ? String.fromCodePoint(point) : '\ufffd';
    }
    return named[lower] ?? match;
  });
}

function safeUrl(value, base) {
  try {
    const url = new URL(value, base);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url.href;
  } catch {
    return null;
  }
}

function inlineMarkdown(value, base) {
  let text = value;
  text = text.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_match, attributes, body) => {
    const href = /\bhref\s*=\s*["']([^"']*)["']/i.exec(attributes)?.[1];
    const url = href && safeUrl(decodeEntities(href), base);
    const label = inlineMarkdown(body, base).trim();
    return url && label ? `[${label}](${url})` : label;
  });
  text = text.replace(/<img\b([^>]*)>/gi, (_match, attributes) => {
    const src = /\bsrc\s*=\s*["']([^"']*)["']/i.exec(attributes)?.[1];
    const alt = /\balt\s*=\s*["']([^"']*)["']/i.exec(attributes)?.[1];
    const url = src && safeUrl(decodeEntities(src), base);
    return url && alt ? `![${decodeEntities(alt)}](${url})` : '';
  });
  text = text.replace(/<\/?(?:strong|b)\b[^>]*>/gi, '**');
  text = text.replace(/<\/?(?:em|i)\b[^>]*>/gi, '*');
  text = text.replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_match, body) => `\`${body.replace(/`/g, '\\`')}\``);
  text = text.replace(/<[^>]+>/g, '');
  return decodeEntities(text).replace(/[ \t\u00a0]+/g, ' ').trim();
}

const MAX_MARKDOWN_ROWS = 25;

function machineLinks(html, base) {
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? '';
  const links = [];
  for (const [tag] of head.matchAll(/<link\b[^>]*>/gi)) {
    const attribute = (name) => new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(tag)?.[1];
    const raw = attribute('href'), title = attribute('title');
    if (!raw || !title || attribute('rel') !== 'alternate' || attribute('hreflang')) continue;
    if (!['text/plain', 'text/csv', 'application/json'].includes(attribute('type'))) continue;
    const url = safeUrl(decodeEntities(raw), base);
    if (url) links.push({ title: decodeEntities(title), url, type: attribute('type') });
  }
  return [...new Map(links.map(link => [link.url, link])).values()];
}

function markdownTable(table, base) {
  const thead = table.match(/<thead\b[^>]*>([\s\S]*?)<\/thead>/i)?.[1];
  if (!thead || (thead.match(/<tr\b/gi)?.length ?? 0) !== 1 || /\s(?:colspan|rowspan)\s*=/i.test(table)) return null;
  const cells = (row) => [...row.matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map(([, value]) => inlineMarkdown(value, base)
    .replace(/\s+/g, ' ').replace(/\|/g, '\\|'));
  const header = cells(thead);
  if (!header.length) return null;
  const rows = [];
  let count = 0;
  for (const [, body] of table.matchAll(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/gi)) {
    for (const [, row] of body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      if (++count > MAX_MARKDOWN_ROWS) continue;
      const values = cells(row);
      if (values.length !== header.length) return null;
      rows.push(values);
    }
  }
  const line = (values) => `| ${values.join(' | ')} |`;
  const caption = table.match(/<caption\b[^>]*>([\s\S]*?)<\/caption>/i)?.[1];
  return `${caption ? inlineMarkdown(caption, base) + '\n\n' : ''}${[header, header.map(() => '---'), ...rows].map(line).join('\n')}${
    count > MAX_MARKDOWN_ROWS ? `\n\n${/\/zh(?:\/|$)/.test(new URL(base).pathname)
      ? `这里显示 ${count} 行中的前 ${MAX_MARKDOWN_ROWS} 行。其余记录见完整数据。`
      : `Showing the first ${MAX_MARKDOWN_ROWS} of ${count} rows here. See the full data for the remaining rows.`}` : ''}`;
}

function visibleContent(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<noscript\b[^>]*>([\s\S]*?)<\/noscript>/gi, (_all, body) => /\bdata-tool-fallback\b/.test(body) ? body : '')
    .replace(/<(script|style|template|svg|head|nav|footer|aside)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<([a-z][\w-]*)\b[^>]*(?:\shidden(?=[\s=>])|\saria-hidden\s*=\s*["']true["'])[^>]*>[\s\S]*?<\/\1\s*>/gi, '');

}

function htmlToMarkdown(html, base) {
  const links = machineLinks(html, base).map(({ title, url }) => `- [${title}](${url})`);
  let source = visibleContent(html);
  // Keep one copy of each equation in Markdown, using the original TeX annotation.
  const equations = [];
  source = source.replace(/<math\b([^>]*)>([\s\S]*?)<\/math>/gi, (math, attributes, body) => {
    const tex = /<annotation\b[^>]*\sencoding\s*=\s*["']application\/x-tex["'][^>]*>([\s\S]*?)<\/annotation>/i.exec(body)?.[1];
    if (tex === undefined) return math;
    const block = /\sdisplay\s*=\s*["']block["']/i.test(attributes);
    const value = decodeEntities(tex).trim();
    const index = equations.push(block ? `\n\n$$\n${value}\n$$\n\n` : `$$${value}$$`) - 1;
    return `\u0000EQUATION${index}\u0000`;
  });

  const tables = [];
  source = source.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (table) => {
    const markdown = markdownTable(table, base);
    return markdown === null ? table : `\n\n\u0000TABLE${tables.push(markdown) - 1}\u0000\n\n`;
  });

  const protectedCode = [];
  source = source.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_match, body) => {
    const code = decodeEntities(body.replace(/<code\b[^>]*>|<\/code>/gi, '')).trim();
    const index = protectedCode.push(code) - 1;
    return `\n\n\u0000PROTECTED${index}\u0000\n\n`;
  });
  source = source.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_match, level, body) => `\n\n${'#'.repeat(Number(level))} ${inlineMarkdown(body, base)}\n\n`);
  source = source.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_match, body) => `\n- ${inlineMarkdown(body, base)}\n`);
  source = source.replace(/<(?:br|hr)\b[^>]*\/?\s*>/gi, '\n');
  source = source.replace(/<(?:p|div|section|article|header|main|blockquote|dl|dt|dd|table|thead|tbody|tr|th|td)\b[^>]*>/gi, '\n\n');
  source = source.replace(/<\/(?:p|div|section|article|header|main|blockquote|dl|dt|dd|table|thead|tbody|tr|th|td)>/gi, '\n\n');
  source = inlineMarkdown(source, base);
  source = source.replace(/<[^>]+>/g, '');

  source = source.replace(/\u0000TABLE(\d+)\u0000/g, (_match, index) => `\n\n${tables[Number(index)]}\n\n`);
  source = source.replace(/\u0000PROTECTED(\d+)\u0000/g, (_match, index) => `\n\n\`\`\`\n${protectedCode[Number(index)]}\n\`\`\`\n\n`);
  source = source.replace(/\u0000EQUATION(\d+)\u0000/g, (_match, index) => equations[Number(index)]);
  source = source.replace(/^[ \t]+$/gm, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const heading = /\/zh(?:\/|$)/.test(new URL(base).pathname) ? '数据与字段说明' : 'Data and field reference';
  return `${source}${links.length ? `\n\n## ${heading}\n\n${links.join('\n')}` : ''}\n`;
}

function withVary(headers) {
  const values = new Set((headers.get('Vary') ?? '').split(',').map(value => value.trim().toLowerCase()).filter(Boolean));
  if (!values.has('*')) {
    values.add('accept');
    values.add('sec-fetch-mode');
    headers.set('Vary', [...values].join(', '));
  }
  return headers;
}

const LOCALIZED_APPS = new Set(['calcflow', 'genplant', 'image-studio', 'pholo', 't-sim', 'umh-display']);

async function legacyDestination({ request, env }) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/index\.html$/, '/').replace(/\/?$/, '/');

  const portfolioPath = path.toLowerCase().replace(/\.html\/$/, '/');
  if (path !== portfolioPath && (portfolioPath === '/portfolio/' || portfolioPath === '/zh/portfolio/')) {
    url.pathname = portfolioPath;
    return url;
  }
  const app = /^\/tools\/([a-z0-9-]+)\/$/.exec(path)?.[1];
  if (LOCALIZED_APPS.has(app) && /^(?:zh|zh-cn)$/i.test(url.searchParams.get('lang') ?? '')) {
    url.pathname = `${path}zh/`;
    url.searchParams.delete('lang');
    return url;
  }

  if (!env?.ASSETS || !/^\/\d{4}\/\d{2}\/\d{2}\/[a-z\d-]+\/$/i.test(path)) return null;
  // Astro also publishes static redirects for hosts without Pages Functions.
  try {
    const response = await env.ASSETS.fetch(new URL('/redirects.json', url));
    if (!response.ok) return null;
    const routes = await response.json();
    const target = new URL(routes[path], url);
    if (target.host === new URL('https://kannmu.com').host && target.pathname === `/zh${path}`) {
      url.pathname = target.pathname;
      return url;
    }
  } catch { /* Leave the static redirect in place if its metadata is unavailable. */ }
  return null;
}

export async function onRequest(context) {
  // Pages can still return deleted files from its internal asset cache.
  const path = new URL(context.request.url).pathname;
  if (/^\/games\/foldlight(?:\/|$)/i.test(path) ||
      /^\/tools\/kannmu-remote(?:\/|$)/i.test(path) ||
      /^\/tools\/infinite-radio\/(?:assets\/(?!continuo-)|studio\.(?:mp3|bin)$|score\.mjs$)/i.test(path)) {
    return new Response(context.request.method === 'HEAD' ? null : 'Gone', {
      status: 410,
      headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  const destination = await legacyDestination(context);
  if (destination) return Response.redirect(destination, 301);
  const response = await context.next();
  const contentType = response.headers.get('Content-Type')?.toLowerCase() ?? '';
  if (context.request.method !== 'GET' || !contentType.startsWith('text/html')) return response;

  const headers = withVary(new Headers(response.headers));
  headers.set('Content-Signal', CONTENT_SIGNAL);
  if (!headers.has('Link')) headers.set('Link', DISCOVERY_LINK);
  // Never negotiate a Markdown document for browser navigation, even if an
  // extension added Markdown to Accept. Other response types pass through.
  const navigation = context.request.headers.get('Sec-Fetch-Mode') === 'navigate';
  const accept = context.request.headers.get('Accept');
  const offline = accept === OFFLINE_MEDIA_TYPE;
  const format = preferredType(accept);
  const json = format === JSON_MEDIA_TYPE;
  if (navigation || response.status !== 200 || (!offline && !format)) {
    if (canCacheHtml(context.request, response, accept)) {
      headers.set('CDN-Cache-Control', EDGE_HTML_CACHE);
    }
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }

  // The worker caches the unmodified document, then restores its HTML type on replay.
  const source = await response.text();
  const body = offline ? source : json ? JSON.stringify(htmlToJson(source, context.request.url)) + '\n' : htmlToMarkdown(source, context.request.url);
  headers.set('Content-Type', offline ? OFFLINE_MEDIA_TYPE : json ? 'application/json; charset=utf-8' : 'text/markdown; charset=utf-8');
  // Keep alternate representations out of the shared and browser HTTP caches.
  headers.set('Cache-Control', 'private, no-store');
  headers.set('CDN-Cache-Control', 'no-store');
  headers.set('Cloudflare-CDN-Cache-Control', 'no-store');
  if (offline) headers.set('X-Content-Type-Options', 'nosniff');
  else if (!json) headers.set('X-Markdown-Tokens', String(Math.ceil(new TextEncoder().encode(body).byteLength / MARKDOWN_TOKEN_DIVISOR)));
  headers.delete('Content-Length');
  headers.delete('Content-Encoding');
  headers.delete('ETag');
  headers.delete('Last-Modified');
  headers.delete('Content-Digest');
  return new Response(body, { status: response.status, statusText: response.statusText, headers });
}

export { htmlToMarkdown, htmlToJson };
