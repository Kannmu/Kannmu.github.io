import { markdownLines } from './document-text.mjs';

const linesOf = text => String(text ?? '').split(/\r\n|\r|\n/);
const invisibleSpace = /[\s\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f]/u;
const blank = new RegExp(`^${invisibleSpace.source}*$`, 'u');
const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}\u3000-\u303f\uff01-\uff65]/u;
const cjkEnd = new RegExp(`${cjk.source}$`, 'u');
const cjkStart = new RegExp(`^${cjk.source}`, 'u');
const latinBreak = /\p{Script=Latin}\p{Mark}*[-\u2010]$/u;
const latinStart = /^\p{Script=Latin}/u;
function trimLine(line) {
  let start = 0, end = line.length;
  while (start < end && invisibleSpace.test(line[start])) start++;
  while (end > start && invisibleSpace.test(line[end - 1])) end--;
  return line.slice(start, end);
}

// Hard wraps within a paragraph are removed; an empty line is the paragraph delimiter.
export function restorePdfLineBreaks(text, mode = 'paragraphs') {
  const parts = [];
  let previous = '';
  let paragraphBreak = false;
  for (const raw of linesOf(text)) {
    const line = trimLine(raw);
    if (!line) {
      if (mode !== 'single' && previous) paragraphBreak = true;
      continue;
    }
    if (paragraphBreak) parts.push('\n\n');
    else if (previous) {
      if (/\u00ad$/.test(previous) || (latinBreak.test(previous) && latinStart.test(line))) parts[parts.length - 1] = previous.slice(0, -1).replaceAll('\u00ad', '');
      else if (!cjkEnd.test(previous) && !cjkStart.test(line) &&
        !/^[.,;:!?%\])}]/u.test(line) && !/[([{]$/u.test(previous)) parts.push(' ');
    }
    parts.push(line.replaceAll('\u00ad', ''));
    previous = line;
    paragraphBreak = false;
  }
  return parts.join('');
}

const fenceLine = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const inlineCode = /(?<!`)(`+)(?!`)(.+?)(?<!`)\1(?!`)/g;
const inlineLinks = /!?\[((?:\\.|[^\[\]\\])*)\]\((?:\\.|[^()\\]|\((?:\\.|[^()\\])*\))*\)/g;
const prefix = / {0,3}(?:>[ \t]?|(?:[-*+]|\d{1,9}[.)])[ \t]+)(?:\[[ xX]\][ \t]+)?/y;
const thematicBreak = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;

function plainMarkdownLine(raw) {
  if (thematicBreak.test(raw)) return '';
  // Quotes and lists can be nested; advance through their prefixes in one pass.
  prefix.lastIndex = 0;
  let offset = 0;
  while (prefix.test(raw)) offset = prefix.lastIndex;
  let line = raw.slice(offset);
  if (thematicBreak.test(line)) return '';
  if (/^ {0,3}#{1,6}(?:[ \t]+|$)/.test(line)) {
    line = line.replace(/^ {0,3}#{1,6}[ \t]*/, '').replace(/(?:^|[ \t]+)#+[ \t]*$/, '');
  }
  // Protect inline code and escaped punctuation so marker characters in them survive.
  const protectedText = [];
  const protect = value => `\0${protectedText.push(value) - 1}\0`;
  return line.replaceAll('\0', '\0x')
    .replace(inlineCode, (_, ticks, body) => protect(/^ .* $/.test(body) && /\S/.test(body) ? body.slice(1, -1) : body))
    .replace(/\\([!"#$%&'()*+,\-./:;<=>?@[\]\\^_`{|}~])/g, (_, char) => protect(char))
    .replace(inlineLinks, '$1')
    .replace(/(?<!\*)\*\*\*(?=\S)(.*?\S)\*\*\*(?!\*)/g, '$1')
    .replace(/(?<!\*)\*\*(?=\S)(.*?\S)\*\*(?!\*)/g, '$1')
    .replace(/(?<!\*)\*(?!\*)(?=\S)(.*?\S)\*(?!\*)/g, '$1')
    .replace(/~~(?=\S)(.*?\S)~~/g, '$1')
    .replace(/(?<![\p{Letter}\p{Number}_])(_{1,3})(?=\S)(.*?\S)\1(?![\p{Letter}\p{Number}_])/gu, '$2')
    .replace(/\0(x|\d+\0)/g, (_, token) => token === 'x' ? '\0' : protectedText[Number(token.slice(0, -1))].replaceAll('\0x', '\0'));
}

// Reuse the document parser's fence rules, but retain code rather than hiding its body.
export function markdownToPlain(text) {
  const result = [];
  let fence = '';
  for (const { line, hidden } of markdownLines(String(text ?? '').replace(/\r\n?/g, '\n'), { strictFences: true })) {
    if (!hidden) result.push(plainMarkdownLine(line));
    else {
      const marker = fenceLine.exec(line);
      if (!fence) fence = marker[1];
      else if (marker?.[1].startsWith(fence) && /^[ \t]*$/.test(marker[2])) fence = '';
      else result.push(line);
    }
  }
  return result.join('\n');
}

export const stripBlankLines = text => linesOf(text).filter(line => !blank.test(line)).join('\n');
export const trimLines = text => linesOf(text).map(trimLine).join('\n');
export function uniqueLines(text) {
  const lines = linesOf(text);
  const terminated = lines.length > 1 && lines.at(-1) === '';
  if (terminated) lines.pop();
  return [...new Set(lines)].join('\n') + (terminated ? '\n' : '');
}

const lineOrder = new Intl.Collator('en');
export function sortLines(text, descending = false) {
  const lines = linesOf(text);
  // Keep a final newline as a terminator, not a sortable empty row.
  const terminated = lines.length > 1 && lines.at(-1) === '';
  if (terminated) lines.pop();
  const direction = descending ? -1 : 1;
  return lines.sort((a, b) => direction * lineOrder.compare(a, b)).join('\n') + (terminated ? '\n' : '');
}

const halfExtras = new Map(Object.entries({
  '。': '.', '、': ',', '｡': '.', '､': ',', '「': '"', '」': '"', '『': "'", '』': "'",
  '【': '[', '】': ']', '〈': '<', '〉': '>', '《': '<', '》': '>', '“': '"', '”': '"', '‘': "'", '’': "'",
}));

export function convertPunctuation(text, toHalf = true) {
  const value = String(text ?? '');
  return toHalf
    ? value.replace(/[！-／：-＠［-｀｛-～。、｡､「」『』【】〈〉《》“”‘’]/gu, char => halfExtras.get(char) ?? String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    : value.replace(/[!-/:-@[-`{-~]/g, char => {
      if (char === '.') return '。';
      return String.fromCharCode(char.charCodeAt(0) + 0xfee0);
    });
}

// Default copy cleaning is intentionally conservative: only line-edge whitespace and blank lines.
export const cleanText = text => linesOf(text).map(trimLine).filter(Boolean).join('\n');
