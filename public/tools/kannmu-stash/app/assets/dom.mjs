import { normalizeSearch } from './model.mjs';
import { bindDialogDismiss } from '../../../shared/dialog-events.mjs';

const graphemes = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : null;

export function make(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function makeButton(icon) {
  return (label, action, { symbol, only = false, primary = false, danger = false, pressed, name, copied = false } = {}) => {
    const button = make('button', `kt-key ${only ? 'kt-key--icon stash-icon-button' : 'stash-button'}${primary ? ' kt-key--signal' : ''}${danger ? ' stash-danger' : ''}`);
    button.type = 'button';
    if (symbol) button.append(icon(symbol));
    if (copied) {
      const done = icon('check'); done.classList.add('kt-key-copied'); button.append(done);
    }
    if (only) { button.title = label; button.setAttribute('aria-label', label); }
    else button.append(document.createTextNode(label));
    if (pressed !== undefined) button.setAttribute('aria-pressed', pressed);
    if (name) button.dataset.action = name;
    if (action) button.addEventListener('click', action);
    return button;
  };
}

const copyTimers = new WeakMap();
export function markCopied(button) {
  if (!button) return;
  clearTimeout(copyTimers.get(button));
  button.dataset.copied = '';
  copyTimers.set(button, setTimeout(() => { delete button.dataset.copied; copyTimers.delete(button); }, 1300));
}

export function optionMenu(label, choices, current, onChange) {
  const menu = make('select', 'stash-select');
  menu.setAttribute('aria-label', label);
  for (const [key, text] of choices) menu.add(new Option(text, key));
  menu.value = current;
  menu.addEventListener('change', () => onChange(menu.value));
  return menu;
}

export function dialog(parent, button, t, title, compact = false, dismiss) {
  const modal = make('dialog', 'stash-dialog');
  modal.setAttribute('aria-label', title);
  if (compact) modal.dataset.compact = '';
  const inner = make('div', 'stash-dialog-inner');
  const head = make('header', 'stash-dialog-head');
  const heading = make('h2', '', title);
  const close = button(t('Close', '关闭'), null, { symbol: 'x', only: true });
  const body = make('div', 'stash-dialog-body');
  const foot = make('footer', 'stash-dialog-foot');
  head.append(heading, close);
  inner.append(head, body, foot);
  modal.append(inner);
  parent.append(modal);
  bindDialogDismiss(modal, dismiss ?? (() => modal.close()), { button: close });
  modal.addEventListener('close', () => {
    const motion = modal.getAnimations().map(anim => anim.finished);
    Promise.allSettled(motion).then(() => { if (!modal.open) modal.remove(); });
  }, { once: true });
  return { modal, head, heading, body, foot, close };
}

export function confirmAction(parent, button, t, title, message, confirmLabel) {
  const { modal, body, foot } = dialog(parent, button, t, title, true);
  body.append(make('p', '', message));
  const cancel = button(t('Cancel', '取消'), () => modal.close());
  foot.append(cancel, button(confirmLabel, () => modal.close('confirm'), { danger: true }));
  modal.showModal();
  cancel.focus();
  return new Promise(resolve => modal.addEventListener('close', () => resolve(modal.returnValue === 'confirm'), { once: true }));
}

export function smallTable(table, { maxRows = 3, maxCols = 3, title } = {}) {
  const node = make('table', 'stash-table-preview');
  if (title) node.setAttribute('aria-label', title);
  const body = make('tbody');
  for (const [index, row] of table.rows.slice(0, maxRows).entries()) {
    const tr = make('tr');
    for (const cell of row.slice(0, maxCols)) {
      const th = table.headers && index === 0;
      const td = make(th ? 'th' : 'td', '', cell);
      if (th) td.scope = 'col';
      tr.append(td);
    }
    body.append(tr);
  }
  node.append(body);
  return node;
}

export function highlighted(value, terms) {
  const fragment = document.createDocumentFragment();
  if (!terms.length) { fragment.append(value); return fragment; }
  const full = normalizeSearch(value);
  if (!terms.some(term => full.includes(term))) { fragment.append(value); return fragment; }
  const offsets = [];
  let text = '', offset = 0;
  const ascii = /^[\x00-\x7f]*$/.test(value);
  if (ascii) text = full;
  else {
    const segments = graphemes?.segment(value) ?? [...value].map(segment => ({ segment }));
    for (const { segment } of segments) {
      const normalized = normalizeSearch(segment);
      text += normalized;
      for (let n = 0; n < normalized.length; n += 1) offsets.push([offset, offset + segment.length]);
      offset += segment.length;
    }
  }
  const spans = terms.flatMap(term => {
    const ranges = [];
    for (let start = text.indexOf(term); start >= 0; start = text.indexOf(term, start + term.length)) {
      ranges.push(ascii ? [start, start + term.length] : [offsets[start][0], offsets[start + term.length - 1][1]]);
    }
    return ranges;
  }).sort(([a], [b]) => a - b);
  let end = 0;
  for (let i = 0; i < spans.length; i += 1) {
    let [start, next] = spans[i];
    while (spans[i + 1] && spans[i + 1][0] <= next) next = Math.max(next, spans[++i][1]);
    fragment.append(value.slice(end, start), make('mark', '', value.slice(start, next)));
    end = next;
  }
  fragment.append(value.slice(end));
  return fragment;
}

export function excerpt(value, terms, limit = 230, ellipsis = true) {
  if (value.length <= limit) return value;
  let point = 0;
  if (terms.length && !terms.some(term => normalizeSearch(value.slice(0, limit)).includes(term))) {
    const haystack = value.toLowerCase();
    point = Math.max(0, Math.min(value.length - limit, terms.map(term => haystack.indexOf(term)).find(index => index > 0) - 36 || 0));
  }
  return `${point && ellipsis ? '…' : ''}${value.slice(point, point + limit)}${ellipsis ? '…' : ''}`.toWellFormed();
}
