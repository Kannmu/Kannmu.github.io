import renderLifeDataDatasetHtml from './life-data/dataset.js';
import renderLifeDataRelatedHtml from './life-data/related.js';
import renderLifeDataSourcesHtml from './life-data/sources.js';
import renderToolGuideHtml from './tool-guide.js';
import { entriesOf, escapeHtml, sizeOf, sliceFrom } from '../lib/format.js';
export default function renderChinaHolidayPlannerHtml({ page, site } = {}) {
  let latest, newest_first, snapshot, ui;
  let output = '';
  snapshot = site.data?.china_holiday_planner;
  output += `
`;
  ui = site.data?.china_holiday_planner_copy?.[page.lang];
  output += `
`;
  latest = snapshot?.years?.at(-1);
  output += `
<header class="kt-title chp-title">
  <h1>${escapeHtml(page.title)}</h1>
  ${renderToolGuideHtml({
    page,
    site,
  })}
</header>

<div class="chp" data-chp>
  <form class="chp-controls" data-chp-controls hidden>
    <label class="chp-year">
      <span class="kt-label">${escapeHtml(ui?.year)}</span>
      <select class="kt-field" name="year" data-chp-year>
        `;
  newest_first = [...(snapshot?.years ?? [])].reverse();
  output += `
        `;
  const items1 = entriesOf(newest_first);
  for (const schedule of items1) {
    output += `
        <option value="${schedule?.year ?? ''}"${schedule?.year === snapshot?.default_year ? ` selected` : ''}>${schedule?.year ?? ''}</option>
        `;
  }
  output += `
      </select>
    </label>
    <fieldset class="chp-budget">
      <legend class="kt-label">${escapeHtml(ui?.budget)}</legend>
      <div class="chp-budgets">
        `;
  const items2 = entriesOf(ui?.budget_labels);
  for (const [index2, label] of items2.entries()) {
    const loop2 = {
      index0: index2,
      index: index2 + 1,
      first: index2 === 0,
      last: index2 === items2.length - 1,
    };
    output += `
        <label><input class="kt-visually-hidden" name="leave" type="radio" value="${loop2?.index0 ?? ''}"${loop2?.index0 === snapshot?.featured_budget ? ` checked` : ''}><span>${escapeHtml(label)}</span></label>
        `;
  }
  output += `
      </div>
    </fieldset>
  </form>

  <section aria-labelledby="chp-results-heading">
    <div class="chp-results-header">
      <h2 id="chp-results-heading">${escapeHtml(ui?.results)} <span data-chp-results-year>${snapshot?.default_year ?? ''}</span></h2>
      <p data-chp-evidence><a data-chp-notice href="${escapeHtml(latest?.official_url)}">${escapeHtml(ui?.official)} <svg width="16" height="16" aria-hidden="true"><use href="${site.tool_icon_path ?? ''}#arrow-up-right"></use></svg></a> <span class="chp-published">· ${escapeHtml(ui?.published)} <time datetime="${latest?.published_on ?? ''}" data-chp-published>${latest?.published_on ?? ''}</time></span></p>
    </div>
    <p class="kt-status chp-status" data-chp-status role="status" hidden></p>
    <p class="kt-visually-hidden" data-chp-live aria-live="polite"></p>
    <div class="chp-results" data-chp-results>
      `;
  const items3 = entriesOf(snapshot?.featured);
  for (const plan of items3) {
    output += `
      <article class="kt-panel chp-plan" id="plan-${plan?.start ?? ''}-${plan?.end ?? ''}">
        <header class="chp-plan-head">
          <div>
            <p class="chp-shared" data-chp-shared hidden>${escapeHtml(ui?.shared)}</p>
            <h3 data-chp-name>${page.lang === 'zh-CN' ? `${escapeHtml(plan?.name_zh)}` : `${escapeHtml(plan?.name_en)}`}</h3>
            <p class="chp-range"><time datetime="${plan?.start ?? ''}" data-chp-start>${plan?.start ?? ''}</time> – <time datetime="${plan?.end ?? ''}" data-chp-end>${plan?.end ?? ''}</time></p>
          </div>
          <p class="chp-total"><strong data-chp-total>${plan?.total_days ?? ''}</strong> ${escapeHtml(ui?.days_off)}</p>
        </header>
        <dl class="life-facts chp-facts">
          <div>
            <dt>${escapeHtml(ui?.annual_leave)}</dt>
            <dd data-chp-leave>`;
    if (sizeOf(plan?.leave_dates) === 0) {
      output += `${escapeHtml(ui?.no_leave)}`;
    } else {
      output += `${escapeHtml(ui?.budget_labels?.[plan?.leave_count])} · `;
      const items4 = entriesOf(plan?.leave_dates);
      for (const [index4, date] of items4.entries()) {
        const loop4 = {
          index0: index4,
          index: index4 + 1,
          first: index4 === 0,
          last: index4 === items4.length - 1,
        };
        output += `<time datetime="${date ?? ''}">${date ?? ''}</time>${!loop4.last ? `, ` : ''}`;
      }
    }
    output += `</dd>
          </div>
          <div>
            <dt>${escapeHtml(ui?.makeup)}</dt>
            <dd data-chp-makeup>
              ${sizeOf(plan?.make_up_leave_dates) === 0 && sizeOf(plan?.nearby_make_up_dates) === 0 ? `${escapeHtml(ui?.no_leave)}` : ''}
              `;
    if (sizeOf(plan?.make_up_leave_dates) > 0) {
      output += `<span data-makeup="inside">`;
      const items5 = entriesOf(plan?.make_up_leave_dates);
      for (const [index5, date] of items5.entries()) {
        const loop5 = {
          index0: index5,
          index: index5 + 1,
          first: index5 === 0,
          last: index5 === items5.length - 1,
        };
        output += `<time datetime="${date ?? ''}">${date ?? ''}</time>${!loop5.last ? `, ` : ''}`;
      }
      output += ` · ${escapeHtml(ui?.inside)}</span>`;
    }
    output += `
              `;
    if (sizeOf(plan?.nearby_make_up_dates) > 0) {
      output += `<span data-makeup="outside">`;
      const items6 = entriesOf(plan?.nearby_make_up_dates);
      for (const [index6, date] of items6.entries()) {
        const loop6 = {
          index0: index6,
          index: index6 + 1,
          first: index6 === 0,
          last: index6 === items6.length - 1,
        };
        output += `<time datetime="${date ?? ''}">${date ?? ''}</time>${!loop6.last ? `, ` : ''}`;
      }
      output += ` · ${escapeHtml(ui?.outside)}</span>`;
    }
    output += `
            </dd>
          </div>
        </dl>
        <ol class="chp-days" role="list" data-chp-days>
          `;
    const items7 = entriesOf(plan?.days);
    for (const day of items7) {
      output += `
          <li class="chp-day" data-kind="${day?.kind ?? ''}"><time datetime="${day?.date ?? ''}">${sliceFrom(day?.date, 5, 5) ?? ''}</time><span>${escapeHtml(ui?.kinds?.[day?.kind])}</span></li>
          `;
    }
    output += `
        </ol>
        <div class="chp-share" data-chp-share-section hidden>
          <button class="kt-button" type="button" data-chp-share><svg aria-hidden="true"><use href="${site.tool_icon_path ?? ''}#copy"></use></svg>${escapeHtml(ui?.share)}</button>
          <span class="chp-share-status" data-chp-copied role="status"></span>
          <input class="kt-field chp-copy-fallback" data-chp-share-url type="url" readonly hidden aria-label="${escapeHtml(ui?.copy_fallback)}">
        </div>
      </article>
      `;
  }
  output += `
    </div>
  </section>
  <script type="application/json" data-chp-data>${String(JSON.stringify(snapshot?.years ?? null) ?? '').replaceAll('<', '\\u003c') ?? ''}</script>
  <script type="application/json" data-chp-ui>${String(JSON.stringify(ui ?? null) ?? '').replaceAll('<', '\\u003c') ?? ''}</script>
</div>

<section class="chp-method" aria-labelledby="chp-method-heading">
  <h2 id="chp-method-heading">${escapeHtml(ui?.method_heading)}</h2>
  <p>${escapeHtml(ui?.method)} ${escapeHtml(ui?.schedule_note)}</p>
</section>
${renderLifeDataSourcesHtml(
  {
    page,
  },
  {
    snapshot: snapshot,
  },
)}
${renderLifeDataDatasetHtml(
  {
    page,
    site,
  },
  {
    snapshot: snapshot,
  },
)}
${renderLifeDataRelatedHtml({
  page,
  site,
})}
`;
  return output;
}
