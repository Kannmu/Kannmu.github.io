const urlParts = /^(https?:\/\/)([^/?#]+)([^?#]*)(\?[^#]*)?(#[\s\S]*)?$/i;

export function parseHttpUrl(value) {
  const text = String(value ?? '').trim();
  // URL itself repairs missing slashes, literal backslashes, and embedded controls.
  if (/[\u0000-\u001f\u007f\\]/.test(text) || !urlParts.test(text)) return null;
  try {
    const parsed = new URL(text);
    return parsed.hostname ? parsed : null;
  } catch { return null; }
}

// Only map valid absolute links, leaving whitespace and line endings untouched.
export function mapUrlLines(text, fn) {
  return String(text ?? '').split(/(\r\n|\r|\n)/).map((line, i) => {
    if (i % 2) return line;
    const value = line.trim();
    const parsed = parseHttpUrl(value);
    if (!parsed) return line;
    const start = line.indexOf(value);
    return line.slice(0, start) + (fn(value, parsed) ?? value) + line.slice(start + value.length);
  }).join('');
}

// Decode complete UTF-8 characters independently, preserving malformed escapes.
const encodedCharacter = /%(?:[cd][\da-f]%[89ab][\da-f]|e[\da-f](?:%[89ab][\da-f]){2}|f[0-4](?:%[89ab][\da-f]){3}|[\da-f]{2})/gi;
function decodeEscapes(value, allow = () => true) {
  return value.replace(encodedCharacter, (encoded, index) => {
    try {
      const char = decodeURIComponent(encoded);
      return allow(char, index + encoded.length) ? char : encoded;
    } catch { return encoded; }
  });
}

const unreserved = /^[\w.~\-]$/;
const pathChar = /^[\w.~!$&'()*+,;=:@/\-]$/;
const queryChar = /^[\w.~!$&'()*+,;=:@/?\-]$/;
const fragmentChar = /^[\w.~!$&'()*+,;=:@/?#\-]$/;
const userInfoChar = /^[\w.~!$&'()*+,;=:\-]$/;
const validEscape = /^%[\da-f]{2}$/i;
const quoteComponent = text => encodeURIComponent(text.toWellFormed()).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
const encodePart = (text, allow) => text.replace(/%[\da-f]{2}|[^]/giu, char => validEscape.test(char) || allow.test(char) ? char : quoteComponent(char));

export function decodeUrl(value) {
  const text = String(value ?? '');
  const trimmed = text.trim();
  if (!parseHttpUrl(trimmed)) return decodeEscapes(text);
  const [, scheme, authority, path, query = '', fragment = ''] = urlParts.exec(trimmed);
  const decodePart = (part, followed) => decodeEscapes(part, (char, end) =>
    unreserved.test(char) || (char === ' ' && (followed || end < part.length)) ||
    (char.charCodeAt(0) > 127 && !/[\p{C}\p{Z}]/u.test(char)));
  // Keep escaped separators, %, backslashes and controls from becoming URL syntax.
  const result = scheme + authority + decodePart(path, query || fragment) + decodePart(query, fragment) + decodePart(fragment);
  const start = text.indexOf(trimmed);
  return text.slice(0, start) + result + text.slice(start + trimmed.length);
}

export function encodeUrl(value) {
  const text = String(value ?? '');
  const trimmed = text.trim();
  const parsed = parseHttpUrl(trimmed);
  if (!parsed) return encodePart(text, unreserved);
  const [, scheme, authority, path, query, fragment] = urlParts.exec(trimmed);
  const at = authority.lastIndexOf('@');
  let host = authority.slice(at + 1);
  if (/[^\x00-\x7f]/.test(host)) {
    const port = host.indexOf(':'); // Only reg-name hosts can contain non-ASCII characters.
    host = parsed.hostname + (port === -1 ? '' : host.slice(port));
  }
  const info = at === -1 ? '' : encodePart(authority.slice(0, at), userInfoChar) + '@';
  return scheme + info + host + encodePart(path, pathChar) +
    (query === undefined ? '' : '?' + encodePart(query.slice(1), queryChar)) +
    (fragment === undefined ? '' : '#' + encodePart(fragment.slice(1), fragmentChar));
}

const formValue = value => decodeEscapes(value.replaceAll('+', ' '));
function rawParts(raw) {
  const equals = raw.indexOf('=');
  return equals === -1 ? [raw, '', false] : [raw.slice(0, equals), raw.slice(equals + 1), true];
}

// Delimiters and untouched field spelling are kept separately from decoded values.
// `fragment` includes its leading '#'; `emptyQuery` records a standalone '?'.
export function readUrlQuery(urlText) {
  const text = String(urlText ?? '').trim();
  if (!parseHttpUrl(text)) return null;
  const [, scheme, authority, path, query, fragment = ''] = urlParts.exec(text);
  const params = query?.length > 1 ? query.slice(1).split('&').map(raw => {
    const [key, value, hasEquals] = rawParts(raw);
    return { key: formValue(key), value: formValue(value), enabled: true, raw, hasEquals };
  }) : [];
  return { base: scheme + authority + path, fragment, params, ...(query === '?' ? { emptyQuery: true } : {}) };
}

export function composeUrlQuery({ base, fragment = '', params = [], emptyQuery = false }) {
  const fields = [];
  for (const param of params) {
    if (param.enabled === false) continue;
    const key = String(param.key ?? ''), value = String(param.value ?? '');
    const [rawKey, rawValue, hadEquals] = rawParts(param.raw ?? '');
    const keepKey = typeof param.raw === 'string' && key === formValue(rawKey);
    const keepValue = typeof param.raw === 'string' && value === formValue(rawValue);
    const hasEquals = value !== '' || (param.hasEquals ?? (typeof param.raw === 'string' ? hadEquals : true));
    fields.push((keepKey ? rawKey : quoteComponent(key)) +
      (hasEquals ? '=' + (keepValue ? rawValue : quoteComponent(value)) : ''));
  }
  return base + (fields.length || emptyQuery ? '?' + fields.join('&') : '') + fragment;
}

const trackers = new Set([
  'spm', 'fbclid', 'gclid', 'dclid', 'msclkid', 'igshid', 'vd_source', 'share_token',
  'gbraid', 'wbraid', 'yclid', 'ttclid', 'srsltid', 'mc_cid', 'mc_eid', 'mkt_tok', '_ga', '_gl', '_hsenc', '_hsmi',
]);

export function cleanTrackingUrl(text) {
  return mapUrlLines(text, value => {
    const query = readUrlQuery(value);
    for (const param of query.params) {
      const key = param.key.toLowerCase();
      if (key.startsWith('utm_') || trackers.has(key)) param.enabled = false;
    }
    return composeUrlQuery(query);
  });
}

export function markdownLinks(text) {
  return mapUrlLines(text, (value, url) => {
    const label = url.hostname.replace(/[\\[\]]/g, '\\$&');
    const destination = encodeUrl(value).replace(/[()]/g, '\\$&');
    return `[${label}](${destination})`;
  });
}
