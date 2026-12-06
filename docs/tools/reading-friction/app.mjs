import { readDocumentText } from '../shared/document-text.mjs';
import { downloadFile, copyText } from '../shared/runtime.js';
import { buildAgentPrompt } from './prompts.mjs';
import { maxCharacters, pageBounds, segments } from './spans.mjs';
import { pageOf, registerWebMCP, schema } from '../shared/webmcp.mjs';
import { runToolWorker } from '../shared/worker-call.mjs';

const el = key => document.getElementById(`rf-${key}`);
const t = JSON.parse(el('copy').textContent), lang = document.documentElement.lang;
const rules = new Map(JSON.parse(el('rules').textContent).map(r => [r.id, r]));
const findingSchema = schema({
  family: { type: 'string', maxLength: 40 },
  start: { type: 'integer', minimum: 0 }, end: { type: 'integer', minimum: 0 },
  excerpt: { type: 'string', maxLength: 240 },
  replacement: { type: ['string', 'null'], maxLength: 240 },
});
registerWebMCP({
  name: 'kannmu_reading_friction_check',
  description: 'Find readability patterns in supplied English text using the same evidence as the page. Return UTF-16 offsets and short excerpts. Does not read the open document.',
  inputSchema: schema({
    text: { type: 'string', minLength: 1, maxLength: 12000, pattern: '\\S' },
    family: { type: 'string', enum: [...rules.keys()] },
    limit: { type: 'integer', minimum: 1, maximum: 25 }, offset: { type: 'integer', minimum: 0 },
  }, ['text']),
  outputSchema: schema({
    partial: { type: 'boolean', description: 'True if English evidence could not be loaded.' },
    total: { type: 'integer' }, offset: { type: 'integer' }, limit: { type: 'integer' }, returned: { type: 'integer' }, nextOffset: { type: ['integer', 'null'] },
    rows: { type: 'array', maxItems: 25, items: findingSchema },
  }),
  async execute({ text, family, limit, offset }, { signal }) {
    const request = AbortSignal.any([signal, AbortSignal.timeout(25000)]);
    const scan = await runToolWorker(new URL('./worker.mjs', import.meta.url), { id: 1, text }, request);
    const findings = family ? scan.findings.filter((item) => item.family === family) : scan.findings;
    const page = pageOf(findings, { limit, offset });
    return { ...page, partial: scan.partial, rows: page.rows.map((item) => ({
      family: item.family, start: item.start, end: item.end, excerpt: text.slice(item.start, Math.min(item.end, item.start + 240)),
      replacement: item.replacement?.slice(0, 240) ?? null,
    })) };
  },
});

const input = el('input'), preview = el('preview');
el('review-pane').tabIndex = 0;
for (const slot of ['page', 'position']) el(slot).setAttribute('aria-live', 'polite');
const fmt = new Intl.NumberFormat(lang);
const sub = (str, values) => str.replace(/\{(\w+)\}/g, (_, key) => values[key]);
const countChars = text => text.length - (text.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g)?.length || 0);
const node = (tag, value, cls) => {
  const n = document.createElement(tag);
  if (value !== undefined) n.textContent = value;
  if (cls) n.className = cls;
  return n;
};
let result = null, bounds = [], page = 0, selected = -1, filter = 'all', filtered = [], screen = 'draft';
let job = 0, worker, pending = '', filename = '';
let copyTimer, copyAttempt = 0, lastAnnouncement = '';

