import { projectNotes } from '../lib/project-notes.js';
import dataset from './dataset-jsonld.js';
import panelKey from './panel-key.js';
import renderResearchAiReviewVisibilityReadingHtml from './research/ai-review-visibility-reading.js';
import renderToolExamplesGgufSizeHtml from './tool-examples/gguf-size.js';
import renderToolGuideHtml from './tool-guide.js';
import renderToolPathHtml from './tool-path.js';
import renderUiIconHtml from './ui-icon.js';
import { entriesOf, escapeHtml, fallback, formatDate, ordered, sizeOf } from '../lib/format.js';

function sourceLink(url, content) {
  const href = String(url ?? '').trim();
  return /^https?:\/\//i.test(href) ? `<a href="${escapeHtml(href)}">${content}</a>` : content;
}

function cellContent(value, column, labels, empty, tokenLabels) {
  if (value == null || value === '') return empty;
  const label = raw => escapeHtml(fallback(labels?.[raw], raw));
  if (column.tokens) {
    return String(value).split('|').map(token => token.trim()).filter(Boolean)
      .map(token => {
        const localized = fallback(labels?.[token], token);
        if (localized !== token) tokenLabels.set(token, localized);
        return escapeHtml(localized);
      }).join(' · ');
  }
  if (column.type === 'date') {
    const date = String(value).replaceAll('T', ' ').replaceAll('Z', ' UTC');
    return `<time datetime="${escapeHtml(value)}">${escapeHtml(fallback(labels?.[value], date))}</time>`;
  }
  return label(value);
}

// Keep the complete semantic table and raw JSON, without inter-cell whitespace nodes.
function renderTable(config, rows, copy, noValue) {
  const tokens = new Set((config.filters ?? []).filter(filter => filter.separator === '|').map(filter => filter.key));
  const columns = config.columns.map(column => ({ ...column, tokens: tokens.has(column.key) }));
  const empty = `<span role="img" aria-label="${escapeHtml(noValue)}">–</span>`;
  const headers = columns.map(({ key, type }) =>
    `<th scope="col" data-radar-key="${escapeHtml(key)}" data-radar-type="${escapeHtml(type)}">${escapeHtml(fallback(copy.columns?.[key], key))}</th>`);
  // Each translated token needs one dictionary entry, not a span per occurrence.
  const tokenLabels = new Map();
  const body = rows.map(row => {
    const cells = columns.map((column, index) => {
      const value = row.cells[column.key] ?? null;
      const content = cellContent(value, column, copy.values, empty, tokenLabels);
      const numeric = column.type === 'number' ? ' data-radar-type="number"' : '';
      const attributes = `${numeric} data-radar-raw="${escapeHtml(JSON.stringify(value))}"`;
      return index === 0 ? `<th scope="row"${attributes}>${sourceLink(row.url, content)}</th>` : `<td${attributes}>${content}</td>`;
    });
    return `<tr data-radar-row="${escapeHtml(row.id)}">${cells.join('')}</tr>`;
  });
  const labels = tokenLabels.size ? ` data-radar-labels="${escapeHtml(JSON.stringify(Object.fromEntries(tokenLabels)))}"` : '';
  return `<thead><tr>${headers.join('')}</tr></thead><tbody data-radar-body${labels}>${body.join('')}</tbody>`;
}

