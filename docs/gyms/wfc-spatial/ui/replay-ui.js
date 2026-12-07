import { encodeTrace, parseTrace } from '../gym/trace.js';
import { $, msg, stepName, t } from './i18n.js';

const options = Object.freeze({ observe: false });
const maxBytes = 128 * 1024 * 1024;

function parseRecords(source) {
  try { return [parseTrace(source)]; } catch {
    const text = source.trim();
    let parsed;
    try { parsed = JSON.parse(text); } catch { parsed = undefined; }
    if (Array.isArray(parsed)) {
      if (!parsed.length || parsed.length > 100) throw new TypeError(msg('traceError'));
      return parsed.map(parseTrace);
    }
    const lines = text.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line));
    if (!lines.length) throw new TypeError(msg('traceError'));
    return [parseTrace({ ...lines[0], steps: lines.slice(1) })];
  }
}

export function replayUI({ api, locally, request, update, finish, report, ready, onChange }) {
  const controls = $('replay-controls'), slider = $('replay-time'), select = $('replay-record');
  const status = $('replay-status'), file = $('trace-file'), drop = $('trace-drop');
  const play = $('replay-play'), previous = $('replay-back'), next = $('replay-next'), takeover = $('replay-takeover');
  let records = [], trace, backup, cursor = 0, pending, result;
  let playing = false, importPending = false, previousTime = null, debt = 0;
  const active = () => Boolean(trace);
  const notice = message => { status.textContent = message; };

  function setPlaying(value) {
    playing = value;
    previousTime = null;
    debt = 0;
    play.textContent = msg(playing ? 'pause' : 'play');
    if (playing) request();
  }
  function displayIndex() {
    $('replay-index').textContent = stepName(cursor, trace.steps.length);
    previous.disabled = cursor === 0;
    next.disabled = cursor === trace.steps.length;
    play.disabled = !trace.steps.length;
    takeover.disabled = result.terminated || result.truncated;
    $('replay-action').textContent = cursor ? JSON.stringify(trace.steps[cursor - 1].action) : msg('untouched');
    if ($('replay-observation-details').open) writeObservation();
  }
  function writeObservation() {
    if (result) $('replay-observation').textContent = JSON.stringify(result.observation, null, 2);
  }
  $('replay-observation-details').addEventListener('toggle', () => { if ($('replay-observation-details').open) writeObservation(); });
  function seek(index, tape = trace) {
    const frame = locally(() => api.replay(tape, index, options));
    trace = tape;
    cursor = index;
    result = frame;
    slider.value = String(index);
    displayIndex();
    update(trace, cursor, frame);
  }
  function start(nextRecords, firstStep, verified = false) {
    setPlaying(false);
    pending = undefined;
    const saved = backup ?? api.exportTrace();
    seek(firstStep, nextRecords[0]);
    backup = saved;
    records = nextRecords;
    select.replaceChildren(...records.map((item, i) => new Option(t(`Run ${i + 1} — seed ${item.config.seed}`, `记录 ${i + 1} — 种子 ${item.config.seed}`), String(i))));
    $('replay-record-field').hidden = records.length < 2;
    slider.max = String(trace.steps.length);
    slider.value = String(cursor);
    controls.hidden = false;
    notice(verified ? msg('imported') : '');
    onChange();
    slider.focus();
  }
  function queue(index) {
    setPlaying(false);
    pending = Math.max(0, Math.min(trace.steps.length, index));
    request();
  }
  function clear(message = '') {
    setPlaying(false);
    pending = undefined;
    records = [];
    backup = trace = result = undefined;
    controls.hidden = true;
    notice(message);
    onChange();
  }

  function tick(now) {
    if (!trace) return false;
    try {
      if (pending !== undefined) {
        seek(pending); pending = undefined;
      } else if (playing) {
        const action = trace.steps[cursor]?.action;
        const interval = action?.type === 'VELOCITY' ? Math.max(1000 / 60, 1000 * (action.dt || 0)) : 220;
        debt += previousTime === null ? 0 : Math.min(interval * 4, now - previousTime);
        previousTime = now;
        if (debt >= interval) {
          const count = action?.type === 'VELOCITY' ? Math.min(4, Math.floor(debt / interval)) : 1;
          debt -= count * interval;
          let end = cursor;
          while (end < Math.min(cursor + count, trace.steps.length) && (end === cursor || trace.steps[end].action.type === action.type)) end++;
          seek(end);
        }
        if (cursor >= trace.steps.length) setPlaying(false);
      }
    } catch (error) {
      pending = undefined;
      setPlaying(false);
      slider.value = String(cursor);
      report(msg('replayError'), error);
    }
    return playing;
  }

  $('review-run').addEventListener('click', () => {
    if (!ready() || active()) return;
    try {
      const tape = api.exportTrace();
      if (!tape.steps.length) { notice(msg('noTrace')); return; }
      start([tape], tape.steps.length);
    } catch (error) { report(msg('replayError'), error); }
  });
  select.addEventListener('change', () => {
    if (!trace) return;
    setPlaying(false);
    pending = undefined;
    const chosen = records[Number(select.value)];
    try {
      seek(0, chosen);
      slider.max = String(chosen.steps.length);
      slider.value = '0';
    } catch (error) { report(msg('replayError'), error); }
  });
  slider.addEventListener('input', () => { if (trace) queue(slider.valueAsNumber); });
  previous.addEventListener('click', () => queue((pending ?? cursor) - 1));
  next.addEventListener('click', () => queue((pending ?? cursor) + 1));
  play.addEventListener('click', () => {
    if (!trace) return;
    if (!playing && cursor === trace.steps.length) pending = 0;
    setPlaying(!playing);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) setPlaying(false); });

  takeover.addEventListener('click', () => {
    if (!trace || result.terminated || result.truncated) return;
    try {
      setPlaying(false);
      if (pending !== undefined) seek(pending);
      if (result.terminated || result.truncated) { notice(msg('terminalTakeover')); return; }
      const selected = { trace, cursor, result };
      clear(msg('takenOver'));
      finish(selected, true);
    } catch (error) { report(msg('replayError'), error); }
  });
  $('replay-exit').addEventListener('click', () => {
    if (!backup) return;
    try {
      const live = backup;
      const restored = locally(() => api.replay(live, live.steps.length, options));
      clear();
      finish({ trace: live, cursor: live.steps.length, result: restored }, false);
    } catch (error) { report(msg('replayError'), error); }
  });

  async function importFile(selected) {
    if (!selected || !ready() || importPending) return;
    importPending = true;
    try {
      if (selected.size > maxBytes) throw new RangeError(t('Trace exceeds 128 MiB.', '轨迹文件超过 128 MiB。'));
      const items = parseRecords(await selected.text());
      for (const item of items) {
        const verified = api.verifyTrace(item);
        if (!verified.ok) throw new TypeError(`${verified.reason}${verified.step_index === undefined ? '' : ` (${verified.step_index})`}`);
      }
      start(items, 0, true);
    } catch (error) {
      notice(msg('traceError'));
      report(msg('traceError'), error);
    } finally { file.value = ''; importPending = false; }
  }
  file.addEventListener('change', () => importFile(file.files[0]));
  drop.addEventListener('dragover', event => {
    if (!ready() || !event.dataTransfer.types.includes('Files')) return;
    event.preventDefault(); event.dataTransfer.dropEffect = 'copy';
    drop.dataset.dragging = '';
  });
  drop.addEventListener('dragleave', event => { if (!drop.contains(event.relatedTarget)) delete drop.dataset.dragging; });
  drop.addEventListener('drop', event => {
    if (!ready() || !event.dataTransfer.files.length) return;
    event.preventDefault(); delete drop.dataset.dragging;
    importFile(event.dataTransfer.files[0]);
  });

  function download(format) {
    const tape = trace ?? api.exportTrace();
    const type = format === 'json' ? 'application/json' : 'application/x-ndjson';
    const href = URL.createObjectURL(new Blob([encodeTrace(tape, format)], { type }));
    const link = document.createElement('a');
    link.href = href;
    link.download = `wfc-spatial-${tape.config.seed}.${format}`;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
  for (const format of ['json', 'jsonl']) $('export-' + format).addEventListener('click', () => {
    if (!ready()) return;
    try { download(format); } catch (error) { report(msg('traceError'), error); }
  });
  return { active, clear, tick };
}