function status(message = '', error = false) {
  el('status').textContent = message;
  el('status').toggleAttribute('data-error', error);
}
function controls() {
  const length = countChars(input.value);
  el('length').textContent = fmt.format(length);
  el('run').disabled = Boolean(pending) || !input.value.trim() || length > maxCharacters;
  el('clear').disabled = !input.value && !pending;
  el('review-tab').disabled = !result;
  el('filename').textContent = filename || t.formats;
  el('run').hidden = screen === 'review' && !result?.partial;
  el('download').hidden = screen !== 'review' || !result?.findings.length;
  el('export').hidden = screen !== 'review' || !result?.languages.includes('en') || Boolean(pending);
  if (length > maxCharacters) status(t.limitation, true);
}
function view(mode) {
  screen = mode;
  const review = mode === 'review';
  if (!review) resetCopy();
  el('draft-pane').hidden = review;
  el('review-pane').hidden = !review;
  for (const [tab, on] of [['draft-tab', !review], ['review-tab', review]]) {
    el(tab).setAttribute('aria-selected', String(on)); el(tab).tabIndex = on ? 0 : -1;
  }
  el('patterns').hidden = !review || !result?.findings.length;
  controls(); note();
}
function cancel() {
  job++;
  if (pending === 'scan') { worker?.terminate(); worker = null; }
  pending = '';
}
function changed() {
  cancel(); result = null; selected = -1; filtered = []; filter = 'all'; page = 0; filename = '';
  preview.replaceChildren(); el('badge').hidden = true; status(); view('draft');
}
function sample() {
  if (input.value.trim() && input.value !== t.sampleText && !window.confirm(t.replace)) return;
  input.value = t.sampleText; changed(); check();
}
function chooseFile(file) {
  if (!file) return;
  cancel(); const id = job;
  pending = 'file'; status(t.importing); controls();
  readDocumentText(file).then(text => {
    if (id !== job) return;
    if (countChars(text) > maxCharacters) throw new Error('length');
    input.value = text; changed(); filename = file.name; check();
  }).catch(err => {
    if (id !== job) return;
    pending = ''; status(err.message === 'length' ? t.limitation : (t.errors[err.message] || t.error), true); controls();
  });
}
function check() {
  if (!input.value.trim() || countChars(input.value) > maxCharacters) return;
  cancel(); const id = job;
  pending = 'scan'; status(t.checking); controls();
  try {
    worker ??= new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      if (data.id !== job) return;
      pending = '';
      if (data.error) { status(t.error, true); controls(); return; }
      result = data; bounds = pageBounds(input.value); page = 0; filter = 'all'; filtered = data.findings;
      selected = filtered[0]?.id ?? -1;
      if (selected !== -1) page = pageFor(data.findings[selected].start);
      el('badge').textContent = fmt.format(filtered.length); el('badge').hidden = false;
      view('review'); filters(); paint();
      const message = !data.languages.length ? t.noProse : filtered.length ? sub(t.results, { n: fmt.format(filtered.length) }) : t.noMarks;
      status(message + (data.partial ? ` ${t.referenceError}` : ''), data.partial);
      el('review-tab').focus({ preventScroll: true });
    };
    worker.onerror = () => {
      if (id !== job) return;
      cancel(); status(t.error, true); controls();
    };
    worker.postMessage({ id, text: input.value });
  } catch { cancel(); status(t.error, true); controls(); }
}
function pageFor(offset) { return Math.max(0, bounds.findIndex(end => end > offset) - 1); }
function paint() {
  const frag = document.createDocumentFragment();
  const text = input.value;
  for (const part of segments(filtered, bounds[page], bounds[page + 1])) {
    const raw = text.slice(part.start, part.end);
    if (!part.ids.length) { frag.append(document.createTextNode(raw)); continue; }
    const id = part.ids.includes(selected) ? selected : part.ids[0];
    const item = result.findings[id], mark = node('mark');
    const label = node('span', raw);
    label.lang = item.lang === 'en' ? 'en' : 'zh-CN';
    mark.append(label);
    mark.dataset.kind = item.family; mark.dataset.id = id;
    mark.toggleAttribute('data-active', id === selected);
    mark.toggleAttribute('data-multiple', part.ids.length > 1);
    mark.setAttribute('role', 'button'); mark.tabIndex = 0;
    const names = [...new Set(part.ids.map(i => rules.get(result.findings[i].family)[lang].name))].join(' · ');
    mark.title = names;
    frag.append(mark);
  }
  preview.replaceChildren(frag);
  el('pages').hidden = bounds.length <= 2;
  el('page').textContent = `${t.page} ${fmt.format(page + 1)} / ${fmt.format(bounds.length - 1)}`;
  el('prev-page').disabled = page === 0; el('next-page').disabled = page >= bounds.length - 2;
}
function filters() {
  const counts = Object.fromEntries([...rules.keys()].map(key => [key, 0]));
  for (const f of result.findings) counts[f.family]++;
  const available = [...rules.values()].filter(rule => rule.languages.some(l => result.languages.includes(l)));
  const buttons = ['all', ...available.map(rule => rule.id)].map(key => {
    const n = key === 'all' ? result.findings.length : counts[key];
    const label = key === 'all' ? t.all : rules.get(key)[lang].name;
    const b = node('button', undefined, 'rf-filter'); b.type = 'button'; b.dataset.filter = key; b.dataset.kind = key;
    b.append(node('i'), node('span', label), node('strong', fmt.format(n)));
    b.disabled = !n; b.setAttribute('aria-pressed', String(key === filter));
    return b;
  });
  el('filters').replaceChildren(...buttons);
}
function descriptions(item) {
  const rule = rules.get(item.family)[lang];
  let why = rule.why, tip = rule.tip, rewrite = '';
  if (item.family === 'dependency') why = sub(t.gap, { ...item, n: item.gap });
  if (item.family === 'agency') why = `${sub(t.agent, item)} ${why}`;
  if (item.family === 'stack' && item.count) why = `${sub(t.stackCount, { n: item.count, units: item.units })} ${why}`;
  if (item.family === 'relative') {
    if (item.variant === 'reduced') {
      tip = t.reduced; rewrite = input.value.slice(item.start, item.insert) + ' that' + input.value.slice(item.insert, item.end);
    } else tip = t.overt;
  }
  if (item.family === 'pair' && item.replacement) {
    why = sub(t.pairEvidence, { replacement: item.replacement, ...item.evidence.preferred });
    tip = t.pairTip;
    rewrite = item.replacement;
  }
  return { why, tip, rewrite };
}
function note() {
  const item = screen === 'review' ? result?.findings[selected] : null;
  const rule = rules.get(item?.family || 'stack');
  const noFinding = screen === 'review' && !item;
  el('note').hidden = noFinding;
  if (noFinding) return;
  el('note').dataset.kind = rule.id;
  el('note-title').textContent = rule[lang].name;
  el('why').hidden = !item; el('edit').hidden = !item; el('steps').hidden = !item;
  el('overlaps').hidden = true; el('rewrite').hidden = true;
  const quote = el('quote'), tipText = el('tip');
  quote.lang = item?.lang || 'en';
  if (!item) {
    const example = rule.example;
    el('note-kicker').textContent = t.exampleLabel; quote.textContent = example[0];
    el('tip-label').textContent = t.rewrite; tipText.lang = 'en'; tipText.textContent = example[1]; return;
  }
  const index = filtered.findIndex(f => f.id === selected);
  el('note-kicker').textContent = t.selected;
  el('position').textContent = `${fmt.format(index + 1)}/${fmt.format(filtered.length)}`;
  el('prev').disabled = index <= 0; el('next').disabled = index >= filtered.length - 1;
  quote.textContent = input.value.slice(item.start, item.end);
  const { why, tip, rewrite } = descriptions(item);
  el('why').textContent = why; el('tip-label').textContent = t.tip; tipText.lang = lang; tipText.textContent = tip;
  if (rewrite) { el('rewrite').lang = 'en'; el('rewrite').textContent = rewrite; el('rewrite').hidden = false; }
  const others = filtered.filter(f => f.id !== selected && f.start < item.end && f.end > item.start);
  if (others.length) {
    const links = others.map(f => {
      const b = node('button', rules.get(f.family)[lang].name, 'rf-link'); b.type = 'button'; b.dataset.id = f.id; return b;
    });
    el('overlaps').replaceChildren(node('span', t.overlap), ...links); el('overlaps').hidden = false;
  }
}
function select(id, focusMark = false) {
  selected = id; page = pageFor(result.findings[id].start); paint(); note();
  const mark = preview.querySelector('[data-active]');
  if (mark) {
    const top = mark.getBoundingClientRect().top - preview.getBoundingClientRect().top;
    if (top < 0 || top > preview.clientHeight - 40) preview.scrollTop += top - preview.clientHeight / 3;
    if (focusMark) mark.focus({ preventScroll: true });
  }
}
function keepNavigationFocus(focused, previous, next) {
  if (!focused?.disabled) return;
  if (focused === el(previous)) el(next).focus({ preventScroll: true });
  if (focused === el(next)) el(previous).focus({ preventScroll: true });
}
function shift(dir) {
  const next = filtered[filtered.findIndex(f => f.id === selected) + dir];
  if (next) {
    const focused = document.activeElement;
    select(next.id);
    keepNavigationFocus(focused, 'prev', 'next');
  }
}
function turn(dir) {
  const focused = document.activeElement;
  page += dir;
  selected = filtered.find(f => f.start < bounds[page + 1] && f.end > bounds[page])?.id ?? -1;
  paint(); note(); preview.scrollTop = 0;
  keepNavigationFocus(focused, 'prev-page', 'next-page');
}
function clearCopyFeedback() {
  clearTimeout(copyTimer);
  for (const button of [el('prompt-en'), el('prompt-zh')]) button.removeAttribute('data-copied');
  el('copy-feedback').textContent = '';
  el('copy-feedback').removeAttribute('data-error');
}
function resetCopy() {
  copyAttempt++;
  clearCopyFeedback();
  el('prompt-text').value = '';
  el('manual').hidden = true;
}
async function copyPrompt(button, target, command) {
  if (el('export').hidden) return;
  const attempt = ++copyAttempt;
  const language = command === '--copy-zh' ? 'zh-CN' : 'en';
  const prompt = buildAgentPrompt(input.value, result.findings, rules, language, { partial: result.partial });
  clearCopyFeedback();
  let copied = false;
  try { await copyText(prompt); copied = true; } catch { /* Offer the exact text for manual copy. */ }
  if (attempt !== copyAttempt || el('export').hidden) return;
  el('manual').hidden = copied;
  target.value = copied ? '' : prompt;
  target.lang = language;
  const feedback = el('copy-feedback');
  const text = copied ? t.promptCopied : t.copyFailed;
  const message = text === lastAnnouncement ? `${text}\u00a0` : text;
  feedback.textContent = lastAnnouncement = message;
  feedback.toggleAttribute('data-error', !copied);
  if (copied) {
    button.setAttribute('data-copied', '');
    copyTimer = setTimeout(clearCopyFeedback, 3200);
  } else {
    target.focus({ preventScroll: true });
    target.select();
  }
}

