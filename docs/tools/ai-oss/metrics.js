export const metrics = {
  gap: (row) => row.gapScore,
  stars_label: (row) => row.stars,
  downloads: (row) => row.weeklyDownloads,
  closed: (row) => row.issues.rate,
};

export function selectRows(projects, { topic, signal, search, sort, direction }) {
  const words = search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const read = metrics[sort];
  return projects.filter((row) => {
    const searchable = `${row.name} ${row.package?.name ?? ''}`.toLowerCase();
    return (topic === 'all' || row.category === topic) && (signal === 'all' || row.signal === signal)
      && words.every((word) => searchable.includes(word));
  }).sort((a, b) => {
    const x = read(a), y = read(b);
    if (Number.isFinite(x) !== Number.isFinite(y)) return Number.isFinite(y) ? 1 : -1;
    return (Number.isFinite(x) ? direction * (x - y) : 0) || a.id.localeCompare(b.id, 'en');
  });
}

export function logScale(values, tickLimit) {
  const data = values.filter((v) => Number.isFinite(v) && v >= 0);
  const min = data.length ? Math.min(...data) : 10;
  const max = data.length ? Math.max(...data) : 10000;
  const from = Math.floor(Math.log10(Math.max(1, min)));
  const to = Math.max(from + 1, Math.ceil(Math.log10(Math.max(1, max))));
  const lo = min === 0 ? 0 : 10 ** from;
  const hi = 10 ** to;
  const stride = Math.max(1, Math.ceil((to - from) / (tickLimit - 1)));
  const ticks = [lo];
  for (let p = from + stride; p < to; p += stride) {
    if (to - p >= stride * .7) ticks.push(10 ** p);
  }
  ticks.push(hi);
  const bottom = Math.log10(1 + lo), span = Math.log10(1 + hi) - bottom;
  return { lo, hi, ticks, position: (v) => (Math.log10(1 + v) - bottom) / span };
}

export const day = 86400000;

export function trendSegments(history, metric) {
  const segments = [];
  let last = null;
  for (const entry of history) {
    const value = entry[metric], time = Date.parse(entry.week);
    if (!Number.isFinite(value) || !Number.isFinite(time)) {
      last = null;
      continue;
    }
    if (last === null || time - last !== 7 * day) segments.push([]);
    segments.at(-1).push({ time, value });
    last = time;
  }
  return segments;
}

const csvCell = (value) => {
  if (value == null) return '';
  const cell = typeof value === 'string' && /^[\s]*[=+\-@\t\r\n]/.test(value) ? `'${value}` : String(value);
  return /[",\r\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
};

export function toCSV(rows, asOf) {
  const headers = ['observed_on', 'repository', 'category', 'source', 'gap_score', 'signal', 'stars', 'star_change', 'weekly_downloads', 'download_status', 'registry', 'package', 'download_start', 'download_end', 'issues_opened_90d', 'issues_closed_90d', 'issue_closure_pct'];
  return [headers, ...rows.map((row) => [asOf, row.name, row.category, row.source, row.gapScore, row.signal, row.stars,
    row.starChange, row.weeklyDownloads, row.downloadStatus, row.package?.registry, row.package?.name,
    row.package?.weekStart, row.package?.weekEnd, row.issues.opened, row.issues.closed, row.issues.rate])]
    .map((line) => line.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
