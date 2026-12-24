import { previewSeconds } from './audio.mjs';
import { headFor } from './stage.mjs';
import miniatures from './miniatures.mjs';

// Concert pitch, left to right. Keep fixed registers across rests, chords and
// station changes; fold only notes outside a miniature keyboard by octaves.
const registers = [null, [24, 47], [52, 76], [52, 76], [53, 76], [41, 64], [53, 76]];
const pads = ['kick', 'snare', 'floor', 'low', 'high', 'hat', 'crash', 'ride'];
const sharp = pitch => [1, 3, 6, 8, 10].includes(pitch % 12);
export function keyFor(voice, pitch) {
  if (!voice) return pads.indexOf(headFor(pitch));
  const [low, high] = registers[voice];
  while (pitch < low) pitch += 12;
  while (pitch > high) pitch -= 12;
  return pitch - low;
}

function keyboard(voice) {
  const [low, high] = registers[voice] ?? [0, pads.length - 1];
  const pitches = Array.from({ length: high-low+1 }, (_, i) => low+i);
  const step = 120 / pitches.filter(n => !voice || !sharp(n)).length;
  let left = 8;
  return pitches.map(n => {
    const black = voice && sharp(n);
    const x = black ? left : left + step/2;
    if (!black) left += step;
    const width = step * (black ? .61 : voice ? .92 : .80);
    const height = black ? 16 : voice ? 27 : 21;
    const type = black ? 'black' : voice ? 'white' : 'pad';
    return { x, width: step*(voice ? .49 : .72), black,
      shape: `<rect class="${type}" x="${x-width/2}" y="2" width="${width}" height="${height}" rx="${voice ? .68 : 2}"/>` };
  });
}

function lane(host, voice, label) {
  const column = document.createElement('button');
  column.type = 'button';
  column.className = 'ir-lane';
  column.setAttribute('aria-pressed', 'false');
  column.setAttribute('aria-label', label);
  const keys = keyboard(voice);
  const layers = keys.toSorted((a, b) => a.black - b.black);
  column.innerHTML = `
    <svg class="ir-ribbon" aria-hidden="true" viewBox="0 0 136 400" preserveAspectRatio="none"><g/></svg>
    <svg class="ir-keys" aria-hidden="true" viewBox="0 0 136 32" preserveAspectRatio="none">
      <rect x="6" y="0" width="124" height="31" rx="2" fill="var(--side)"/>
      <g>${layers.map(k => k.shape).join('')}</g>
      <path d="M6 1h124" stroke="var(--solid)" stroke-width="2"/>
    </svg>
    <svg class="ir-mark" aria-hidden="true" viewBox="0 0 136 104">${miniatures[voice]}</svg>`;
  host.append(column);
  column.querySelectorAll('.ir-keys g rect').forEach((el, i) => { layers[i].el = el; });
  return { column, keys, strip: column.querySelector('.ir-ribbon g') };
}

const speed = 400 / previewSeconds;
export function waterfall(host, labels) {
  const byVoice = labels.map((label, voice) => lane(host, voice, label));
  const lanes = byVoice.filter(Boolean);
  const bars = new Map();
  let down = new Set(), anchor, selected;

  function exit() {
    if (!selected) return false;
    selected.setAttribute('aria-pressed', 'false');
    selected = null;
    return true;
  }
  for (const { column } of lanes) {
    column.onclick = () => {
      const collapse = selected === column;
      exit();
      if (collapse) return;
      selected = column;
      column.setAttribute('aria-pressed', 'true');
    };
  }

  function frame({ now, events }) {
    // Translate whole strips, not every note. Rebase periodically to keep
    // SVG positions precise even if a station runs for days.
    if (anchor === undefined || Math.abs(now-anchor) > 60) {
      anchor = now;
      for (const { strip } of lanes) strip.replaceChildren();
      bars.clear();
    }
    const shift = `translate(0 ${(now-anchor)*speed})`;
    const pressed = new Set(), visible = new Set();
    for (const note of events) {
      const { at, duration, voice, pitch, velocity } = note;
      if (at > now+previewSeconds) break;
      if (at+Math.max(duration, .075) <= now) continue;
      visible.add(note);
      const { keys, strip, column } = byVoice[voice];
      const key = keys[keyFor(voice, pitch)];
      let bar = bars.get(note);
      if (!bar) {
        bar = document.createElementNS(strip.namespaceURI, 'rect');
        const height = Math.max(2, speed * duration - 1);
        bar.setAttribute('x', key.x-key.width/2);
        bar.setAttribute('y', 400-(at-anchor)*speed-height);
        bar.setAttribute('width', key.width);
        bar.setAttribute('height', height);
        bar.setAttribute('rx', 1.65);
        bar.setAttribute('opacity', .42 + velocity/220);
        strip.append(bar);
        bars.set(note, bar);
      }
      if (at <= now) {
        pressed.add(bar);
        pressed.add(key.el);
        pressed.add(column);
      }
    }
    // A take can change while its notes are still held. Retire by identity,
    // not pitch: multiple strikes on one key need independent releases.
    for (const [note, bar] of bars) {
      if (visible.has(note)) continue;
      bar.remove();
      bars.delete(note);
    }
    for (const el of down) if (!pressed.has(el)) el.classList.remove('ir-down');
    for (const el of pressed) if (!down.has(el)) el.classList.add('ir-down');
    down = pressed;
    for (const { strip } of lanes) strip.setAttribute('transform', shift);
  }
  return { frame, exit };
}
