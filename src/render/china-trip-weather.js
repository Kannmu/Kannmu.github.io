import renderLifeDataDatasetHtml from './life-data/dataset.js';
import renderLifeDataRelatedHtml from './life-data/related.js';
import renderLifeDataSourcesHtml from './life-data/sources.js';
import renderToolGuideHtml from './tool-guide.js';
import { entriesOf, escapeHtml, sizeOf, sliceFrom } from '../lib/format.js';
export default function renderChinaTripWeatherHtml({ page, site } = {}) {
  let city,
    ctw,
    ctw_edge_keys,
    ctw_first,
    ctw_first_stats,
    ctw_first_year,
    ctw_last_year,
    ctw_month_index,
    ctw_name,
    ctw_second,
    ctw_second_stats,
    difference,
    row,
    snapshot,
    value_a,
    value_b;
  let output = '';
  snapshot = site.data?.china_trip_weather;
  ctw = site.data?.china_trip_weather_copy?.[page.lang];
  ctw_month_index = Number(snapshot?.default_comparison?.month ?? 0) - Number(1);
  ctw_first = (snapshot?.cities ?? []).filter(
    (item) => item?.id === snapshot?.default_comparison?.cities?.[0],
  )?.[0];
  ctw_second = (snapshot?.cities ?? []).filter(
    (item) => item?.id === snapshot?.default_comparison?.cities?.[1],
  )?.[0];
  ctw_first_stats = ctw_first?.months?.[ctw_month_index];
  ctw_second_stats = ctw_second?.months?.[ctw_month_index];
  ctw_first_year = sliceFrom(snapshot?.coverage_start, 0, 4);
  ctw_last_year = sliceFrom(snapshot?.coverage_end, 0, 4);
  ctw_name = 'name_en';
  if (page.lang === 'zh-CN') {
    ctw_name = 'name_zh';
  }
  output += `<div class="ctw" data-ctw data-days="${escapeHtml(ctw?.days)}" data-tie="${escapeHtml(ctw?.tie)}">
  <header class="kt-title ctw-title">
    <p>${sizeOf(snapshot?.cities) ?? ''} ${ctw?.city_count ?? ''} · ${ctw_first_year ?? ''}–${ctw_last_year ?? ''} · NASA POWER</p>
    <h1>${ctw?.heading ?? ''}</h1>
    <p>${escapeHtml(ctw?.intro)}</p>
  </header>
  ${renderToolGuideHtml({
    page,
    site,
  })}

  <section aria-labelledby="ctw-result-heading">
    <div class="ctw-controls">
      <div>
        <label class="kt-label" for="ctw-month">${ctw?.month ?? ''}</label>
        <select class="kt-field" id="ctw-month" disabled>
          `;
  const items1 = entriesOf(ctw?.months);
  for (const [index1, month] of items1.entries()) {
    const loop1 = {
      index0: index1,
      index: index1 + 1,
      first: index1 === 0,
      last: index1 === items1.length - 1,
    };
    output += `<option value="${loop1?.index ?? ''}"${loop1?.index === snapshot?.default_comparison?.month ? ` selected` : ''}>${month ?? ''}</option>
          `;
  }
  output += `</select>
      </div>
      `;
  const items2 = entriesOf(snapshot?.default_comparison?.cities);
  for (const [index2, id] of items2.entries()) {
    const loop2 = {
      index0: index2,
      index: index2 + 1,
      first: index2 === 0,
      last: index2 === items2.length - 1,
    };
    output += `<div>
        <label class="kt-label" for="ctw-city-${loop2?.index ?? ''}">${loop2.first ? `${ctw?.city_a ?? ''}` : `${ctw?.city_b ?? ''}`}</label>
        <select class="kt-field" id="ctw-city-${loop2?.index ?? ''}" disabled>
          `;
    const items3 = entriesOf(snapshot?.cities);
    for (const city of items3) {
      output += `<option value="${city?.id ?? ''}"${city?.id === id ? ` selected` : ''}>${escapeHtml(city?.[ctw_name])}</option>
          `;
    }
    output += `</select>
      </div>
      `;
  }
  output += `</div>
    <h2 class="ctw-month-heading" id="ctw-result-heading">${ctw?.months?.[ctw_month_index] ?? ''}</h2>
    <div class="ctw-comparison">
      `;
  const items4 = entriesOf(snapshot?.default_comparison?.cities);
  for (const [index4, id] of items4.entries()) {
    const loop4 = {
      index0: index4,
      index: index4 + 1,
      first: index4 === 0,
      last: index4 === items4.length - 1,
    };
    city = (snapshot?.cities ?? []).filter((item) => item?.id === id)?.[0];
    row = city?.months?.[ctw_month_index];
    output += `<article class="ctw-city ctw-city--${loop4?.index ?? ''}" data-ctw-card>
        <h3><span class="ctw-badge" aria-hidden="true">${loop4.first ? `A` : `B`}</span><span data-ctw-name>${escapeHtml(city?.[ctw_name])}</span></h3>
        <dl class="life-facts ctw-metrics">
          <div><dt>${ctw?.high ?? ''}</dt><dd><span data-ctw-value="high_c">${row?.high_c ?? ''}</span> <small>°C</small></dd></div>
          <div><dt>${ctw?.low ?? ''}</dt><dd><span data-ctw-value="low_c">${row?.low_c ?? ''}</span> <small>°C</small></dd></div>
          <div><dt>${ctw?.rain ?? ''}</dt><dd><span data-ctw-value="rain_days">${row?.rain_days ?? ''}</span> <small>${ctw?.days ?? ''}</small></dd></div>
        </dl>
      </article>
      `;
  }
  output += `</div>
    <dl class="ctw-takeaways" aria-live="polite" aria-atomic="true">`;
  ctw_edge_keys = 'high_c,rain_days'.split(',').filter(Boolean);
  const items5 = entriesOf(ctw_edge_keys);
  for (const key of items5) {
    value_a = ctw_first_stats?.[key];
    value_b = ctw_second_stats?.[key];
    difference = Number(Number(Math.abs(Number(value_a ?? 0) - Number(value_b ?? 0)) ?? 0).toFixed(1));
    output += `<div>
        <dt>${key === 'high_c' ? `${ctw?.cooler ?? ''}` : `${ctw?.drier ?? ''}`}</dt>
        <dd data-ctw-edge="${key ?? ''}">${
          value_a === value_b
            ? `${ctw?.tie ?? ''}`
            : `${value_a < value_b ? `${escapeHtml(ctw_first?.[ctw_name])}` : `${escapeHtml(ctw_second?.[ctw_name])}`}
          <span>(−${difference ?? ''} ${key === 'high_c' ? `°C` : `${ctw?.days ?? ''}`})</span>`
        }</dd>
      </div>
      `;
  }
  output += `</dl>
  </section>

  <section class="ctw-ranking" aria-labelledby="ctw-ranking-heading">
    <div class="ctw-ranking-header">
      <h2 id="ctw-ranking-heading">${ctw?.all_cities ?? ''}</h2>
      <div class="ctw-sort">
        <label for="ctw-sort">${ctw?.sort ?? ''}</label>
        <select class="kt-field" id="ctw-sort" disabled>
          <option value="name">${ctw?.sort_name ?? ''}</option>
          <option value="rain_days:asc">${ctw?.sort_dry ?? ''}</option>
          <option value="rain_days:desc">${ctw?.sort_wet ?? ''}</option>
          <option value="high_c:asc">${ctw?.sort_high_asc ?? ''}</option>
          <option value="high_c:desc">${ctw?.sort_high_desc ?? ''}</option>
          <option value="low_c:asc">${ctw?.sort_low_asc ?? ''}</option>
          <option value="low_c:desc">${ctw?.sort_low_desc ?? ''}</option>
        </select>
      </div>
    </div>
    <div class="life-table-wrap ctw-table-wrap" role="region" aria-labelledby="ctw-ranking-heading" tabindex="0">
      <table class="life-table ctw-table">
        <caption><span data-ctw-table-month>${ctw?.months?.[ctw_month_index] ?? ''}</span> · ${sizeOf(snapshot?.cities) ?? ''} ${ctw?.city_count ?? ''}</caption>
        <thead>
          <tr>
            <th scope="col" data-ctw-col="name" aria-sort="ascending">${ctw?.city ?? ''}</th>
            <th scope="col" data-ctw-col="high_c">${ctw?.high ?? ''} <small>°C</small></th>
            <th scope="col" data-ctw-col="low_c">${ctw?.low ?? ''} <small>°C</small></th>
            <th scope="col" data-ctw-col="rain_days">${ctw?.rain ?? ''} <small>≥1 mm</small></th>
          </tr>
        </thead>
        <tbody>
          `;
  const items6 = entriesOf(snapshot?.cities);
  for (const city of items6) {
    row = city?.months?.[ctw_month_index];
    output += `<tr data-ctw-city="${city?.id ?? ''}" data-ctw-months="${escapeHtml(JSON.stringify(city?.months ?? null))}"${(snapshot?.default_comparison?.cities ?? []).includes(city?.id) ? ` class="ctw-selected"` : ''}>
            <th scope="row">${escapeHtml(city?.[ctw_name])}</th>
            <td><span data-ctw-value="high_c">${row?.high_c ?? ''}</span></td>
            <td><span data-ctw-value="low_c">${row?.low_c ?? ''}</span></td>
            <td><span class="ctw-wet" data-ctw-value="rain_days">${row?.rain_days ?? ''}</span> <meter min="0" max="31" value="${row?.rain_days ?? ''}" aria-hidden="true"></meter></td>
          </tr>
          `;
  }
  output += `</tbody>
      </table>
    </div>
  </section>

  <section class="ctw-method" aria-labelledby="ctw-method-heading">
    <h2 id="ctw-method-heading">${ctw?.about ?? ''}</h2>
    <p>${ctw?.grid ?? ''} ${ctw?.aggregation ?? ''}</p>
    <p>${ctw?.credit ?? ''} ${snapshot?.upstream?.service ?? ''} ${snapshot?.upstream?.version ?? ''}, ${ctw?.accessed ?? ''} <time datetime="${snapshot?.upstream?.retrieved_on ?? ''}">${snapshot?.upstream?.retrieved_on ?? ''}</time>. ${ctw?.raw ?? ''} <a href="${escapeHtml(ctw_first?.api_url)}">${escapeHtml(ctw_first?.[ctw_name])}</a> / <a href="${escapeHtml(ctw_second?.api_url)}">${escapeHtml(ctw_second?.[ctw_name])}</a>.</p>
  </section>
  ${renderLifeDataSourcesHtml(
    {
      page,
    },
    {
      snapshot: snapshot,
    },
  )}
  ${renderLifeDataRelatedHtml({
    page,
    site,
  })}
  ${renderLifeDataDatasetHtml(
    {
      page,
      site,
    },
    {
      snapshot: snapshot,
    },
  )}
</div>
`;
  return output;
}
