import { projectNotes } from '../lib/project-notes.js';
import renderToolGuideHtml from './tool-guide.js';
import { entriesOf, escapeHtml } from '../lib/format.js';
export default function renderFlightPlannerHtml({ page, site } = {}) {
  let default_value, fp, icons, label, placeholder, sides;
  let output = '';
  fp = site.data?.flight_planner_copy?.[page.lang];
  icons = site.tool_icon_path;
  output += `<div class="fp" data-flight-planner data-icon-url="${escapeHtml(icons)}">
  <script type="application/json" data-fp-copy>${JSON.stringify(fp?.ui ?? null) ?? ''}</script>
  <script type="application/ld+json">{"@context":"https://schema.org","@type":"WebApplication","applicationCategory":"TravelApplication","operatingSystem":"Any","name":${JSON.stringify(fp?.title ?? null) ?? ''},"inLanguage":${JSON.stringify(page.lang ?? null) ?? ''},"url":${JSON.stringify(new URL(page.url ?? '', site.url).href) ?? ''},"description":${JSON.stringify(page.description ?? null) ?? ''},"offers":{"@type":"Offer","price":0,"priceCurrency":"USD"}}</script>
  <section class="fp-atlas" aria-labelledby="fp-title">
    <div class="fp-stage" data-fp-stage aria-hidden="true"></div>
    <img class="fp-poster" data-fp-poster src="/tools/flight-planner/earth.webp" alt="" width="2048" height="1024" fetchpriority="high">
    <div class="fp-shell fp-atlas-layout">
      <header class="fp-heading">
        <p><svg aria-hidden="true"><use href="${icons ?? ''}#compass"></use></svg>${fp?.map ?? ''}</p>
        <h1 id="fp-title">${fp?.title ?? ''}</h1>
        <span class="fp-airport-count" hidden><b data-fp-count></b> ${fp?.airports ?? ''}</span>
        <p class="fp-map-status" data-fp-map-status role="status" tabindex="-1"></p>
      </header>
      <button type="button" class="fp-load-map" data-fp-load-map hidden><svg aria-hidden="true"><use href="${icons ?? ''}#compass"></use></svg>${fp?.load_map ?? ''}</button>
      <div class="fp-globe-actions" data-fp-map-controls hidden>
        <button type="button" data-fp-zoom="1" aria-label="${fp?.zoom_in ?? ''}" title="${fp?.zoom_in ?? ''}"><svg aria-hidden="true"><use href="${icons ?? ''}#plus"></use></svg></button>
        <button type="button" data-fp-zoom="-1" aria-label="${fp?.zoom_out ?? ''}" title="${fp?.zoom_out ?? ''}"><svg aria-hidden="true"><use href="${icons ?? ''}#minus"></use></svg></button>
        <button type="button" data-fp-fit aria-label="${fp?.fit ?? ''}" title="${fp?.fit ?? ''}"><svg aria-hidden="true"><use href="${icons ?? ''}#focus"></use></svg></button>
      </div>
      <div class="fp-map-endpoints" data-fp-map-controls hidden>
        <button type="button" data-fp-pick="from" aria-pressed="true" title="${fp?.from_pick ?? ''}" aria-label="${fp?.from_pick ?? ''}"><i class="fp-dot fp-dot--from" aria-hidden="true"></i>${fp?.origin ?? ''}</button>
        <button type="button" data-fp-pick="to" aria-pressed="false" title="${fp?.to_pick ?? ''}" aria-label="${fp?.to_pick ?? ''}"><i class="fp-dot fp-dot--to" aria-hidden="true"></i>${fp?.destination ?? ''}</button>
      </div>
      <div class="fp-atlas-route" aria-hidden="true">
        <span><i class="fp-dot fp-dot--from"></i><b data-fp-map-route="from">${fp?.nkg ?? ''}</b></span>
        <svg><use href="${icons ?? ''}#plane"></use></svg>
        <span><i class="fp-dot fp-dot--to"></i><b data-fp-map-route="to">${fp?.nyc ?? ''}</b></span>
      </div>
    </div>
  </section>

  <div class="fp-search-band">
    <form class="fp-shell fp-search" data-fp-form novalidate>
      <fieldset data-fp-fieldset disabled>
        <legend class="kt-visually-hidden">${fp?.trip ?? ''}</legend>
        <div class="fp-trip" role="group" aria-label="${fp?.trip ?? ''}">
          <label><input type="radio" name="trip" value="one" checked><span>${fp?.one_way ?? ''}</span></label>
          <label><input type="radio" name="trip" value="round"><span>${fp?.round_trip ?? ''}</span></label>
        </div>
        <div class="fp-input-row">`;
  sides = 'from,to'.split(',').filter(Boolean);
  const items1 = entriesOf(sides);
  for (const side of items1) {
    if (side === 'from') {
      label = fp?.origin;
      placeholder = fp?.origin_placeholder;
      default_value = fp?.nkg;
    } else {
      label = fp?.destination;
      placeholder = fp?.destination_placeholder;
      default_value = fp?.nyc;
    }
    output += `${
      side === 'to'
        ? `
          <button type="button" class="kt-button fp-swap" data-fp-swap aria-label="${fp?.swap ?? ''}" title="${fp?.swap ?? ''}"><svg aria-hidden="true"><use href="${icons ?? ''}#arrow-left-right"></use></svg></button>`
        : ''
    }
          <div class="fp-place" data-fp-place="${side ?? ''}">
            <label class="kt-label" for="fp-${side ?? ''}">${label ?? ''}</label>
            <div class="fp-place-field"><i class="fp-dot fp-dot--${side ?? ''}" aria-hidden="true"></i>
              <input class="kt-field" id="fp-${side ?? ''}" type="text" role="combobox" aria-autocomplete="list" aria-controls="fp-${side ?? ''}-options" aria-expanded="false" placeholder="${placeholder ?? ''}" value="${default_value ?? ''}" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="100">
            </div>
            <ul class="fp-options" role="listbox" id="fp-${side ?? ''}-options" aria-label="${label ?? ''}" hidden></ul>
          </div>`;
  }
  output += `
          <div class="fp-dates" data-fp-dates>
            <div>
              <label class="kt-label" for="fp-depart">${fp?.depart ?? ''}</label>
              <input class="kt-field" id="fp-depart" type="date" name="depart" lang="${escapeHtml(page.lang)}" aria-describedby="fp-date-hint" required>
            </div>
            <div data-fp-return hidden>
              <label class="kt-label" for="fp-return">${fp?.return ?? ''}</label>
              <input class="kt-field" id="fp-return" type="date" name="returnDate" lang="${escapeHtml(page.lang)}" aria-describedby="fp-date-hint" required disabled>
            </div>
          </div>
          <button type="submit" class="kt-button kt-button--primary fp-submit"><svg aria-hidden="true"><use href="${icons ?? ''}#search"></use></svg>${fp?.search ?? ''}</button>
        </div>
        <p class="fp-date-hint" id="fp-date-hint">${fp?.date_hint ?? ''} <span data-fp-readable-dates></span></p>
        <div class="fp-preferences">
          <label>${fp?.radius ?? ''} <select name="radius" class="kt-field"><option value="0">${fp?.exact_only ?? ''}</option><option value="100">100 km</option><option value="200" selected>200 km</option><option value="350">350 km</option></select></label>
          <label>${fp?.travelers ?? ''} <select name="adults" class="kt-field">`;
  const items2 = entriesOf([1, 2, 3, 4, 5, 6]);
  for (const count of items2) {
    output += `<option>${count ?? ''}</option>`;
  }
  output += `</select></label>
          <label>${fp?.currency ?? ''} <select name="currency" class="kt-field"><option>${page.lang === 'zh-CN' ? `CNY` : `USD`}</option></select></label>
          <label class="fp-check"><input type="checkbox" name="nonstop">${fp?.nonstop ?? ''}</label>
        </div>
      </fieldset>
      <p class="fp-message" role="status" data-fp-message>${fp?.unavailable ?? ''}</p>
      <div class="fp-fallback" data-fp-fallback>
        <a href="${page.url ?? ''}">${fp?.retry ?? ''}</a>
        <a href="https://www.skyscanner.com/">${fp?.direct_search ?? ''}</a>
      </div>
    </form>
    <div class="fp-shell">${renderToolGuideHtml({
      page,
      site,
    })}</div>
  </div>

  <section class="fp-results fp-shell" data-fp-results hidden aria-labelledby="fp-results-heading">
    <header class="fp-result-head">
      <div><h2 id="fp-results-heading" tabindex="-1">${fp?.results ?? ''}</h2><p data-fp-summary></p></div>
      <p class="fp-result-dates" data-fp-result-dates></p>
    </header>
    <p class="fp-stale" data-fp-stale hidden>${fp?.stale_results ?? ''}</p>
    <div class="fp-tabs" role="tablist" aria-label="${fp?.results ?? ''}">
      <button id="fp-tab-exact" type="button" role="tab" aria-selected="true" aria-controls="fp-panel-exact" data-fp-tab="exact"><svg aria-hidden="true"><use href="${icons ?? ''}#focus"></use></svg>${fp?.exact ?? ''} <b data-fp-total="exact"></b></button>
      <button id="fp-tab-nearby" type="button" role="tab" tabindex="-1" aria-selected="false" aria-controls="fp-panel-nearby" data-fp-tab="nearby"><svg aria-hidden="true"><use href="${icons ?? ''}#compass"></use></svg>${fp?.nearby ?? ''} <b data-fp-total="nearby"></b></button>
    </div>
    <div id="fp-panel-exact" data-fp-panel="exact" role="tabpanel" aria-labelledby="fp-tab-exact" tabindex="0"></div>
    <div id="fp-panel-nearby" data-fp-panel="nearby" role="tabpanel" aria-labelledby="fp-tab-nearby" tabindex="0" hidden></div>
  </section>
  <div class="fp-shell">${projectNotes({ page, site })}</div>
  <footer class="fp-credits fp-shell">
    <span>${fp?.credit_airports ?? ''}: <a href="https://ourairports.com/data/">OurAirports</a></span>
    <span>${fp?.credit_map ?? ''}: <a href="https://www.naturalearthdata.com/">Natural Earth</a></span>
  </footer>
</div>
`;
  return output;
}
