import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { load } from 'cheerio';
import { structuredPatch } from 'diff';
import { marked } from 'marked';

const OMIT = 'script, style, noscript, template, svg, iframe, nav, footer, form, button, [hidden], [aria-hidden="true"], [role="navigation"], [role="complementary"], .sr-only, .visually-hidden';
const BLOCK = new Set('address article aside blockquote dd details div dl dt figcaption figure h1 h2 h3 h4 h5 h6 header li main ol p section summary table tbody tfoot thead tr ul'.split(' '));
const run = promisify(execFile);
const MAX_BYTES = 8_000_000;
const CHALLENGE = /^(?:just a moment|access denied|verify (?:that )?you are human|attention required|page not found|request blocked|sign in\b)/i;
const cleanText = (value) => value.normalize('NFC').replace(/[\u00ad\u200b\u2060\ufeff]/g, '').replace(/\s+/g, ' ').trim();
export const sha256 = (value) => createHash('sha256').update(value).digest('hex');

function linesFrom($, root) {
  const lines = [];
  let line = '';
  const flush = () => {
    const text = cleanText(line);
    if (text) lines.push(text);
    line = '';
  };
  const walk = (node) => {
    if (node.type === 'text') {
      line += node.data;
      return;
    }
    if (node.type !== 'tag') return;
    const tag = node.name;
    if (tag === 'pre') {
      flush();
      const code = $(node).text().normalize('NFC').replace(/\r\n?/g, '\n');
      lines.push(...code.split('\n').map((value) => value.trimEnd()).filter((value) => value.trim()));
      return;
    }
    if (tag === 'br' || tag === 'hr') {
      flush();
      return;
    }
    const isBlock = BLOCK.has(tag);
    if (isBlock) flush();
    if ((tag === 'th' || tag === 'td') && line.trim()) line += ' | ';
    for (const child of node.children ?? []) walk(child);
    if (isBlock) flush();
  };
  walk(root);
  flush();
  return lines;
}

export function extractDocument(body, source) {
  if (source.format === 'zendesk') {
    const { article } = JSON.parse(body);
    if (article?.title !== source.articleTitle || article.locale !== 'en-us' || typeof article.body !== 'string') {
      throw new Error('expected English policy article was not returned');
    }
    body = article.body;
  } else if (source.format === 'markdown') {
    const markdown = body.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
    body = marked.parse(markdown, { gfm: true });
  }
  const $ = load(body);
  if (CHALLENGE.test(cleanText($('title').first().text()))) throw new Error('received a challenge or error page');
  $(OMIT).remove();
  if (source.omit?.length) $(source.omit.join(', ')).remove();
  for (const selector of source.root ?? ['main', 'article']) {
    for (const element of $(selector).toArray()) {
      let lines = linesFrom($, element);
      if (source.window) {
        const { from, until } = source.window;
        const start = lines.indexOf(from);
        const end = until ? lines.indexOf(until, start + 1) : lines.length;
        if (start < 0 || end <= start) continue;
        lines = lines.slice(start + 1, end);
      }
      const text = lines.join('\n');
      const folded = text.toLowerCase();
      if (text.length < (source.minChars ?? 400)) continue;
      if ((source.match ?? []).every((marker) => folded.includes(marker.toLowerCase()))) return `${text}\n`;
    }
  }
  throw new Error(`document body did not match ${source.root?.join(' or ') ?? 'main or article'}`);
}

export function extractFeedDocument(feed, url) {
  const escaped = url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`^url: ${escaped}\\r?$`, 'm').exec(feed);
  const endOfHeader = /\r?\n---\r?\n/.exec(match ? feed.slice(match.index + match[0].length) : '');
  if (!match || !endOfHeader) throw new Error(`official feed entry not found: ${url}`);
  const start = match.index + match[0].length + endOfHeader.index + endOfHeader[0].length;
  const rest = feed.slice(start);
  const end = rest.search(/\r?\n---\r?\ntitle: /);
  return end === -1 ? rest : rest.slice(0, end);
}

export function extractPrompt(markdown, { heading, escapedNewlines, editorialBold }) {
  const tokens = marked.lexer(markdown);
  const start = tokens.findIndex((token) => token.type === 'heading' && token.depth === 2 && token.text === heading);
  if (start < 0) throw new Error(`prompt date not found: ${heading}`);
  const end = tokens.findIndex((token, index) => index > start && token.type === 'heading' && token.depth <= 2);
  const code = tokens.slice(start + 1, end < 0 ? tokens.length : end).find(({ type }) => type === 'code');
  if (!code || code.text.length < 200) throw new Error(`prompt text not found: ${heading}`);
  let text = code.text;
  if (escapedNewlines) text = text.replace(/\\n/g, '\n');
  if (editorialBold) text = text.replace(/\*\*/g, '');
  return `${text.normalize('NFC').trimEnd().split(/\r?\n/).map((line) => line.trimEnd()).filter((line) => line.trim()).join('\n')}\n`;
}

export function isHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.port && !url.username && !url.password;
  } catch {
    return false;
  }
}

async function requestPublic(url, { signal, headers }, maxBytes) {
  const { stdout } = await run(process.platform === 'win32' ? 'curl.exe' : 'curl', [
    '--disable', '--silent', '--show-error', '--globoff', '--compressed', '--connect-timeout', '8', '--max-time', '24',
    '--max-filesize', String(maxBytes), ...Object.entries(headers).flatMap(([key, value]) => ['--header', `${key}: ${value}`]),
    '--write-out', '\n%{http_code}\n%{content_type}\n%{redirect_url}', '--url', url.href,
  ], { signal, maxBuffer: maxBytes + 8192, windowsHide: true }).catch((error) => {
    throw new Error(error.killed ? 'request exceeded its limits' : error.stderr?.trim() || error.message);
  });
  const status = /\n(\d{3})\n([^\r\n]*)\n([^\r\n]*)$/.exec(stdout);
  if (!status) throw new Error('missing HTTP status');
  return new Response(stdout.slice(0, status.index) || null, {
    status: Number(status[1]), headers: { 'content-type': status[2].trim(), location: status[3].trim() },
  });
}

