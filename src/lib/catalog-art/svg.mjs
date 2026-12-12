// All drawings use the same 160 Ã— 96 plate, line weight and single functional accent.
// Terminate partial outlines at the foreground object; do not draw strokes through it.
const ink = 'catalog-illustration__accent-stroke';
const fill = 'catalog-illustration__accent';
const paint = style => style ? ` class="${style}"` : '';
const p = (d, style) => `<path d="${d}"${paint(style)}/>`;
const r = (x, y, w, h, radius = 3, style) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}"${paint(style)}/>`;
const c = (x, y, radius, style) => `<circle cx="${x}" cy="${y}" r="${radius}"${paint(style)}/>`;
const dot = (x, y, radius = 3) => c(x, y, radius, fill);

// Build-time samples only. No raw datasets or chart runtime are sent to the directory.
const solid = (shape, opacity = 1) => `<g fill="currentColor" stroke="none" opacity="${opacity}">${shape}</g>`;
const faint = shape => `<g opacity=".17" stroke-width="1">${shape}</g>`;
const round = value => Math.round(value * 10) / 10;
function sparkline(series, x = 30, y = 71, width = 100, height = 47) {
  if (series.length < 2 || !series.every(Number.isFinite)) throw new RangeError('A trend needs two or more finite observations');
  const min = Math.min(...series), range = Math.max(...series) - min || 1;
  const points = series.map((price, i) => [round(x + i * width / (series.length - 1)), round(y - (price - min) * height / range)]);
  const line = `M${points.join('L')}`;
  return solid(p(`${line}V${y + 3}H${x}Z`), .09) + p(line) + dot(x + width, points.at(-1)[1]);
}

// Evenly sample a ranked series rather than taking only its highest entries.
function sample(rows, count) {
  if (!Number.isInteger(count) || count < 1) throw new RangeError('Expected a positive sample size');
  if (count === 1) return rows.slice(0, 1);
  if (rows.length <= count) return rows;
  return Array.from({ length: count }, (_, i) => rows[Math.round(i * (rows.length - 1) / (count - 1))]);
}

function columns(values, width = 11, gap = 5) {
  if (!values.length || !values.every(v => Number.isFinite(v) && v >= 0)) throw new RangeError('Expected non-negative observations');
  const max = Math.max(...values), peak = values.indexOf(max);
  if (!(width > 0 && gap >= 0)) throw new RangeError('Invalid column spacing');
  const start = 80 - (values.length * (width + gap) - gap) / 2;
  if (start < 0) throw new RangeError('Too many columns; sample the series first');
  return values.map((value, i) => {
    const h = round(value / (max || 1) * 50);
    const bar = r(start + i * (width + gap), 74 - h, width, h, 1);
    return i === peak ? `<g class="${fill}" stroke-width="0">${bar}</g>` : solid(bar, .58);
  }).join('');
}

// A fixed-scale percentage and a relative comparison should not look identical.
function bars(values, { percent = false } = {}) {
  const limit = percent ? 4 : 9;
  if (!values.length || values.length > limit || !values.every(v => Number.isFinite(v) && v >= 0 && (!percent || v <= 100))) {
    throw new RangeError(`Expected 1-${limit} observations in range`);
  }
  const peak = Math.max(...values) || 1;
  return values.map((value, i) => {
    if (percent) {
      const y = 22 + i * 15;
      return solid(r(34, y, 92, 8, 2), .12) + solid(r(34, y, round(value * .92), 8, 2), .62);
    }
    return solid(r(34, 20 + i * 7, round(90 * value / peak), 4, 1), .7);
  }).join('');
}

export { ink, fill, p, r, c, dot, solid, faint, round, sparkline, sample, columns, bars };
