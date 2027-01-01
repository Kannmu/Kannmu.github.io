import { formatNumber } from './format.mjs';

export function setProgress(progress, value, max = 1) {
  if (progress.localName !== 'progress' || !Number.isFinite(value) || !Number.isFinite(max) || max <= 0) {
    throw new TypeError('Expected a progress element, a finite value and a positive max');
  }
  progress.max = max;
  progress.value = Math.max(0, Math.min(value, max));
}

// Bind once; updates change only the values that actually changed.
export function bindStats(list, rows, formatOptions) {
  const doc = list.ownerDocument;
  const nodes = rows.map(({ label, read }) => {
    const row = doc.createElement('div');
    const term = doc.createElement('dt');
    const value = doc.createElement('dd');
    term.textContent = label;
    row.append(term, value);
    return { row, value, read };
  });
  list.replaceChildren(...nodes.map(({ row }) => row));
  return state => {
    for (const { value, read } of nodes) {
      const raw = read(state);
      const text = typeof raw === 'string' ? raw : formatNumber(raw, formatOptions);
      if (value.textContent !== text) value.textContent = text;
    }
  };
}

export function renderAchievements(list, rows, labels) {
  const doc = list.ownerDocument;
  const items = rows.map(({ name, unlockedAt }) => {
    const item = doc.createElement('li');
    const title = doc.createElement('span');
    const status = doc.createElement('small');
    const unlocked = unlockedAt !== null;
    item.dataset.unlocked = String(unlocked);
    title.textContent = name;
    status.textContent = unlocked ? labels.unlocked : labels.locked;
    item.append(title, status);
    return item;
  });
  list.replaceChildren(...items);
}
