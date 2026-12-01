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

export async function onRequest(context) {
  const response = await context.next();
  const contentType = response.headers.get('Content-Type')?.toLowerCase() ?? '';
  if (context.request.method !== 'GET' || !contentType.startsWith('text/html')) return response;

  const headers = withVary(new Headers(response.headers));
  headers.set('Content-Signal', CONTENT_SIGNAL);
  if (!headers.has('Link')) headers.set('Link', DISCOVERY_LINK);
  if (!acceptsMarkdown(context.request.headers.get('Accept'))) {
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }

  const markdown = htmlToMarkdown(await response.text(), new URL(context.request.url).origin);
  headers.set('Content-Type', 'text/markdown; charset=utf-8');
  headers.set('X-Markdown-Tokens', String(Math.ceil(markdown.length / MARKDOWN_TOKEN_DIVISOR)));
  headers.delete('Content-Length');
  headers.delete('Content-Encoding');
  headers.delete('ETag');
  headers.delete('Content-Digest');
  return new Response(markdown, { status: response.status, statusText: response.statusText, headers });
}

export { acceptsMarkdown, htmlToMarkdown };
