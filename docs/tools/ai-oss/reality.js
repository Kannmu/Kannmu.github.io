import { downloadFile } from '../shared/runtime.js';
import { choice, snapshotQuery, text } from '../shared/data-query.mjs';
import { drawHistory, drawScatter } from './charts.js';
import { metrics, selectRows, toCSV } from './metrics.js';

const root = document.querySelector('[data-oss]');
const q = (selector, scope = root) => scope.querySelector(selector);
const all = (selector, scope = root) => [...scope.querySelectorAll(selector)];
const make = (tag, text, klass) => {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (klass) el.className = klass;
  return el;
};
const repolink = (url, host) => {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === host ? parsed.href : '';
  } catch { return ''; }
};

function mount(snapshot, c) {
  const lang = document.documentElement.lang;
  const format = new Intl.NumberFormat(lang);
  const compact = new Intl.NumberFormat(lang, { notation: 'compact', maximumFractionDigits: 1 });
  const change = new Intl.NumberFormat(lang, { signDisplay: 'exceptZero' });
  const shortDate = new Intl.DateTimeFormat(lang, { timeZone: 'UTC', month: 'short', day: 'numeric' });
  const phrase = (key, values) => c.client[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
  const options = { topic: 'all', signal: 'all', search: '', sort: 'gap', direction: -1 };
  const projects = snapshot.projects;
  snapshotQuery({
    name: 'kannmu_ai_oss_search', description: 'Compare public AI open-source projects by GitHub activity, package downloads and adoption gap.',
    params: { query: text(), topic: choice(['all', ...new Set(projects.map((row) => row.category))]),
      signal: choice(['all', ...new Set(projects.map((row) => row.signal))]),
      sort: choice(Object.keys(metrics)), direction: choice(['asc', 'desc']) },
    fields: { id: 100, name: 140, category: 60, signal: 40, url: 220, packageName: 100, registry: 20,
      stars: 'integer', weeklyDownloads: 'integer', issueClosurePercent: 'number', gapScore: 'number', downloadStatus: 50 },
    metadata: { asOf: 32 }, context: () => ({ asOf: snapshot.asOf }),
    select: ({ query = '', topic = 'all', signal = 'all', sort = 'gap', direction = 'desc' }) =>
      selectRows(projects, { search: query, topic, signal, sort, direction: direction === 'asc' ? 1 : -1 }),
    row: (row) => ({ ...row, url: repolink(row.url, 'github.com'), packageName: row.package?.name,
      registry: row.package?.registry, issueClosurePercent: metrics.closed(row) }),
  });
  const hasDownload = (row) => Number.isFinite(row.weeklyDownloads);
  const domain = projects.filter(hasDownload);
  const plot = q('[data-plot]'), trends = q('[data-trends]'), lens = q('#project');
  const result = q('[data-result-count]'), rows = q('[data-rows]'), repo = q('[data-github]');
  const csv = q('[data-export]'), sorts = all('[data-sort]'), topics = all('[data-topic]');
  let visible = [], selection = null, plotted = [], plotWidth, trendWidth;

  function formatMetric(key, value) {
    if (!Number.isFinite(value)) return '—';
    return key === 'closed' ? format.format(value) + '%' : format.format(value);
  }

  function noteFor(row, key) {
    if (key === 'gap') return c[row.signal];
    if (key === 'stars_label') return Number.isFinite(row.starChange) ? `${change.format(row.starChange)} ${c.week_change}` : '';
    if (key === 'downloads') {
      if (!hasDownload(row)) return c.client[row.downloadStatus];
      const pkg = row.package;
      return pkg?.weekStart && pkg?.weekEnd ? `${pkg.weekStart} – ${pkg.weekEnd}` : (pkg?.registry === 'npm' ? 'npm' : 'PyPI');
    }
    return row.issues.status === 'available'
      ? phrase('issue_count', { closed: format.format(row.issues.closed), opened: format.format(row.issues.opened) })
      : c.client[`issues_${row.issues.status}`] ?? c.issues_days;
  }

  const detail = all('[data-metric]').map((cell) => ({ cell, key: cell.dataset.metric, value: q('[data-value]', cell), note: q('[data-note]', cell) }));
  function drawSelection() {
    const row = selection;
    q('[data-project-name]').textContent = row?.name ?? c.client.no_selection;
    const meta = q('[data-project-meta]');
    meta.replaceChildren();
    const github = repolink(row?.url, 'github.com');
    repo.hidden = !github;
    if (github) {
      repo.href = github;
      repo.setAttribute('aria-label', `${c.github}: ${row.name}`);
    } else repo.removeAttribute('href');
    q('[data-detail-metrics]').hidden = !row;
    q('[data-history]').hidden = !row;
    if (row) {
      meta.append(make('span', `${c[row.category]} · ${c.client[row.source]}`));
      const pkg = row.package;
      if (pkg) {
        const url = repolink(pkg.url, pkg.registry === 'pypi' ? 'pypi.org' : 'www.npmjs.com');
        const link = make(url ? 'a' : 'span', pkg.name);
        if (url) link.href = url;
        meta.append(link);
      }
      for (const { cell, key, value, note } of detail) {
        const number = metrics[key](row);
        if (key === 'gap') cell.dataset.tone = row.signal;
        const long = formatMetric(key, number);
        value.textContent = long;
        value.title = Number.isFinite(number) ? long : c.no_data;
        note.textContent = noteFor(row, key);
      }
      q('[data-observations]').textContent = phrase('observations', { count: row.history.length });
      drawHistory(trends, row.history, { c, format, shortDate });
    }
    markSelection();
  }

  function markSelection() {
    for (const point of all('[data-project-id]', plot)) {
      point.setAttribute('aria-pressed', String(point.dataset.projectId === selection?.id));
    }
    for (const tr of all('[data-project-id]', rows)) {
      const active = tr.dataset.projectId === selection?.id;
      tr.setAttribute('aria-current', String(active));
      q('button', tr).setAttribute('aria-pressed', String(active));
    }
  }

  function activate(row, origin) {
    selection = row;
    drawSelection();
    if (origin) lens.scrollIntoView({ block: 'nearest' });
  }

  function paintPlot() {
    plotWidth = plot.clientWidth;
    drawScatter(plot, plotted, domain, { c, format, compact, phrase, activate });
    markSelection();
  }

  function paintRows() {
    const frag = document.createDocumentFragment();
    visible.forEach((row, index) => {
      const tr = make('tr');
      tr.dataset.projectId = row.id;
      const repoColumn = make('th');
      repoColumn.scope = 'row';
      const button = make('button', row.name, 'oss-repo');
      button.type = 'button';
      button.setAttribute('aria-controls', 'project');
      button.addEventListener('click', (e) => activate(row, e.detail > 0 ? 'table' : undefined));
      repoColumn.append(button, make('small', [c[row.category], row.package?.name].filter(Boolean).join(' · ')));
      tr.append(make('td', format.format(index + 1), 'oss-rank oss-mono'), repoColumn);
      for (const key of Object.keys(metrics)) {
        const value = metrics[key](row), td = make('td');
        const cell = make(key === 'gap' && Number.isFinite(value) ? 'strong' : 'span', formatMetric(key, value));
        if (!Number.isFinite(value)) cell.setAttribute('aria-label', c.no_data);
        td.title = noteFor(row, key);
        if (key === 'gap') td.dataset.tone = row.signal;
        td.append(cell);
        tr.append(td);
      }
      frag.append(tr);
    });
    q('[data-oss-empty]').hidden = visible.length > 0;
    if (!visible.length) q('[data-oss-empty]').textContent = c.client.no_results;
    rows.replaceChildren(frag);
  }

  function render() {
    visible = selectRows(projects, options);
    selection = visible.find((row) => row.id === selection?.id) ?? visible[0] ?? null;
    plotted = visible.filter(hasDownload);
    for (const topic of topics) topic.setAttribute('aria-pressed', String(topic.dataset.topic === options.topic));
    for (const th of sorts) {
      const active = options.sort === th.dataset.sort, desc = options.direction < 0;
      if (active) th.setAttribute('aria-sort', desc ? 'descending' : 'ascending');
      else th.removeAttribute('aria-sort');
      q('span', th).textContent = active ? (desc ? '▾' : '▴') : '';
    }
    result.textContent = phrase('count', { visible: format.format(visible.length), total: format.format(projects.length) });
    q('[data-plotted]').textContent = phrase('plotted', { count: format.format(plotted.length) });
    csv.disabled = !visible.length;
    paintRows();
    paintPlot();
    drawSelection();
    trendWidth = trends.clientWidth;
  }

  for (const th of sorts) {
    const key = th.dataset.sort;
    const button = make('button', c[key]);
    const direction = make('span', '', 'oss-sort-indicator');
    direction.setAttribute('aria-hidden', 'true');
    button.type = 'button';
    button.title = phrase('sort', { name: c[key] });
    button.append(' ', direction);
    button.addEventListener('click', () => {
      options.direction = options.sort === key ? -options.direction : -1;
      options.sort = key;
      render();
    });
    th.replaceChildren(button);
  }
  for (const topic of topics) topic.addEventListener('click', () => { options.topic = topic.dataset.topic; render(); });
  q('[data-signal]').addEventListener('change', (e) => { options.signal = e.target.value; render(); });
  const search = q('[data-search]');
  const searchNow = () => {
    const query = search.value.trim().toLowerCase();
    if (query === options.search) return;
    options.search = query;
    render();
  };
  search.addEventListener('input', (event) => { if (!event.isComposing) searchNow(); });
  search.addEventListener('compositionend', searchNow);
  csv.addEventListener('click', () => downloadFile(toCSV(visible, snapshot.asOf), `ai-oss-${snapshot.asOf}.csv`, 'text/csv;charset=utf-8'));
  for (const control of all('[data-interactive]')) control.hidden = false;
  result.hidden = false;
  render();
  if (typeof ResizeObserver === 'function') {
    const onResize = new ResizeObserver(() => {
      if (plot.clientWidth !== plotWidth) paintPlot();
      if (selection && trends.clientWidth !== trendWidth) {
        trendWidth = trends.clientWidth;
        drawHistory(trends, selection.history, { c, format, shortDate });
      }
    });
    onResize.observe(plot);
    onResize.observe(trends);
  }
}

if (root) {
  try {
    const response = await fetch(root.dataset.source);
    if (!response.ok) throw new Error(`Snapshot HTTP ${response.status}`);
    const snapshot = await response.json();
    if (snapshot?.schemaVersion !== 1 || !Array.isArray(snapshot.projects)) throw new Error('Unexpected snapshot');
    mount(snapshot, JSON.parse(q('[data-copy]').textContent));
  } catch (error) {
    q('[data-load-error]').hidden = false;
    console.error(error);
  }
}
