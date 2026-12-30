import { projectNotes } from '../lib/project-notes.js';
import renderToolGuideHtml from './tool-guide.js';
import renderUiIconHtml from './ui-icon.js';
import { entriesOf, escapeHtml, fallback, formatDate, sizeOf } from '../lib/format.js';
export default function renderDeepseekPricesHtml({ page, site } = {}) {
  let base,
    c,
    dp,
    first,
    group,
    label,
    live,
    plan,
    plan_currencies,
    rate_keys,
    rate_labels,
    source_rows,
    symbol,
    tied,
    unit_label,
    upper;
  let output = '';
  dp = site.data?.deepseek_prices;
  c = site.data?.deepseek_prices_copy?.[page.lang];
  base = '/tools/deepseek-prices/';
  first = (dp?.api_offers ?? []).filter((item) => item?.id === dp?.default_winner_id)?.[0];
  plan_currencies = 'USD,CNY'.split(',').filter(Boolean);
  live = ((dp?.api_offers ?? []).filter((item) => item?.mode === 'live') ?? []).filter(
    (item) => item?.currency === 'USD',
  );
  rate_keys = 'input,cachedInput,output'.split(',').filter(Boolean);
  rate_labels = 'input,cache,output'.split(',').filter(Boolean);
  output += `<div class="dp" data-deepseek-prices>
  <header class="dp-heading">
    <div class="dp-heading-icon"><img src="${String(base ?? '') + 'deepseek.svg'}" alt="" width="27" height="20"></div>
    <h1>${escapeHtml(c?.title)}</h1>
    <a class="dp-date" href="#sources">${c?.snapshot ?? ''} <time datetime="${dp?.updated_at ?? ''}">${formatDate(dp?.updated_at, '%Y-%m-%d')}</time></a>
  </header>
  ${renderToolGuideHtml({
    page,
    site,
  })}

  <dl class="dp-summary">
    <div>
      <dt>${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'calculator',
        },
      )} ${c?.cheapest_api ?? ''}</dt>
      <dd data-best aria-live="polite">
        <strong data-best-price>${first ? `$${first?.default_low ?? ''}${first?.default_low !== first?.default_high ? `–$${first?.default_high ?? ''}` : ''}` : `—`}</strong>
        <a data-best-route href="${first ? `#${first?.id ?? ''}` : `#api`}">${first ? `${escapeHtml(first?.publisher)}${first?.name !== '' ? ` / ${escapeHtml(first?.name)}` : ''}` : ''}</a>
      </dd>
    </div>
    <div>
      <dt>${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'calendar',
        },
      )} ${c?.cheapest_plan ?? ''}</dt>
      <dd class="dp-plan-summary">
        `;
  const items1 = entriesOf(plan_currencies);
  for (const currency of items1) {
    output += `
          `;
    group = (dp?.plans ?? []).filter((item) => item?.currency === currency);
    output += `
          `;
    plan = group?.[0];
    output += `
          `;
    if (plan) {
      output += `
            `;
      tied = (group ?? []).filter((item) => item?.monthly_total === plan?.monthly_total);
      output += `
            <div>
              <strong>${currency === 'CNY' ? `¥` : `$`}${plan?.monthly_total ?? ''} <small>${c?.per_month ?? ''}</small></strong>
              <a href="#plans-${currency ?? ''}">${escapeHtml([...new Set((tied ?? []).map((item) => item?.publisher))].join(', '))}</a>
            </div>
          `;
    }
    output += `
        `;
  }
  output += `
        ${sizeOf(dp?.plans) === 0 ? `<strong>—</strong>` : ''}
      </dd>
    </div>
  </dl>

  <section id="api" class="dp-section" aria-labelledby="dp-api-title">
    <div class="dp-section-head">
      <h2 id="dp-api-title">${c?.api ?? ''}</h2>
      <span>${c?.unit ?? ''}</span>
    </div>
    <form class="dp-controls" data-controls hidden>
      <div class="dp-volume">
        <label>${c?.input_volume ?? ''}<input class="kt-field" name="input" type="number" min="0" max="1000000" step="any" value="${dp?.default_usage?.input ?? ''}" inputmode="decimal" required></label>
        <label>${c?.output_volume ?? ''}<input class="kt-field" name="output" type="number" min="0" max="1000000" step="any" value="${dp?.default_usage?.output ?? ''}" inputmode="decimal" required></label>
        <label>${c?.cache_share ?? ''}<input class="kt-field" name="cached" type="number" min="0" max="100" step="any" value="${dp?.default_usage?.cached ?? ''}" inputmode="decimal" required></label>
      </div>
      <div class="dp-filters">
        <label>${c?.provider ?? ''}<select class="kt-field" name="source"><option value="">${c?.all ?? ''}</option>
          `;
  const items2 = entriesOf(dp?.sources);
  for (const source of items2) {
    source_rows = (dp?.api_offers ?? []).filter((item) => item?.source === source?.id);
    output += `${sizeOf(source_rows) > 0 ? `<option value="${source?.id ?? ''}">${escapeHtml(source?.name)}</option>` : ''}`;
  }
  output += `
        </select></label>
        <label>${c?.currency ?? ''}<select class="kt-field" name="currency"><option value="USD">USD</option><option value="CNY">CNY</option></select></label>
        <label>${c?.period ?? ''}<select class="kt-field" name="period"><option value="off-peak">${c?.off_peak ?? ''}</option><option value="peak">${c?.peak ?? ''}</option></select></label>
        <label>${c?.mode ?? ''}<select class="kt-field" name="mode"><option value="live">${c?.live ?? ''}</option><option value="batch">${c?.batch ?? ''}</option></select></label>
      </div>
    </form>
    <noscript><p class="dp-note">${c?.static_usage ?? ''}</p></noscript>
    <p class="dp-message" data-invalid hidden role="status">${c?.invalid ?? ''}</p>
    <div id="dp-api-table" class="dp-table-frame" data-table>
      <table class="dp-table dp-api" role="table" aria-labelledby="dp-api-title">
        <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">${c?.route ?? ''}</th><th scope="col" role="columnheader">${c?.input ?? ''}</th><th scope="col" role="columnheader">${c?.cache ?? ''}</th><th scope="col" role="columnheader">${c?.output ?? ''}</th><th scope="col" role="columnheader" aria-sort="ascending">${c?.estimate ?? ''}</th></tr></thead>
        <tbody role="rowgroup" data-api-rows>
          `;
  const items3 = entriesOf(dp?.api_offers);
  for (const row of items3) {
    upper = row?.peakRates;
    symbol = '$';
    if (row?.currency === 'CNY') {
      symbol = '¥';
    }
    output += `<tr role="row" id="${row?.id ?? ''}" data-offer="${row?.id ?? ''}"${row?.mode !== 'live' || row?.currency !== 'USD' ? ` hidden` : ''}${row?.id === first?.id ? ` data-first` : ''}>
            <th scope="row" role="rowheader">
              <a href="${escapeHtml(row?.sourceUrl)}">${escapeHtml(fallback(row?.name, row?.publisher))} ${renderUiIconHtml(
                {
                  site,
                },
                {
                  name: 'arrow-up-right',
                },
              )}</a>
              <span class="dp-route-meta">${row?.name !== '' ? `<span>${escapeHtml(row?.publisher)}</span>` : ''}${row?.route ? `<code>${escapeHtml(row?.route)}</code>` : row?.modelId ? `<code>${escapeHtml(row?.modelId)}</code>` : ''}</span>
              ${row?.billing === 'paid-method' ? `<small>${c?.paid_method ?? ''}</small>` : ''}
            </th>
            `;
    const items4 = entriesOf(rate_keys);
    for (const [index4, key] of items4.entries()) {
      const loop4 = {
        index0: index4,
        index: index4 + 1,
        first: index4 === 0,
        last: index4 === items4.length - 1,
      };
      label = rate_labels?.[loop4?.index0];
      output += `
            <td role="cell" data-label="${c?.[label] ?? ''}" data-rate="${key ?? ''}">${row?.rates?.[key] == null ? `—` : `${symbol ?? ''}${row?.rates?.[key] ?? ''}${row?.schedule === 'range' && row?.rates?.[key] !== upper?.[key] ? `–${symbol ?? ''}${upper?.[key] ?? ''}` : ''}`}</td>
            `;
    }
    output += `
            <td role="cell" class="dp-estimate" data-label="${c?.estimate ?? ''}" data-estimate>${symbol ?? ''}${row?.default_low ?? ''}${row?.default_low !== row?.default_high ? `–${symbol ?? ''}${row?.default_high ?? ''}` : ''}</td>
          </tr>
          `;
  }
  output += `
        </tbody>
      </table>
    </div>
    <p class="dp-message" data-empty role="status"${sizeOf(live) > 0 ? ` hidden` : ''}>${c?.no_routes ?? ''}</p>
    <button class="kt-button dp-more" type="button" data-more aria-controls="dp-api-table" aria-expanded="false" aria-label="${c?.more ?? ''}" title="${c?.more ?? ''}" hidden>${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'chevron-down',
      },
    )} <span>${c?.more ?? ''}</span></button>
    <details class="dp-basis">
      <summary>${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'clock',
        },
      )} ${c?.rate_rules ?? ''}</summary>
      <ul><li>${c?.rate_deepseek ?? ''}</li><li>${c?.rate_router ?? ''}</li><li>${c?.rate_range ?? ''}</li><li>${c?.rate_batch ?? ''}</li></ul>
    </details>
  </section>

  <section id="subscriptions" class="dp-section" aria-labelledby="dp-plans-title">
    <div class="dp-section-head"><h2 id="dp-plans-title">${c?.subscriptions ?? ''}</h2></div>
    `;
  if (sizeOf(dp?.plans) > 0) {
    output += `
    `;
    const items5 = entriesOf(plan_currencies);
    for (const currency of items5) {
      output += `
    `;
      group = (dp?.plans ?? []).filter((item) => item?.currency === currency);
      output += `
    `;
      if (!(sizeOf(group) === 0)) {
        output += `
    `;
        symbol = '$';
        if (currency === 'CNY') {
          symbol = '¥';
        }
        output += `
    <h3 class="dp-plan-currency" id="plans-${currency ?? ''}">${currency ?? ''}</h3>
    <div class="dp-table-frame">
      <table class="dp-table dp-plans" role="table" aria-labelledby="dp-plans-title plans-${currency ?? ''}" data-plan-currency="${currency ?? ''}">
        <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">${c?.plan ?? ''}</th><th scope="col" role="columnheader" aria-sort="ascending">${c?.renewal ?? ''}</th><th scope="col" role="columnheader">${c?.intro ?? ''}</th><th scope="col" role="columnheader">${c?.usage ?? ''}</th></tr></thead>
        <tbody role="rowgroup">
        `;
        const items6 = entriesOf(group);
        for (const row of items6) {
          output += `
          <tr role="row" data-plan="${row?.id ?? ''}">
            <th scope="row" role="rowheader">
              <a href="${escapeHtml(row?.sourceUrl)}">${escapeHtml(row?.name)} ${renderUiIconHtml(
                {
                  site,
                },
                {
                  name: 'arrow-up-right',
                },
              )}</a>
              <span class="dp-route-meta">${escapeHtml(row?.publisher)}${row?.region ? `<br>${escapeHtml(row?.region)}` : ''}</span>
              ${row?.access === 'interactive-tools' ? `<small>${c?.interactive_tools ?? ''}</small>` : ''}
            </th>
            <td role="cell" data-label="${c?.renewal ?? ''}"><strong>${symbol ?? ''}${row?.monthly_total ?? ''}</strong>${row?.perSeat ? `<small>${symbol ?? ''}${row?.monthly ?? ''} ${c?.per_member ?? ''}, ${row?.minSeats ?? ''} ${c?.min_members ?? ''}</small>` : ''}${row?.yearly ? `<small>${symbol ?? ''}${row?.yearly ?? ''} ${c?.billed_yearly ?? ''}</small>` : ''}</td>
            <td role="cell" data-label="${c?.intro ?? ''}">
              ${
                row?.introMonthly
                  ? `${symbol ?? ''}${row?.introMonthly ?? ''}
                ${row?.introMonths ? `<small>${c?.intro_first ?? ''} ${row?.introMonths ?? ''} ${row?.introMonths > 1 ? `${c?.intro_months ?? ''}` : `${c?.intro_month ?? ''}`}</small>` : ''}
                ${row?.introEndsAt ? `<small>${c?.intro_until ?? ''} <time datetime="${row?.introEndsAt ?? ''}">${formatDate(row?.introEndsAt, '%Y-%m-%d %H:%M')} UTC</time></small>` : ''}
                ${row?.introEndsOn ? `<small>${c?.intro_until ?? ''} <time datetime="${row?.introEndsOn ?? ''}">${row?.introEndsOn ?? ''} UTC+8</time></small>` : ''}
              `
                  : `—`
              }
            </td>
            <td role="cell" data-label="${c?.usage ?? ''}">
              `;
          if (row?.monthlyQuota) {
            output += `
                `;
            unit_label = 'shared_' + String(row?.monthlyQuota?.unit ?? '');
            output += `
                <span data-quota="${row?.monthlyQuota?.amount ?? ''}">${row?.monthlyQuota?.amount ?? ''}</span> ${c?.[unit_label] ?? ''}
              `;
          } else output += row?.monthlyUsage ? `$${row?.monthlyUsage ?? ''}` : `—`;
          output += `
              ${row?.weeklyCredits ? `<small>$${row?.weeklyCredits ?? ''} ${c?.week_credits ?? ''}</small>` : ''}
              ${row?.fiveHourCredits ? `<small>$${row?.fiveHourCredits ?? ''} ${c?.five_hour_credits ?? ''}</small>` : ''}
            </td>
          </tr>
        `;
        }
        output += `
        </tbody>
      </table>
    </div>
    `;
      }
      output += `
    `;
    }
    output += `
    <p class="dp-note">${c?.subscription_note ?? ''}</p>
    `;
  } else {
    output += `<p class="dp-message">${c?.no_plans ?? ''}</p>`;
  }
  output += `
  </section>

  ${projectNotes({ page, site })}
  <section id="sources" class="dp-section dp-sources" aria-labelledby="dp-sources-title">
    <div class="dp-section-head">
      <h2 id="dp-sources-title">${c?.sources ?? ''}</h2>
      <a href="${String(base ?? '') + 'data.json'}">${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'download',
        },
      )} ${c?.dataset ?? ''}</a>
    </div>
    <ul class="dp-source-list" role="list">
      `;
  const items7 = entriesOf(dp?.sources);
  for (const source of items7) {
    output += `
      <li><a href="${escapeHtml(source?.url)}">${escapeHtml(source?.name)} ${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'arrow-up-right',
        },
      )}</a>
        <span data-status="${source?.status ?? ''}">${c?.[source?.status] ?? ''}${source?.model_id ? ` <code>${escapeHtml(source?.model_id)}</code>` : ''}</span>
        ${source?.evidence_url ? `<a class="dp-evidence" href="${escapeHtml(source?.evidence_url)}">${c?.evidence ?? ''}</a>` : ''}
      </li>
      `;
  }
  output += `
    </ul>
    <a class="dp-release" href="${escapeHtml(dp?.model?.release_url)}">${c?.release ?? ''} ${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'arrow-up-right',
      },
    )}</a>
  </section>

  <script type="application/json" data-price-snapshot>${String(JSON.stringify(dp ?? null) ?? '').replaceAll('<', '\\u003c') ?? ''}</script>
  <script type="application/json" data-price-labels>${String(JSON.stringify(c ?? null) ?? '').replaceAll('<', '\\u003c') ?? ''}</script>
  <script type="application/ld+json">{"@context":"https://schema.org","@type":"Dataset","name":${JSON.stringify(c?.title ?? null) ?? ''},"description":${JSON.stringify(page.description ?? null) ?? ''},"url":${JSON.stringify(new URL(page.url ?? '', site.url).href) ?? ''},"dateModified":${JSON.stringify(dp?.updated_at ?? null) ?? ''},"inLanguage":${JSON.stringify(page.lang ?? null) ?? ''},"distribution":{"@type":"DataDownload","encodingFormat":"application/json","contentUrl":${JSON.stringify(new URL(String(base ?? '') + 'data.json', site.url).href) ?? ''}},"isBasedOn":${JSON.stringify((dp?.sources ?? []).map((item) => item?.url) ?? null) ?? ''}}</script>
</div>
`;
  return output;
}
