import renderLifeDataDatasetHtml from './life-data/dataset.js';
import renderLifeDataRelatedHtml from './life-data/related.js';
import renderLifeDataSourcesHtml from './life-data/sources.js';
import renderToolGuideHtml from './tool-guide.js';
import { entriesOf, escapeHtml, fallback } from '../lib/format.js';
export default function renderChinaPhotoLightHtml({ page, site } = {}) {
  let band_end,
    band_kinds,
    band_start,
    city_samples,
    day,
    hi,
    lo,
    name_key,
    parts,
    photo_date_limits,
    photo_lang,
    sample_city,
    sample_date,
    snapshot,
    solar,
    sunrise_iso,
    sunset_iso,
    text;
  let output = '';
  snapshot = site.data?.china_photo_light;
  photo_lang = fallback(page.lang, 'en');
  text = site.data?.china_photo_light_copy?.[photo_lang];
  name_key = 'en';
  if (photo_lang === 'zh-CN') {
    name_key = 'zh';
  }
  sample_city = snapshot?.cities?.[0];
  sample_date = snapshot?.as_of;
  city_samples = snapshot?.days?.[sample_date];
  solar = city_samples?.[sample_city?.id];
  photo_date_limits = snapshot?.calculation?.civil_date_range;
  sunrise_iso =
    String(String(String(String(sample_date ?? '') + 'T') + String(solar?.sunrise?.time ?? '')) + ':00') +
    String(snapshot?.utc_offset ?? '');
  sunset_iso =
    String(String(String(String(sample_date ?? '') + 'T') + String(solar?.sunset?.time ?? '')) + ':00') +
    String(snapshot?.utc_offset ?? '');
  band_kinds = 'day am-gold pm-gold am-blue pm-blue'.split(' ').filter(Boolean);
  output += `<div class="photo-tool" data-photo data-locale="${name_key ?? ''}" data-example-date="${sample_date ?? ''}">
  <header class="kt-title">
    <p>${text?.eyebrow ?? ''}</p>
    <h1>${escapeHtml(page.title)}</h1>
    ${renderToolGuideHtml({
      page,
      site,
    })}
  </header>

  <form class="photo-form" data-form hidden>
    <div class="photo-controls">
      <div>
        <label class="kt-label" for="photo-city">${text?.city ?? ''}</label>
        <select class="kt-field" id="photo-city" name="city">
          `;
  const items1 = entriesOf(snapshot?.cities);
  for (const city of items1) {
    output += `<option value="${city?.id ?? ''}">${escapeHtml(city?.[name_key])}</option>`;
  }
  output += `
        </select>
      </div>
      <div>
        <label class="kt-label" for="photo-date">${text?.date ?? ''}</label>
        <input class="kt-field" id="photo-date" type="date" name="date" min="${photo_date_limits?.[0] ?? ''}" max="${photo_date_limits?.[1] ?? ''}" value="${sample_date ?? ''}" required>
      </div>
      <div class="photo-actions">
        <button class="kt-button" type="button" data-today>${text?.today ?? ''}</button>
        <button class="kt-button" type="button" data-share><svg aria-hidden="true"><use href="${site.tool_icon_path ?? ''}#copy"></use></svg>${text?.share ?? ''}</button>
      </div>
    </div>
    <p class="kt-status photo-status" data-status role="status"></p>
    <input class="kt-field photo-share-field" type="url" aria-label="${text?.copy?.copy_field ?? ''}" readonly data-share-field hidden>
  </form>

  <section class="kt-panel photo-results" aria-labelledby="photo-location">
    <div class="photo-heading">
      <h2 id="photo-location" aria-live="polite" aria-atomic="true"><span data-val="city">${sample_city?.[name_key] ?? ''}</span><span class="photo-separator" aria-hidden="true"> · </span><time datetime="${sample_date ?? ''}" data-val="plan-date">${sample_date ?? ''}</time></h2>
      <p>${text?.timezone ?? ''}<span data-example> · ${text?.example ?? ''}</span></p>
    </div>

    <dl class="life-facts photo-featured">
      <div class="photo-sunset">
        <dt>${text?.sunset ?? ''}</dt>
        <dd><time datetime="${sunset_iso ?? ''}" data-val="sunset">${solar?.sunset?.time ?? ''}</time></dd>
        <dd class="photo-bearing"><span class="photo-arrow" data-sunset-arrow style="--bearing: ${solar?.sunset?.azimuth_deg ?? ''}deg" aria-hidden="true">↑</span><span data-val="sunset-dir">${solar?.sunset?.azimuth_deg ?? ''}° ${text?.copy?.direction?.[solar?.sunset?.compass] ?? ''}</span></dd>
      </div>
      <div class="photo-window photo-gold">
        <dt>${text?.evening_golden ?? ''}</dt>
        <dd data-val="evening-gold">${(solar?.golden?.evening ?? []).join('–') ?? ''}</dd>
      </div>
      <div class="photo-window photo-blue">
        <dt>${text?.evening_blue ?? ''}</dt>
        <dd data-val="evening-blue">${(solar?.blue?.evening ?? []).join('–') ?? ''}</dd>
      </div>
    </dl>

    <div class="photo-timeline">
      <div class="photo-track" aria-hidden="true">
        `;
  const items2 = entriesOf(band_kinds);
  for (const band of items2) {
    output += `
          `;
    switch (band) {
      case 'day':
        band_start = solar?.sunrise?.time;
        band_end = solar?.sunset?.time;
        break;
      case 'am-gold':
        band_start = solar?.golden?.morning?.[0];
        band_end = solar?.golden?.morning?.[1];
        break;
      case 'pm-gold':
        band_start = solar?.golden?.evening?.[0];
        band_end = solar?.golden?.evening?.[1];
        break;
      case 'am-blue':
        band_start = solar?.blue?.morning?.[0];
        band_end = solar?.blue?.morning?.[1];
        break;
      case 'pm-blue':
        band_start = solar?.blue?.evening?.[0];
        band_end = solar?.blue?.evening?.[1];
    }
    output += `






          `;
    parts = String(band_start ?? '')
      .split(':')
      .filter(Boolean);
    lo =
      Number(Number(Number(Number(parts?.[0] ?? 0) * Number(60)) + Number(parts?.[1] ?? 0)) * Number(100.0)) /
      Number(1440.0);
    output += `
          `;
    parts = String(band_end ?? '')
      .split(':')
      .filter(Boolean);
    hi =
      Number(Number(Number(Number(parts?.[0] ?? 0) * Number(60)) + Number(parts?.[1] ?? 0)) * Number(100.0)) /
      Number(1440.0);
    output += `
          <span class="photo-band" data-band="${band ?? ''}" style="--lo: ${lo ?? ''}%; --hi: ${hi ?? ''}%"></span>
        `;
  }
  output += `
        <span class="photo-cursor" data-cursor hidden></span>
      </div>
      <div class="photo-ticks" aria-hidden="true"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>
      <ul class="photo-legend" role="list">
        <li><span class="photo-swatch" data-swatch="day" aria-hidden="true"></span>${text?.daylight ?? ''}</li>
        <li><span class="photo-swatch" data-swatch="gold" aria-hidden="true"></span>${text?.golden ?? ''}</li>
        <li><span class="photo-swatch" data-swatch="blue" aria-hidden="true"></span>${text?.blue ?? ''}</li>
        <li><span class="photo-swatch" data-swatch="down" aria-hidden="true"></span>${text?.sun_down ?? ''}</li>
      </ul>
    </div>

    <div class="photo-scrub" data-scrub hidden>
      <label class="kt-label" for="photo-time">${text?.azimuth_heading ?? ''}</label>
      <input id="photo-time" type="range" min="0" max="1439" step="1" value="720">
      <div class="photo-scrub-value"><span class="photo-arrow" data-cursor-arrow aria-hidden="true">↑</span><output for="photo-time" data-val="position" aria-live="off"></output></div>
    </div>

    <dl class="life-facts photo-morning">
      <div><dt>${text?.sunrise ?? ''}</dt><dd><time datetime="${sunrise_iso ?? ''}" data-val="sunrise">${solar?.sunrise?.time ?? ''}</time></dd><dd class="photo-rise-dir" data-val="sunrise-dir">${solar?.sunrise?.azimuth_deg ?? ''}° ${text?.copy?.direction?.[solar?.sunrise?.compass] ?? ''}</dd></div>
      <div><dt>${text?.morning_golden ?? ''}</dt><dd data-val="morning-gold">${(solar?.golden?.morning ?? []).join('–') ?? ''}</dd></div>
      <div><dt>${text?.morning_blue ?? ''}</dt><dd data-val="morning-blue">${(solar?.blue?.morning ?? []).join('–') ?? ''}</dd></div>
      <div><dt>${text?.daylight ?? ''}</dt><dd data-val="daylight">${Math.floor(Number(solar?.daylight_minutes ?? 0) / Number(60)) ?? ''} ${text?.copy?.hour_unit ?? ''} ${Number(solar?.daylight_minutes ?? 0) % Number(60)} ${text?.copy?.minute_unit ?? ''}</dd></div>
    </dl>
  </section>

  <section class="photo-section" aria-labelledby="photo-samples">
    <h2 id="photo-samples">${text?.city_samples ?? ''}</h2>
    <p><time datetime="${sample_date ?? ''}">${sample_date ?? ''}</time> · ${text?.sample_scope ?? ''}</p>
    <div class="life-table-wrap photo-table" role="region" aria-labelledby="photo-samples" tabindex="0">
      <table class="life-table">
        <caption class="kt-visually-hidden">${text?.table_caption ?? ''}</caption>
        <thead><tr><th scope="col">${text?.city ?? ''}</th><th scope="col">${text?.sunset ?? ''}</th><th scope="col">${text?.evening_golden ?? ''}</th><th scope="col">${text?.evening_blue ?? ''}</th></tr></thead>
        <tbody>
          `;
  const items3 = entriesOf(snapshot?.cities);
  for (const city of items3) {
    output += `
            `;
    day = city_samples?.[city?.id];
    output += `
            <tr>
              <th scope="row">${escapeHtml(city?.[name_key])}</th>
              <td><time datetime="${sample_date ?? ''}T${day?.sunset?.time ?? ''}:00${snapshot?.utc_offset ?? ''}">${day?.sunset?.time ?? ''}</time><small>${day?.sunset?.azimuth_deg ?? ''}° ${text?.copy?.direction?.[day?.sunset?.compass] ?? ''}</small></td>
              <td>${(day?.golden?.evening ?? []).join('–') ?? ''}</td>
              <td>${(day?.blue?.evening ?? []).join('–') ?? ''}</td>
            </tr>
          `;
  }
  output += `
        </tbody>
      </table>
    </div>
  </section>

  <section class="photo-section photo-method" aria-labelledby="photo-method-heading">
    <h2 id="photo-method-heading">${text?.method ?? ''}</h2>
    <p>${text?.horizon ?? ''}</p>
    <p>${text?.thresholds ?? ''}</p>
    <p>${text?.direction ?? ''}</p>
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
  <script type="application/json" data-copy>{"labels":${String(JSON.stringify(text?.copy ?? null) ?? '').replaceAll('<', '\\u003c') ?? ''},"above":${JSON.stringify(text?.scrub_value ?? null) ?? ''},"below":${JSON.stringify(text?.scrub_below ?? null) ?? ''}}</script>
</div>
`;
  return output;
}