export async function downloadPublic(source, request = requestPublic) {
  let url = new URL(source.url);
  const maxBytes = source.format === 'docs-feed' ? 80_000_000 : MAX_BYTES;
  const hosts = new Set([url.hostname, ...(source.redirectHosts ?? [])]);
  const signal = AbortSignal.timeout(25_000);
  for (let redirects = 0; redirects <= 4; redirects++) {
    if (!isHttpsUrl(url) || !hosts.has(url.hostname)) throw new Error('redirect outside the approved official hosts');
    const response = await request(url, {
      redirect: 'manual', signal,
      headers: {
        Accept: { markdown: 'text/markdown,text/plain;q=0.9,*/*;q=0.5', zendesk: 'application/json', 'docs-feed': '*/*' }[source.format] ?? 'text/html,application/xhtml+xml;q=0.9',
        'Accept-Language': 'en-US,en;q=0.8',
        'User-Agent': 'KannmuPolicyDiff/1.0 (+https://kannmu.top/tools/ai-policy-diff/)',
      },
    }, maxBytes);
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      await response.body?.cancel();
      if (!location) throw new Error('redirect without a destination');
      url = new URL(location, url);
      continue;
    }
    const mime = response.headers.get('content-type') ?? '';
    const expected = {
      markdown: /^(text\/(?:markdown|plain)|application\/octet-stream)\b/i,
      zendesk: /^application\/json\b/i,
      'docs-feed': /^text\/(?:plain|markdown|html)\b/i,
    }[source.format] ?? /^(text\/html|application\/xhtml\+xml)\b/i;
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw new Error(`HTTP ${response.status}`);
    }
    if (!expected.test(mime)) {
      await response.body.cancel();
      throw new Error(`unexpected content type: ${mime || '(missing)'}`);
    }
    const parts = [];
    let size = 0;
    for await (const part of response.body) {
      size += part.byteLength;
      if (size > maxBytes) throw new Error('response exceeded byte limit');
      parts.push(part);
    }
    return Buffer.concat(parts, size).toString('utf8');
  }
  throw new Error('too many redirects');
}

export function buildDiff(before, after) {
  const patch = structuredPatch('before', 'after', before, after, undefined, undefined, { context: 2, timeout: 5000 });
  if (!patch) throw new Error('diff exceeded time limit');
  const counts = { added: 0, removed: 0 };
  const hunks = patch.hunks.map(({ oldStart, newStart, lines }) => {
    let oldNumber = oldStart;
    let newNumber = newStart;
    return { oldStart, newStart, lines: lines.map((line) => {
      const text = line.slice(1);
      if (line[0] === '+') {
        counts.added++;
        return { type: 'add', text, oldNumber: null, newNumber: newNumber++ };
      }
      if (line[0] === '-') {
        counts.removed++;
        return { type: 'remove', text, oldNumber: oldNumber++, newNumber: null };
      }
      if (line[0] !== ' ') throw new Error('non-canonical snapshot line');
      return { type: 'context', text, oldNumber: oldNumber++, newNumber: newNumber++ };
    }) };
  });
  return { counts, hunks };
}

const TOPICS = [
  [/\btrain(?:ing|ed)?\b|improv(?:e|ing) (?:our |the )?(?:models?|services?)/i, 'model training or service improvement', '模型训练或服务改进'],
  [/\bretention\b|\bdelet(?:e|ion)\b|\bretai(?:n|ned|ns)\b/i, 'data retention or deletion', '数据保留或删除'],
  [/\bopt[ -]out\b|\bconsent\b/i, 'consent or opt-outs', '授权或退出选项'],
  [/\bdeprecat(?:e|ed|ion)\b|\bshutdown\b|\bretirement\b/i, 'deprecation or shutdown', '弃用或下线'],
  [/\b(?:charge|fees|payments|pricing)\b/i, 'fees or billing', '费用或计费'],
  [/\blicen[cs]e\b|\bownership\b/i, 'licensing or ownership', '许可或所有权'],
  [/\btool(?:s| use)?\b|\bbrows(?:ing|e)\b/i, 'tool use', '工具使用'],
];

export function summarizeDiff({ hunks }) {
  const changes = hunks.flatMap((hunk) => hunk.lines).filter(({ type }) => type !== 'context');
  const topics = TOPICS.filter(([pattern]) => changes.some(({ text }) => pattern.test(text))).slice(0, 2);
  if (topics.length) return {
    en: `Text about ${topics.map(([, english]) => english).join(' and ')} changed.`,
    zh: `更新了涉及${topics.map(([, , chinese]) => chinese).join('、')}的文字。`,
  };
  const line = changes.find(({ type, text }) => type === 'add' && text.length >= 24) ?? changes.find(({ type }) => type === 'add') ?? changes[0];
  const letters = Array.from(line.text);
  const excerpt = letters.length > 115 ? `${letters.slice(0, 114).join('').trimEnd()}…` : line.text;
  return line.type === 'add'
    ? { en: `New text: “${excerpt}”`, zh: `新增文字：“${excerpt}”` }
    : { en: `Removed text: “${excerpt}”`, zh: `删除文字：“${excerpt}”` };
}
