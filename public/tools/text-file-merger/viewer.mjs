import { copyText } from '../shared/runtime.js';
import { lf } from './merge.mjs';

const jsonTokens = /"(?:[^"\\]|\\.)*"|\b(?:true|false|null)\b|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/gu;
const codeTokens = /(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|\/\/.*|(?:^|(?<=\s))#.*|\b\d+(?:\.\d+)?\b|\b(?:async|await|break|case|class|const|continue|def|elif|else|enum|export|false|for|from|func|function|if|import|in|interface|let|match|new|null|None|pass|private|public|raise|return|select|static|struct|switch|throw|true|try|type|var|void|while|with|yield)\b/giu;
const markupTokens = /<!--[\s\S]*?-->|<\/?[A-Za-z][\w:.-]*|\/?>|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/gu;
const inlineMarkdown = /`+[^`]+`+|!?\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*/gu;

function putTokens(code, text, tokens, type) {
  let end = 0;
  for (const match of text.matchAll(tokens)) {
    if (end < match.index) code.append(text.slice(end, match.index));
    const span = document.createElement('span');
    span.className = `tm-hl-${type(match[0], text, match.index + match[0].length)}`;
    span.textContent = match[0];
    code.append(span);
    end = match.index + match[0].length;
  }
  if (end < text.length) code.append(text.slice(end));
}

function highlight(code, line, language) {
  if (language === 'markdown') {
    if (/^ {0,3}#{1,6}(?:\s|$)/u.test(line)) code.className = 'tm-hl-heading';
    else if (/^ {0,3}(?:`{3,}|~{3,}|<!--)/u.test(line)) code.className = 'tm-hl-comment';
    putTokens(code, line, inlineMarkdown, () => 'string');
  } else if (language === 'json') {
    putTokens(code, line, jsonTokens, (value, text, end) => value.startsWith('"')
      ? (/^\s*:/u.test(text.slice(end)) ? 'key' : 'string') : 'literal');
  } else if (['html', 'xml', 'vue', 'svelte', 'astro'].includes(language)) {
    putTokens(code, line, markupTokens, value => value.startsWith('<!--') ? 'comment' : /^["']/u.test(value) ? 'string' : 'key');
  } else if (language) {
    putTokens(code, line, codeTokens, value => /^(?:\/\/|#)/u.test(value) ? 'comment' : /^["'`]/u.test(value)
      ? 'string' : /^\d/u.test(value) ? 'literal' : 'key');
  } else code.textContent = line;
}

function useBackdropDismiss(dialog) {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  let pressOutside = false;
  const outside = ({ clientX: x, clientY: y }) => {
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return x < left || x > right || y < top || y > bottom;
  };
  dialog.addEventListener('pointerdown', event => { pressOutside = outside(event); });
  dialog.addEventListener('pointerup', event => { if (pressOutside && outside(event)) dialog.close(); });
}

export function createViewer({ dialog, screen, title, meta, wrap, copy, status, zh }) {
  let source = '';
  useBackdropDismiss(dialog);
  wrap.addEventListener('click', () => {
    const enabled = wrap.getAttribute('aria-pressed') !== 'true';
    wrap.setAttribute('aria-pressed', String(enabled));
    screen.classList.toggle('tm-wrap', enabled);
  });
  copy.addEventListener('click', async () => {
    try {
      await copyText(source);
      status.textContent = zh ? '已复制全部内容' : 'Copied all content';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(screen);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = zh ? '已选中内容，请手动复制' : 'Content selected. Copy it using your device.';
    }
  });
  dialog.addEventListener('close', () => { source = ''; screen.replaceChildren(); status.textContent = ''; });

  return function open({ name, text, language, details, headings }) {
    source = text;
    title.textContent = name;
    meta.textContent = details;
    status.textContent = '';
    const lines = lf(text).split('\n');
    const compact = lines.length > 20000;
    const color = text.length <= 320000;
    wrap.hidden = compact;
    screen.classList.toggle('tm-wrap', !compact && wrap.getAttribute('aria-pressed') === 'true');
    screen.style.setProperty('--tm-gutter', `${String(lines.length).length + 2}ch`);
    const content = document.createDocumentFragment();
    for (let start = 0; start < lines.length; start += 250) {
      const chunk = document.createElement('div');
      chunk.className = 'tm-lines';
      const end = Math.min(start + 250, lines.length);
      chunk.style.setProperty('--tm-line-count', end - start);
      if (compact) {
        const row = document.createElement('div');
        row.className = 'tm-code-row';
        const gutter = document.createElement('span');
        gutter.className = 'tm-gutter';
        gutter.setAttribute('aria-hidden', 'true');
        gutter.textContent = Array.from({ length: end - start }, (_, i) => start + i + 1).join('\n');
        const code = document.createElement('code');
        code.textContent = lines.slice(start, end).join('\n');
        row.append(gutter, code);
        chunk.append(row);
      } else for (let i = start; i < end; i++) {
        const row = document.createElement('div');
        row.className = 'tm-code-row';
        const gutter = document.createElement('span');
        gutter.className = 'tm-gutter';
        gutter.setAttribute('aria-hidden', 'true');
        gutter.textContent = i + 1;
        const code = document.createElement('code');
        if (headings?.has(i)) code.className = 'tm-hl-heading';
        if (color && lines[i].length <= 12000 && language) highlight(code, lines[i], language);
        else code.textContent = lines[i];
        row.append(gutter, code);
        chunk.append(row);
      }
      content.append(chunk);
    }
    screen.replaceChildren(content);
    dialog.showModal();
    screen.scrollTo(0, 0);
  };
}
