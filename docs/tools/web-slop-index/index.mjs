import { choice, integer, snapshotQuery } from '../shared/data-query.mjs';

const WEEK = 7 * 86400 * 1000;
const utc = (date) => Date.parse(`${date}T00:00:00Z`);

export function weeksInRange(start, through, limit = Infinity) {
  const end = utc(through);
  const first = Math.max(utc(start), end - (limit - 1) * WEEK);
  const count = (end - first) / WEEK + 1;
  if (!Number.isInteger(count) || count < 1 || count > 5200) throw new Error('Invalid weekly range');
  return Array.from({ length: count }, (_, i) => new Date(first + i * WEEK).toISOString().slice(0, 10));
}

const byWeek = (rows) => new Map(rows.map((row) => [row.week, row.rolling]));

function readings(weeks, samples, metric) {
  return weeks.map((week) => {
    const value = samples.get(week)?.[metric];
    return Number.isFinite(value) ? value : null;
  });
}

export function lineValues(weeks, rows, metric) {
  return readings(weeks, byWeek(rows), metric);
}

function connect(root) {
  const chartNode = root.querySelector('[data-chart]');
  const recent = root.querySelector('#ws-readings');
  root.querySelector('[data-readings-link]').addEventListener('click', () => { recent.open = true; });
  const status = root.querySelector('[data-chart-status]');
  const controls = root.querySelector('[data-controls]');
  const legend = root.querySelector('[data-legend]');
  const unit = root.querySelector('[data-unit]');
  const baseline = root.querySelector('[data-baseline]');
  const text = JSON.parse(root.querySelector('[data-locale]').textContent);
  const toggles = [...root.querySelectorAll('[data-source-toggle]')];
  const modes = [...root.querySelectorAll('[data-metric]')];
  const ranges = [...root.querySelectorAll('[data-range]')];
  const locale = document.documentElement.lang;
  const day = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const month = new Intl.DateTimeFormat(locale, { month: 'short', year: '2-digit', timeZone: 'UTC' });
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const state = { metric: 'index', range: 'all' };

  const loadData = async () => {
    const response = await fetch(root.dataset.url);
    if (!response.ok) throw new Error(`Snapshot HTTP ${response.status}`);
    return response.json();
  };

  async function start() {
    const [snapshot, { init }] = await Promise.all([loadData(), import('../shared/echarts/line.mjs')]);
    if (snapshot.schema_version !== 1) throw new Error('Unknown snapshot version');
    const sources = toggles.map((control) => {
      const id = control.dataset.sourceToggle;
      const source = snapshot.sources.find((entry) => entry.id === id);
      if (!source?.weeks.some((row) => row.rolling)) throw new Error(`Incomplete chart source: ${id}`);
      return { id, control, label: control.parentElement.textContent.trim(),
        byWeek: byWeek(source.weeks) };
    });
    if (!sources.length) throw new Error('Missing chart sources');
    snapshotQuery({
      name: 'kannmu_web_slop_index_read', description: 'Read weekly rolling tracked-word and unattested-bigram measurements for Hacker News comments or arXiv cs.CL abstracts.',
      params: { source: choice(sources.map(({ id }) => id)), metric: choice(modes.map((button) => button.dataset.metric)), weeks: integer(1, 5200) },
      fields: { source: 30, week: 10, value: 'number', texts: 'integer', words: 'integer' },
      metadata: { metric: 20, through: 10 }, context: ({ metric = 'index' }) => ({ metric, through: snapshot.through }),
      select: ({ source, metric = 'index', weeks = 52 }) => {
        const dates = weeksInRange(snapshot.start, snapshot.through, weeks);
        return sources.filter(({ id }) => !source || id === source).flatMap(({ id, byWeek }) =>
          readings(dates, byWeek, metric).map((value, i) => ({ source: id, week: dates[i], value, texts: byWeek.get(dates[i])?.texts, words: byWeek.get(dates[i])?.words })).reverse());
      },
    });
    const chart = init(chartNode, null, { renderer: 'canvas' });
    const element = (tag, value, className) => {
      const node = document.createElement(tag);
      node.textContent = value;
      if (className) node.className = className;
      return node;
    };

    function render() {
      const active = sources.filter(({ control }) => control.checked);
      const weeks = weeksInRange(snapshot.start, snapshot.through, state.range === 'all' ? Infinity : Number(state.range));
      const isIndex = state.metric === 'index';
      const styles = getComputedStyle(root);
      const tone = (name) => styles.getPropertyValue(name).trim();
      const strong = tone('--kt-text');
      const muted = tone('--ws-axis');
      const grid = tone('--ws-grid');
      const axis = tone('--ws-crosshair');
      const palette = Object.fromEntries(sources.map(({ id }) => [id, tone(`--ws-${id}`)]));
      const compact = chart.getWidth() < 505;
      const markers = Math.ceil(weeks.length / (compact ? 3 : 6));
      const format = (value) => `${decimal.format(value)}${isIndex ? '' : '%'}`;
      const values = active.map((source) => readings(weeks, source.byWeek, state.metric));
      const observations = values.flat().filter(Number.isFinite);
      const yMin = !isIndex && observations.length ? Math.max(0, Math.floor((Math.min(...observations) - 2) / 5) * 5) : 0;
      const yMax = !isIndex && observations.length ? Math.min(100, Math.ceil((Math.max(...observations) + 2) / 5) * 5) : undefined;
      for (const toggle of toggles) toggle.disabled = toggle.checked && active.length === 1;
      unit.textContent = isIndex ? text.index_unit : text.unseen_unit;
      baseline.hidden = !isIndex;
      status.hidden = observations.length > 0;
      status.textContent = text.no_reading;

      chart.setOption({
        animation: false,
        textStyle: { fontFamily: 'system-ui, sans-serif' },
        grid: { left: compact ? 42 : 46, right: compact ? 17 : 24, top: 20, bottom: 32 },
        xAxis: {
          type: 'category', boundaryGap: false, data: weeks,
          axisTick: { show: false }, axisLine: { lineStyle: { color: grid } },
          axisLabel: {
            color: muted, fontSize: 11, hideOverlap: true, showMinLabel: true,
            interval: (i, value) => weeks.length > 70 ? i === 0 || value.slice(5, 10) <= '01-07' : i % markers === 0,
            formatter: (value) => weeks.length > 70 ? value.slice(0, 4) : month.format(utc(value)),
          },
        },
        yAxis: {
          type: 'value', min: yMin, max: yMax, splitNumber: compact ? 4 : 5,
          axisLabel: { color: muted, fontSize: 11, formatter: format },
          splitLine: { lineStyle: { color: grid } },
        },
        tooltip: {
          trigger: 'axis', triggerOn: 'mousemove|click', confine: true,
          backgroundColor: tone('--kt-panel'), borderColor: tone('--kt-line'), textStyle: { color: strong, fontSize: 12 },
          axisPointer: { type: 'line', lineStyle: { color: axis, type: 'dashed' } },
          formatter: (params) => {
            const week = params[0]?.axisValue;
            if (!week) return '';
            const tooltip = element('div', '', 'ws-tooltip');
            tooltip.append(element('strong', `${text.week_of} ${day.format(utc(week))}`));
            for (const source of active) {
              const row = source.byWeek.get(week);
              const reading = row ? format(row[state.metric]) : text.no_reading;
              const readingLine = element('div', '', 'ws-tooltip-reading');
              readingLine.append(element('span', source.label), element('b', reading));
              readingLine.lastChild.style.color = palette[source.id];
              tooltip.append(readingLine);
              if (row) tooltip.append(element('small', `${decimal.format(row.texts)} ${text.texts} · ${decimal.format(row.words)} ${text.words}`));
            }
            return tooltip;
          },
        },
        series: active.map(({ id, label }, i) => ({
          id, name: label, type: 'line', connectNulls: false, showSymbol: false, symbolSize: 7,
          data: values[i], itemStyle: { color: palette[id] },
          lineStyle: { width: 2, type: id === 'arxiv' ? 'dashed' : 'solid' },
          ...(active.length === 1 ? { areaStyle: { color: tone(`--ws-${id}-wash`) } } : {}),
          ...(isIndex && i === 0 ? {
            markLine: {
              silent: true, symbol: 'none', data: [{ yAxis: 100 }],
              lineStyle: { color: axis, type: 'dashed', opacity: .7 }, label: { show: false },
            },
          } : {}),
        })),
      }, { notMerge: true });
    }

    render();
    controls.inert = false;
    legend.inert = false;
    for (const button of modes) button.addEventListener('click', () => {
      state.metric = button.dataset.metric;
      for (const peer of modes) peer.setAttribute('aria-pressed', String(peer === button));
      render();
    });
    for (const button of ranges) button.addEventListener('click', () => {
      state.range = button.dataset.range;
      for (const peer of ranges) peer.setAttribute('aria-pressed', String(peer === button));
      render();
    });
    for (const toggle of toggles) toggle.addEventListener('change', render);
    new ResizeObserver(() => {
      if (chart.getWidth() !== chartNode.clientWidth || chart.getHeight() !== chartNode.clientHeight) {
        chart.resize();
        render();
      }
    }).observe(chartNode);
    dark.addEventListener('change', render);
  }

  start().catch((error) => {
    status.hidden = false;
    status.textContent = text.no_chart;
    console.error(error);
  });
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('[data-web-slop]');
  if (root) connect(root);
}
