export const maxCharacters = 100_000;

export function pageBounds(text, size = 2400) {
  const pages = [0];
  for (let start = 0; start + size < text.length;) {
    const window = text.slice(start, start + size);
    const stop = Math.max(window.lastIndexOf('\n'), window.lastIndexOf('. '), window.lastIndexOf('。'));
    let cut = stop >= size / 2 ? stop + 1 : window.lastIndexOf(' ');
    if (cut < size / 2) cut = size;
    if (/[\uD800-\uDBFF]/.test(window[cut - 1])) cut--;
    start += cut; pages.push(start);
  }
  pages.push(text.length);
  return pages;
}

// Sweep start/end positions to preserve overlaps without duplicating source text.
export function segments(findings, start, end) {
  const events = new Map([[start, []], [end, []]]);
  function event(at, id, open) {
    if (!events.has(at)) events.set(at, []);
    events.get(at).push({ id, open });
  }
  for (const item of findings) {
    if (item.start >= end) break;
    if (item.end <= start) continue;
    event(Math.max(start, item.start), item.id, true);
    event(Math.min(end, item.end), item.id, false);
  }
  const active = new Set(), parts = [];
  let cursor = start;
  for (const at of [...events.keys()].sort((a, b) => a - b)) {
    if (cursor < at) parts.push({ start: cursor, end: at, ids: [...active] });
    for (const { open, id } of events.get(at)) {
      if (open) active.add(id); else active.delete(id);
    }
    cursor = at;
  }
  return parts;
}
