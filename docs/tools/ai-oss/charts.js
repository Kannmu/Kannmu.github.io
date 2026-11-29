import { day, logScale, trendSegments } from './metrics.js';

const ns = 'http://www.w3.org/2000/svg';
const node = (name, attrs = {}, value) => {
  const el = document.createElementNS(ns, name);
  for (const [key, val] of Object.entries(attrs)) el.setAttribute(key, val);
  if (value != null) el.textContent = value;
  return el;
};
const line = (parent, klass, x1, y1, x2, y2) => parent.append(node('line', { class: klass, x1, x2, y1, y2 }));
const text = (parent, label, x, y, attrs = {}) => parent.append(node('text', { x, y, ...attrs }, label));
const svg = (w, h, label, role) => node('svg', { class: 'oss-chart', viewBox: `0 0 ${w} ${h}`, role, 'aria-label': label });

export function drawScatter(target, rows, domain, { c, format, compact, phrase, activate }) {
  const width = Math.max(235, target.clientWidth);
  const narrow = width < 420;
  const height = narrow ? 254 : 287;
  const left = narrow ? 42 : 48, right = width - 21, top = 23, bottom = height - 43;
  const axes = svg(width, height, c.plots, 'group');
  const xScale = logScale(domain.map((r) => r.stars), narrow ? 4 : 6);
  const yScale = logScale(domain.map((r) => r.weeklyDownloads), narrow ? 5 : 6);
  const x = (v) => left + (right - left) * xScale.position(v);
  const y = (v) => bottom - (bottom - top) * yScale.position(v);

  const grid = node('g', { 'aria-hidden': 'true' });
  for (const tick of yScale.ticks) {
    const at = y(tick);
    line(grid, 'oss-gridline', left, at, right, at);
    text(grid, compact.format(tick), left - 7, at + 3, { 'text-anchor': 'end' });
  }
  for (const tick of xScale.ticks) {
    const at = x(tick);
    line(grid, 'oss-gridline', at, top, at, bottom);
    text(grid, compact.format(tick), at, bottom + 16, { 'text-anchor': 'middle' });
  }
  line(grid, 'oss-axis', left, top, left, bottom);
  line(grid, 'oss-axis', left, bottom, right, bottom);
  text(grid, c.downloads, left, 12, { class: 'oss-axis-title' });
  text(grid, c.stars_label, (left + right) / 2, height - 5, { class: 'oss-axis-title', 'text-anchor': 'middle' });
  const minEqual = Math.max(xScale.lo, yScale.lo), maxEqual = Math.min(xScale.hi, yScale.hi);
  if (maxEqual > minEqual) line(grid, 'oss-diagonal', x(minEqual), y(minEqual), x(maxEqual), y(maxEqual));
  axes.append(grid);

  for (const row of rows) {
    const cx = x(row.stars), cy = y(row.weeklyDownloads);
    const label = phrase('point', { name: row.name, stars: format.format(row.stars), downloads: format.format(row.weeklyDownloads) });
    const point = node('g', { class: 'oss-point', role: 'button', tabindex: '0', 'aria-label': label, 'aria-pressed': 'false', 'data-project-id': row.id, 'data-tone': row.signal });
    const circle = (r, klass) => node('circle', { cx, cy, r, class: klass, 'aria-hidden': 'true' });
    point.append(node('title', {}, label), circle(11, 'oss-point-hit'), circle(8.5, 'oss-point-ring'), circle(5.1, 'oss-point-dot'));
    point.addEventListener('click', () => activate(row, 'plot'));
    point.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      activate(row);
    });
    axes.append(point);
  }
  target.replaceChildren(axes);
  if (!rows.length) {
    const empty = document.createElement('span');
    empty.className = 'oss-plot-empty';
    empty.textContent = c.client.no_plot;
    target.append(empty);
  }
}

export function drawHistory(target, history, { c, format, shortDate }) {
  if (!history.length) { target.textContent = c.client.no_history; return; }
  const width = Math.max(205, target.clientWidth), height = 103;
  const start = Date.parse(history[0].week), end = Date.parse(history.at(-1).week);
  const plot = svg(width, height, c.history, 'img');
  const label = node('desc');
  const left = 8, right = width - 8;
  const x = (t) => start === end ? (left + right) / 2 : left + (right - left) * (t - start) / (end - start);
  const descriptions = [];
  for (const [metric, name, tone, y0] of [
    ['stars', c.client.trend_stars, 'balanced', 0], ['weeklyDownloads', c.client.trend_downloads, 'usage', 43],
  ]) {
    const segments = trendSegments(history, metric), values = segments.flat().map((point) => point.value);
    const min = Math.min(...values), max = Math.max(...values), span = max - min;
    const y = (value) => y0 + (span ? 36 - 17 * (value - min) / span : 28);
    const group = node('g', { 'data-tone': tone, 'aria-hidden': 'true' });
    line(group, 'oss-gridline', left, y0 + 39, right, y0 + 39);
    text(group, name, left, y0 + 13);
    if (!values.length) text(group, '—', right, y0 + 13, { 'text-anchor': 'end' });
    for (const segment of segments) {
      if (segment.length > 1) {
        const points = segment.map(({ time, value }) => `${x(time)},${y(value)}`).join(' ');
        group.append(node('polyline', { class: 'oss-trend-line', points }));
      }
      for (const { time, value } of segment) {
        const note = `${shortDate.format(time)} · ${format.format(value)}`;
        descriptions.push(`${name} ${note}`);
        const marker = node('circle', { class: 'oss-trend-dot', cx: x(time), cy: y(value), r: 3 });
        marker.append(node('title', {}, note));
        group.append(marker);
      }
    }
    plot.append(group);
  }
  const dates = node('g', { 'aria-hidden': 'true' });
  if (end - start >= 7 * day) {
    text(dates, shortDate.format(start), left, height - 4);
    text(dates, shortDate.format(end), right, height - 4, { 'text-anchor': 'end' });
  } else {
    text(dates, shortDate.format(start), x(start), height - 4, { 'text-anchor': 'middle' });
  }
  label.textContent = descriptions.join('; ');
  plot.prepend(label);
  plot.append(dates);
  target.replaceChildren(plot);
}
