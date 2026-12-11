import renderLifeDataDatasetHtml from './life-data/dataset.js';
import renderLifeDataRelatedHtml from './life-data/related.js';
import renderLifeDataSourcesHtml from './life-data/sources.js';
import renderToolGuideHtml from './tool-guide.js';
import { entriesOf, escapeHtml, fallback } from '../lib/format.js';
export default function renderRmbTripFxHtml({ page, site } = {}) {
  let first_currency, fx, last_observation, snapshot;
  let output = '';
  snapshot = site.data?.rmb_trip_fx;
  output += `
`;
  fx = fallback(site.data?.rmb_trip_fx_copy?.[page.lang], site.data?.rmb_trip_fx_copy?.en);
  output += `
`;
  first_currency = snapshot?.currencies?.[0];
  output += `
`;
  last_observation = snapshot?.observations?.at(-1);
  output += `
<div class="fx-tool">
  <header class="kt-title">
    <h1>${escapeHtml(fx?.heading)}</h1>
    ${renderToolGuideHtml({
      page,
      site,
    })}
    <p>${escapeHtml(fx?.date)}: <time datetime="${snapshot?.as_of ?? ''}">${snapshot?.as_of ?? ''}</time></p>
  </header>

  <section class="kt-panel fx-calculator" id="fx-calculator" aria-labelledby="fx-calculator-title" hidden>
    <h2 class="kt-visually-hidden" id="fx-calculator-title">${escapeHtml(fx?.calculator)}</h2>
    <form id="fx-form" novalidate>
      <div class="fx-fields">
        <div>
          <label class="kt-label" for="fx-currency">${escapeHtml(fx?.currency)}</label>
          <select class="kt-field" id="fx-currency" name="currency">
            `;
  const items1 = entriesOf(snapshot?.currencies);
  for (const currency of items1) {
    output += `
            <option value="${currency?.code ?? ''}">${currency?.code ?? ''} · ${escapeHtml(fx?.names?.[currency?.code])}</option>
            `;
  }
  output += `
          </select>
        </div>
        <div>
          <label class="kt-label" for="fx-mode">${escapeHtml(fx?.direction)}</label>
          <select class="kt-field" id="fx-mode" name="mode">
            <option value="to-cny">${escapeHtml(fx?.to_cny)}</option>
            <option value="from-cny">${escapeHtml(fx?.from_cny)}</option>
          </select>
          <button class="kt-button" id="fx-swap" type="button"><svg aria-hidden="true"><use href="${site.tool_icon_path ?? ''}#arrow-left"></use></svg>${escapeHtml(fx?.swap)}</button>
        </div>
        <div>
          <label class="kt-label" for="fx-amount">${escapeHtml(fx?.amount)} (<span id="fx-unit">${first_currency?.code ?? ''}</span>)</label>
          <input class="kt-field" id="fx-amount" name="amount" type="number" inputmode="decimal" min="${snapshot?.input_bounds?.min ?? ''}" max="${snapshot?.input_bounds?.max ?? ''}" step="0.01" value="${first_currency?.sample?.meal?.local ?? ''}" aria-describedby="fx-bounds">
          <p class="fx-hint" id="fx-bounds">${escapeHtml(fx?.bounds)}</p>
          <div class="fx-presets">
            <button class="kt-button" data-fx-sample="meal" type="button">${escapeHtml(fx?.meal)}</button>
            <button class="kt-button" data-fx-sample="hotel" type="button">${escapeHtml(fx?.hotel)}</button>
          </div>
        </div>
        <div>
          <label class="kt-label" for="fx-days">${escapeHtml(fx?.period)}</label>
          <select class="kt-field" id="fx-days" name="days">
            <option value="30">${escapeHtml(fx?.day_30)}</option>
            <option value="90">${escapeHtml(fx?.day_90)}</option>
          </select>
        </div>
      </div>
    </form>

    <div class="kt-status fx-error" id="fx-error" data-tone="error" role="status" hidden></div>

    <div class="fx-readout" id="fx-readout">
      <div class="fx-current">
        <p class="fx-label">${escapeHtml(fx?.result)}</p>
        <output id="fx-result" for="fx-amount fx-currency fx-mode" aria-live="polite"></output>
        <p class="fx-hint" id="fx-equation"></p>
      </div>
      <div class="fx-history" aria-labelledby="fx-range-title">
        <h3 class="fx-label" id="fx-range-title">${escapeHtml(fx?.range)}</h3>
        <p id="fx-range"></p>
        <div class="fx-track" aria-hidden="true"><span id="fx-marker"></span></div>
        <div class="fx-track-labels" aria-hidden="true"><span>${escapeHtml(fx?.min)}</span><span>${escapeHtml(fx?.max)}</span></div>
        <p class="fx-hint" id="fx-gap"></p>
        <p class="fx-hint" id="fx-window"></p>
      </div>
    </div>

    <div class="kt-actions">
      <button class="kt-button" id="fx-copy" type="button">
        <svg aria-hidden="true"><use href="${site.tool_icon_path ?? ''}#copy"></use></svg>${escapeHtml(fx?.copy_link)}
      </button>
      <a id="fx-share" href="${page.url ?? ''}">${escapeHtml(fx?.share_link)}</a>
      <span class="kt-status" id="fx-copy-status" role="status"></span>
      <input class="kt-field" id="fx-share-field" aria-label="${escapeHtml(fx?.share_link)}" type="url" readonly hidden>
    </div>
  </section>

  <section class="fx-section" id="fx-quick-facts" aria-labelledby="fx-quick-title">
    <h2 id="fx-quick-title">${escapeHtml(fx?.facts)}</h2>
    <dl class="life-facts fx-facts">
      `;
  const items2 = entriesOf(snapshot?.currencies);
  for (const currency of items2) {
    output += `
      ${
        currency?.code === 'JPY' || currency?.code === 'USD'
          ? `
      <div>
        <dt>${escapeHtml(fx?.names?.[currency?.code])} (${currency?.code ?? ''})</dt>
        <dd>${currency?.sample?.meal?.local ?? ''} ${currency?.code ?? ''} ≈ ${currency?.sample?.meal?.cny ?? ''} CNY</dd>
        <dd class="fx-fact-note">${escapeHtml(fx?.per_hundred)} ${Number(Number(Number(currency?.rate?.units_per_cny ?? 0) * Number(100)).toFixed(2)) ?? ''} ${currency?.code ?? ''}</dd>
      </div>
      `
          : ''
      }
      `;
  }
  output += `
    </dl>
  </section>

  <section class="fx-section" id="fx-samples" aria-labelledby="fx-samples-title">
    <h2 id="fx-samples-title">${escapeHtml(fx?.samples)}</h2>
    <div class="life-table-wrap" role="region" aria-labelledby="fx-samples-title" tabindex="0">
      <table class="life-table fx-sample-table">
        <caption>${escapeHtml(fx?.sample_caption)}</caption>
        <thead>
          <tr>
            <th scope="col">${escapeHtml(fx?.currency)}</th>
            <th scope="col">${escapeHtml(fx?.rate)}</th>
            <th scope="col">${escapeHtml(fx?.meal)}</th>
            <th scope="col">${escapeHtml(fx?.hotel)}</th>
          </tr>
        </thead>
        <tbody>
          `;
  const items3 = entriesOf(snapshot?.currencies);
  for (const currency of items3) {
    output += `
          <tr>
            <th scope="row">${currency?.code ?? ''} <span class="fx-table-name">${escapeHtml(fx?.names?.[currency?.code])}</span></th>
            <td>${Number(Number(currency?.rate?.cny_per_unit ?? 0).toFixed(8)) ?? ''} CNY</td>
            <td>${currency?.sample?.meal?.local ?? ''} ${currency?.code ?? ''} <span class="fx-table-value">≈ ${currency?.sample?.meal?.cny ?? ''} CNY</span></td>
            <td>${currency?.sample?.hotel?.local ?? ''} ${currency?.code ?? ''} <span class="fx-table-value">≈ ${currency?.sample?.hotel?.cny ?? ''} CNY</span></td>
          </tr>
          `;
  }
  output += `
        </tbody>
      </table>
    </div>
  </section>

  <section class="fx-section fx-method" aria-labelledby="fx-method-title">
    <h2 id="fx-method-title">${escapeHtml(fx?.methods)}</h2>
    <p class="fx-formula">${escapeHtml(fx?.formula)}</p>
    <p>1 EUR = ${last_observation?.rates?.CNY ?? ''} CNY. ${escapeHtml(fx?.inverse)}</p>
    <p>${escapeHtml(fx?.window_rule)}</p>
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
</div>

<script type="application/json" id="fx-bootstrap">
{
  "bounds": ${JSON.stringify(snapshot?.input_bounds ?? null) ?? ''},
  "currencies": ${JSON.stringify(snapshot?.currencies ?? null) ?? ''},
  "windows": ${JSON.stringify(snapshot?.windows ?? null) ?? ''},
  "copy": {
    "invalid": ${String(JSON.stringify(fx?.invalid_amount ?? null) ?? '').replaceAll('<', '\\u003c') ?? ''},
    "observations": ${String(JSON.stringify(fx?.observations ?? null) ?? '').replaceAll('<', '\\u003c') ?? ''},
    "stable": ${String(JSON.stringify(fx?.stable ?? null) ?? '').replaceAll('<', '\\u003c') ?? ''},
    "cheaper": ${String(JSON.stringify(fx?.cheaper ?? null) ?? '').replaceAll('<', '\\u003c') ?? ''},
    "buyingPower": ${String(JSON.stringify(fx?.buying_power ?? null) ?? '').replaceAll('<', '\\u003c') ?? ''}
  }
}
</script>
`;
  return output;
}
