const MARKDOWN_MEDIA_TYPE = 'text/markdown';
const MARKDOWN_TOKEN_DIVISOR = 4;
const CONTENT_SIGNAL = 'ai-train=yes, search=yes, ai-input=yes';
const DISCOVERY_LINK = '</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json", </developers/openapi.json>; rel="service-desc"; type="application/json", </developers/>; rel="service-doc", </llms.txt>; rel="describedby"; type="text/plain"';

function acceptsMarkdown(header) {
  if (!header) return false;
  const ranges = header.split(',').map((part) => {
    const [mediaType, ...parameters] = part.trim().toLowerCase().split(';').map((value) => value.trim());
    const quality = parameters.find((parameter) => /^q\s*=/.test(parameter));
    const value = quality === undefined ? 1 : Number(quality.slice(quality.indexOf('=') + 1));
    return { mediaType, value: value >= 0 && value <= 1 ? value : 0 };
  });
  const qualityFor = (mediaType) => ranges.find((range) => range.mediaType === mediaType)?.value ?? 0;
  // Browser navigation includes wildcards. Markdown requires an explicit preference.
  const htmlQuality = Math.max(qualityFor('text/html'), qualityFor('application/xhtml+xml'));
  return qualityFor(MARKDOWN_MEDIA_TYPE) > htmlQuality;
}

function decodeEntities(value) {
  const named = {
    amp: '&', apos: "'", gt: '>', nbsp: ' ', lt: '<', quot: '"',
  };
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z][a-z\d]+);/gi, (match, entity) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith('#x')) return String.fromCodePoint(Number.parseInt(lower.slice(2), 16));
    if (lower.startsWith('#')) return String.fromCodePoint(Number.parseInt(lower.slice(1), 10));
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

function htmlToMarkdown(html, base) {
  let source = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|noscript|template|svg|head|nav|footer|aside)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]+(?:hidden|aria-hidden\s*=\s*["']true["'])[^>]*>[\s\S]*?<\/[^>]+>/gi, '');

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

  source = source.replace(/\u0000PROTECTED(\d+)\u0000/g, (_match, index) => `\n\n\`\`\`\n${protectedCode[Number(index)]}\n\`\`\`\n\n`);
  source = source.replace(/^[ \t]+$/gm, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return `${source}\n`;
}

function withVary(headers) {
  const current = headers.get('Vary');
  headers.set('Vary', current ? `${current}, Accept` : 'Accept');
  return headers;
}

const LOCALIZED_APPS = new Set(['calcflow', 'genplant', 'image-studio', 'pholo', 't-sim', 'umh-display']);

async function legacyDestination({ request, env }) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/index\.html$/, '/').replace(/\/?$/, '/');

  if (path === '/Portfolio/' || path === '/zh/Portfolio/') {
    url.pathname = path.toLowerCase();
    return url;
  }
  const app = /^\/tools\/([a-z0-9-]+)\/$/.exec(path)?.[1];
  if (LOCALIZED_APPS.has(app) && /^(?:zh|zh-cn)$/i.test(url.searchParams.get('lang') ?? '')) {
    url.pathname = `${path}zh/`;
    url.searchParams.delete('lang');
    return url;
  }

  if (!env?.ASSETS || !/^\/\d{4}\/\d{2}\/\d{2}\/[a-z\d-]+\/$/i.test(path)) return null;
  // Jekyll's redirect plugin also publishes static redirects for hosts without Pages Functions.
  try {
    const response = await env.ASSETS.fetch(new URL('/redirects.json', url));
    if (!response.ok) return null;
    const routes = await response.json();
    const target = new URL(routes[path], url);
    if (target.host === new URL('https://kannmu.top').host && target.pathname === `/zh${path}`) {
      url.pathname = target.pathname;
      return url;
    }
  } catch { /* Leave the static redirect in place if its metadata is unavailable. */ }
  return null;
}

export async function onRequest(context) {
  // Pages can still return deleted files from its internal asset cache.
  if (/^\/games\/foldlight(?:\/|$)/i.test(new URL(context.request.url).pathname)) {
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
  if (!acceptsMarkdown(context.request.headers.get('Accept'))) {
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }

  const markdown = htmlToMarkdown(await response.text(), context.request.url);
  headers.set('Content-Type', 'text/markdown; charset=utf-8');
  headers.set('X-Markdown-Tokens', String(Math.ceil(markdown.length / MARKDOWN_TOKEN_DIVISOR)));
  headers.delete('Content-Length');
  headers.delete('Content-Encoding');
  headers.delete('ETag');
  headers.delete('Content-Digest');
  return new Response(markdown, { status: response.status, statusText: response.statusText, headers });
}

export { acceptsMarkdown, htmlToMarkdown };