function exportNotes() {
  const text = input.value;
  const lines = [t.title, `${t.familyCount.replace('{n}', String(result.findings.length))}`, ''];
  for (const [i, f] of result.findings.entries()) {
    const { why, tip, rewrite } = descriptions(f);
    lines.push(`${i + 1}. ${rules.get(f.family)[lang].name}`, text.slice(f.start, f.end), why, `${t.tip}: ${tip}`, ...(rewrite ? [rewrite] : []), '');
  }
  if (result.partial) lines.push(t.referenceError);
  downloadFile(lines.join('\n'), 'reading-friction-notes.txt');
}

input.addEventListener('input', changed);
input.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); check(); } });
el('sample').addEventListener('click', sample);
el('clear').addEventListener('click', () => { input.value = ''; changed(); input.focus(); });
el('import').addEventListener('click', () => el('file').click());
el('file').addEventListener('change', e => { chooseFile(e.target.files[0]); e.target.value = ''; });
el('run').addEventListener('click', check); el('download').addEventListener('click', exportNotes);
const promptTarget = el('prompt-text');
if ('CommandEvent' in window && 'commandForElement' in HTMLButtonElement.prototype) {
  document.addEventListener('command', event => {
    if (event.target === promptTarget && ['--copy-en', '--copy-zh'].includes(event.command)) {
      copyPrompt(event.source, promptTarget, event.command);
    }
  }, true);
} else {
  el('export').addEventListener('click', event => {
    const button = event.target.closest('button[commandfor="rf-prompt-text"]');
    if (button && !event.defaultPrevented) copyPrompt(button, promptTarget, button.getAttribute('command'));
  });
}
el('draft-tab').addEventListener('click', () => view('draft'));
el('review-tab').addEventListener('click', () => { if (result) view('review'); });
document.querySelector('.rf-tabs').addEventListener('keydown', e => {
  if (!result || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault(); const mode = e.key === 'Home' ? 'draft' : e.key === 'End' ? 'review' : screen === 'review' ? 'draft' : 'review';
  view(mode); el(mode === 'draft' ? 'draft-tab' : 'review-tab').focus();
});
el('edit').addEventListener('click', () => {
  const { start, end } = result.findings[selected]; view('draft'); input.focus(); input.setSelectionRange(start, end);
});
el('filters').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  filter = b.dataset.filter; filtered = result.findings.filter(f => filter === 'all' || f.family === filter);
  filters(); select(filtered[0].id); el('filters').querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
});
el('prev').addEventListener('click', () => shift(-1)); el('next').addEventListener('click', () => shift(1));
el('prev-page').addEventListener('click', () => turn(-1)); el('next-page').addEventListener('click', () => turn(1));
el('overlaps').addEventListener('click', e => { if (e.target.dataset.id !== undefined) select(Number(e.target.dataset.id), true); });
preview.addEventListener('click', e => {
  const mark = e.target.closest('mark'); if (!mark) return;
  select(Number(mark.dataset.id), true);
  if (matchMedia('(max-width: 660px)').matches) el('note').scrollIntoView({ block: 'nearest' });
});
preview.addEventListener('keydown', e => {
  if (e.target.matches('mark') && [' ', 'Enter'].includes(e.key)) { e.preventDefault(); e.target.click(); }
});
const sheet = document.querySelector('.rf-sheet');
sheet.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); sheet.dataset.drop = ''; } });
sheet.addEventListener('dragleave', e => { if (!sheet.contains(e.relatedTarget)) delete sheet.dataset.drop; });
sheet.addEventListener('drop', e => {
  delete sheet.dataset.drop; if (e.dataTransfer.files.length) { e.preventDefault(); chooseFile(e.dataTransfer.files[0]); }
});
controls();