export default function renderAiRadarHtml({ page, site } = {}) {
  let radar_all,
    radar_base,
    radar_catalog_tool,
    radar_chart_max,
    radar_chart_mid,
    radar_config,
    radar_context,
    radar_copy,
    radar_data,
    radar_description,
    radar_editorial,
    radar_filter_key,
    radar_icons,
    radar_lang,
    radar_machine,
    radar_method,
    radar_metric_key,
    radar_no_chart,
    radar_no_rows,
    radar_no_value,
    radar_period,
    radar_points,
    radar_related,
    radar_related_config,
    radar_related_copy,
    radar_related_en_path,
    radar_related_items,
    radar_related_path,
    radar_reset,
    radar_row_count,
    radar_search,
    radar_share,
    radar_snapshot,
    radar_sources,
    radar_title,
    radar_updated;
  let output = '';
  radar_config = site.data?.ai_radar_tools?.[page.tool_id];
  radar_snapshot = site.data?.ai_radar?.[page.tool_id];
  radar_base = String('/tools/' + String(page.tool_id ?? '')) + '/';
  radar_data = String(radar_base ?? '') + 'data.json';
  radar_context = String(radar_base ?? '') + 'llms.txt';
  radar_icons = site.tool_icon_path;
  radar_lang = fallback(page.lang, 'en');
  if (radar_lang === 'zh-CN') {
    radar_copy = radar_config?.zh;
    radar_updated = '数据更新';
    radar_search = '搜索表格';
    radar_all = '全部';
    radar_reset = '重置';
    radar_share = '复制当前视图链接';
    radar_method = '方法与出处';
    radar_sources = '数据来源';
    radar_related = '相关工具';
    radar_machine = '数据引用指南';
    radar_no_rows = '此快照暂无记录。';
    radar_no_chart = '此快照暂无图表数据。';
    radar_no_value = '无数据';
    radar_period = '统计期间';
  } else {
    radar_copy = radar_config?.en;
    radar_updated = 'Data updated';
    radar_search = 'Search table';
    radar_all = 'All';
    radar_reset = 'Reset';
    radar_share = 'Copy view link';
    radar_method = 'Method & sources';
    radar_sources = 'Data sources';
    radar_related = 'Related tools';
    radar_machine = 'Data citation guide';
    radar_no_rows = 'This snapshot has no rows.';
    radar_no_chart = 'This snapshot has no chart data.';
    radar_no_value = 'No data';
    radar_period = 'Reporting period';
  }
  const notes = projectNotes({ page, site });
  const radar_accent = String(radar_config?.accent ?? '').toLowerCase();
  radar_row_count = sizeOf(radar_snapshot?.rows);
  radar_title = fallback(page.radar_title, radar_copy?.title);
  radar_description = fallback(page.radar_description, radar_copy?.description);
  output += `<div class="ai-radar" data-ai-radar data-radar-tool="${escapeHtml(page.tool_id)}" data-radar-icons="${escapeHtml(radar_icons)}"${/^#[0-9a-f]{6}$/.test(radar_accent) ? ` style="--radar-accent:${escapeHtml(radar_accent)}"` : ''}>
  <header class="kt-title ai-radar__title">
    <div>
      <h1>${escapeHtml(radar_title)}</h1>
      ${
        site.data?.tool_guides?.[page.tool_id]
          ? `
        ${renderToolGuideHtml({
          page,
          site,
        })}
      `
          : `
        <p>${escapeHtml(radar_description)}</p>
      `
      }
    </div>
    ${
      radar_snapshot?.updated_at
        ? `
      <a class="ai-radar__updated" href="#radar-method"><span>${escapeHtml(radar_updated)}</span><time datetime="${escapeHtml(radar_snapshot?.updated_at)}">${formatDate(radar_snapshot?.updated_at, '%Y-%m-%d %H:%M')} UTC</time></a>
    `
        : ''
    }
  </header>

  `;
  if (sizeOf(radar_snapshot?.metrics) > 0) {
    output += `
    <dl class="ai-radar__metrics">
      `;
    const items2 = entriesOf(radar_snapshot?.metrics);
    for (const radar_metric of items2) {
      radar_metric_key = String(radar_metric?.value ?? '') + '';
      output += `<div><dt>${escapeHtml(fallback(radar_copy?.metrics?.[radar_metric?.key], radar_metric?.key))}</dt><dd>${radar_metric?.value == null ? `<span role="img" aria-label="${escapeHtml(radar_no_value)}">–</span>` : `${escapeHtml(fallback(radar_copy?.values?.[radar_metric_key], radar_metric?.value))}`}</dd></div>
      `;
    }
    output += `
    </dl>
  `;
  }
  output += `

  <figure class="ai-radar__chart" aria-labelledby="radar-chart-title">
    <figcaption><h2 id="radar-chart-title"><svg aria-hidden="true"><use href="${escapeHtml(radar_icons)}#chart"></use></svg>${escapeHtml(radar_copy?.chart_title)}</h2></figcaption>
    `;
  if (sizeOf(radar_snapshot?.chart) > 0) {
    radar_chart_max = radar_snapshot.chart.reduce((max, point) => Math.max(max, point.value), 0) || 1;
    radar_chart_mid = radar_chart_max / 2;
    const percent = point => 100 * point.value / radar_chart_max;
    if (radar_config?.chart_type === 'timeline') {
      radar_points = ordered(radar_snapshot?.chart, 'label');
      output += `<div class="ai-radar__axis-name" aria-hidden="true">${escapeHtml(radar_period)}</div>
        <div class="ai-radar__scroll ai-radar__timeline" tabindex="0" role="region" aria-labelledby="radar-chart-title">
          <div class="ai-radar__timeline-scale" aria-hidden="true"><span>${radar_chart_max ?? ''}</span><span>${radar_chart_mid ?? ''}</span><span>0</span></div>
          <ol class="ai-radar__timeline-points" role="list">
            `;
      const items3 = entriesOf(radar_points);
      for (const radar_point of items3) {
        output += `<li style="--radar-pct:${percent(radar_point)}%">
                <span class="ai-radar__period">${escapeHtml(fallback(radar_copy?.values?.[radar_point?.label], radar_point?.label))}</span>
                <span class="ai-radar__timeline-track"><span class="ai-radar__fill" aria-hidden="true"></span><span class="ai-radar__point-value">${escapeHtml(radar_point?.value)}</span></span>
              </li>
            `;
      }
      output += `
          </ol>
        </div>
      `;
    } else {
      output += `
        <div class="ai-radar__bars-axis" aria-hidden="true"><div><span>0</span><span>${radar_chart_mid ?? ''}</span><span>${radar_chart_max ?? ''}</span></div></div>
        <ol class="ai-radar__bars" role="list">
          `;
      const items4 = entriesOf(radar_snapshot?.chart);
      for (const radar_point of items4) {
        output += `<li>
              <span>${escapeHtml(fallback(radar_copy?.values?.[radar_point?.label], radar_point?.label))}</span>
              <span class="ai-radar__bar-track" aria-hidden="true"><span class="ai-radar__fill" style="--radar-pct:${percent(radar_point)}%"></span></span>
              <span class="ai-radar__bar-value">${escapeHtml(radar_point?.value)}</span>
            </li>
          `;
      }
      output += `
        </ol>
      `;
    }
    output += `
    `;
  } else {
    output += `
      <p class="ai-radar__quiet">${escapeHtml(radar_no_chart)}</p>
    `;
  }
  output += `
  </figure>

  <section class="ai-radar__results" aria-labelledby="radar-table-title">
    <div class="ai-radar__section-head">
      <div>
        <h2 id="radar-table-title">${escapeHtml(radar_copy?.table_title)}</h2>
        <p class="ai-radar__quiet" data-radar-count role="status" aria-atomic="true">${radar_lang === 'zh-CN' ? `${radar_row_count ?? ''} 条记录` : radar_row_count === 1 ? `1 row` : `${radar_row_count ?? ''} rows`}</p>
      </div>
      <div class="ai-radar__links">
        <a href="${escapeHtml(radar_data)}"><svg aria-hidden="true"><use href="${escapeHtml(radar_icons)}#code"></use></svg>JSON</a>
        <a href="${escapeHtml(radar_context)}">${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'book-open',
          },
        )}${escapeHtml(radar_machine)}</a>
      </div>
    </div>
    <form class="ai-radar__controls" data-radar-form aria-labelledby="radar-table-title" hidden>
      <label class="ai-radar__search">
        <span class="kt-label">${escapeHtml(radar_search)}</span>
        <span class="ai-radar__search-field"><svg aria-hidden="true"><use href="${escapeHtml(radar_icons)}#search"></use></svg><input class="kt-field" type="search" maxlength="160" autocomplete="off" data-radar-search></span>
      </label>
      `;
  const items5 = entriesOf(radar_config?.filters);
  for (const radar_filter of items5) {
    radar_filter_key = fallback(radar_filter?.key, radar_filter);
    output += `<label>
          <span class="kt-label">${escapeHtml(fallback(radar_copy?.columns?.[radar_filter_key], radar_filter_key))}</span>
          <select class="kt-field" data-radar-filter="${escapeHtml(radar_filter_key)}"${radar_filter?.separator === '|' ? ` data-radar-separator="|"` : ''}><option value="">${escapeHtml(radar_all)}</option></select>
        </label>
      `;
  }
  output += `
      <div class="ai-radar__actions">
        <button type="button" class="kt-button" data-radar-reset><svg aria-hidden="true"><use href="${escapeHtml(radar_icons)}#x"></use></svg><span>${escapeHtml(radar_reset)}</span></button>
        <button type="button" class="kt-button" data-radar-share>${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'link',
          },
        )}${escapeHtml(radar_share)}</button>
        <span class="ai-radar__share-status" data-radar-share-status role="status"></span>
      </div>
      <label class="ai-radar__share-field" data-radar-share-field hidden>
        <span class="kt-label">${radar_lang === 'zh-CN' ? `当前视图链接` : `Current view link`}</span>
        <input class="kt-field" type="text" readonly data-radar-share-url>
      </label>
    </form>
    <div class="ai-radar__scroll ai-radar__table-wrap" tabindex="0" role="region" aria-labelledby="radar-table-title">
      <table class="ai-radar__table" aria-labelledby="radar-table-title">
        ${renderTable(radar_config, radar_snapshot?.rows ?? [], radar_copy, radar_no_value)}
      </table>
    </div>
    <p class="ai-radar__quiet" role="status" data-radar-empty${radar_row_count > 0 ? ` hidden` : ''}>${escapeHtml(radar_no_rows)}</p>
  </section>

  <details class="ai-radar__method" id="radar-method"${notes ? ' open' : ''}>
    ${panelKey({site},{icon:'book-open',label:escapeHtml(radar_method)})}
    ${notes || `<p>${escapeHtml(radar_copy?.method)}</p>`}
  ${
    page.worked_example
      ? `
    ${{
      'research/ai-review-visibility-reading.html': renderResearchAiReviewVisibilityReadingHtml,
      'tool-examples/gguf-size.html': renderToolExamplesGgufSizeHtml,
    }[page.worked_example](
      {
        page,
      },
      {
        snapshot: radar_snapshot,
      },
    )}
  `
      : ''
  }
    `;
  if (sizeOf(radar_snapshot?.sources) > 0) {
    output += `
      <details${sizeOf(radar_snapshot?.sources) <= 6 ? ` open` : ''}>
        <summary>${escapeHtml(radar_sources)} <span>(${sizeOf(radar_snapshot?.sources) ?? ''})</span></summary>
        <ul class="ai-radar__sources" role="list">
          `;
    const items10 = entriesOf(radar_snapshot?.sources);
    for (const radar_source of items10) {
      output += `<li>${sourceLink(radar_source.url, escapeHtml(radar_source.name))}</li>`;
    }
    output += `
        </ul>
      </details>
    `;
  }
  output += `
  </details>`;
  radar_related_items = '';
  const items11 = entriesOf(radar_config?.related);
  for (const radar_related_id of items11) {
    if (radar_related_id === page.tool_id) {
      continue;
    }
    radar_catalog_tool = site.data?.tools?.tools?.find(item => item.id === radar_related_id);
    if (!radar_catalog_tool) {
      continue;
    }
    radar_related_path = '';
    radar_related_path += `${renderToolPathHtml(
      {
        site,
      },
      {
        tool: radar_catalog_tool,
        lang: radar_lang,
      },
    )}`;
    radar_editorial = site.data?.tool_editorial_en?.[radar_related_id];
    radar_related_config = site.data?.ai_radar_tools?.[radar_related_id];
    if (radar_lang === 'zh-CN') {
      radar_related_en_path = '';
      radar_related_en_path += `${renderToolPathHtml(
        {
          site,
        },
        {
          tool: radar_catalog_tool,
          lang: 'en',
        },
      )}`;
      if (radar_related_path === radar_related_en_path) {
        continue;
      }
      radar_editorial = radar_editorial?.zh;
      radar_related_copy = radar_related_config?.zh;
    } else {
      radar_related_copy = radar_related_config?.en;
    }
    radar_related_items += `<li><a href="${escapeHtml(radar_related_path)}">${escapeHtml(fallback(fallback(radar_editorial?.name, radar_related_copy?.title), radar_catalog_tool?.name))}<svg aria-hidden="true"><use href="${escapeHtml(radar_icons)}#arrow-up-right"></use></svg></a></li>`;
  }
  output += `${
    radar_related_items !== ''
      ? `
    <nav class="ai-radar__related" aria-labelledby="radar-related-title">
      <h2 id="radar-related-title">${escapeHtml(radar_related)}</h2>
      <ul role="list">${radar_related_items ?? ''}</ul>
    </nav>
  `
      : ''
  }
</div>

${radar_snapshot ? dataset({ page, site }, {
    data_path: radar_data, date_modified: radar_snapshot.updated_at,
    id_path: radar_base + '#dataset', free: true, title: radar_title, description: radar_description,
  }) : ''}`;
  return output;
}
