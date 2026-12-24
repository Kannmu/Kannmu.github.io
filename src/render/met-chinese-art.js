import { getImage } from 'astro:assets';
import renderLifeDataDatasetHtml from './life-data/dataset.js';
import renderLifeDataRelatedHtml from './life-data/related.js';
import renderLifeDataSourcesHtml from './life-data/sources.js';
import renderToolGuideHtml from './tool-guide.js';
import { entriesOf, escapeHtml, sizeOf } from '../lib/format.js';
export default async function renderMetChineseArtHtml({ page, site } = {}) {
  let copy, item_date, item_medium, item_title, matches, material, met_base, met_lang, period, snapshot, total;
  let output = '';
  snapshot = site.data?.met_chinese_art;
  met_lang = 'en';
  if (page.lang === 'zh-CN') {
    met_lang = 'zh';
  }
  copy = site.data?.met_chinese_art_copy?.[met_lang];
  met_base = '/tools/met-chinese-art/';
  total = String(sizeOf(snapshot?.objects) ?? '') + '';
  output += `<header class="kt-title met-header">
  <p>${escapeHtml(copy?.museum)}</p>
  <h1>${escapeHtml(copy?.heading)}</h1>
</header>
${renderToolGuideHtml({
  page,
  site,
})}

<div class="met-filters" data-met-filters hidden role="group" aria-label="${escapeHtml(copy?.filters)}">
  <div>
    <label class="kt-label" for="met-material">${escapeHtml(copy?.material)}</label>
    <select class="kt-field" id="met-material" data-met-material>
      <option value="">${escapeHtml(copy?.all_materials)}</option>
      `;
  const items1 = entriesOf(snapshot?.materials);
  for (const material of items1) {
    matches = (snapshot?.objects ?? []).filter((item) => item?.material_id === material?.id);
    output += `${sizeOf(matches) > 0 ? `<option value="${escapeHtml(material?.id)}">${escapeHtml(material?.[met_lang])}</option>` : ''}`;
  }
  output += `
    </select>
  </div>
  <div>
    <label class="kt-label" for="met-period">${escapeHtml(copy?.period)}</label>
    <select class="kt-field" id="met-period" data-met-period>
      <option value="">${escapeHtml(copy?.all_periods)}</option>
      `;
  const items2 = entriesOf(snapshot?.periods);
  for (const period of items2) {
    matches = (snapshot?.objects ?? []).filter((item) => item?.period_id === period?.id);
    output += `${sizeOf(matches) > 0 ? `<option value="${escapeHtml(period?.id)}">${escapeHtml(period?.[met_lang])}</option>` : ''}`;
  }
  output += `
    </select>
  </div>
  <button class="kt-button met-reset" type="button" data-met-reset>
    <svg aria-hidden="true"><use href="${site.tool_icon_path ?? ''}#x"></use></svg>${escapeHtml(copy?.reset)}
  </button>
</div>

<section aria-labelledby="met-gallery-heading">
  <div class="met-gallery-head">
    <h2 id="met-gallery-heading">${escapeHtml(copy?.gallery)}</h2>
    <p role="status" data-met-count data-template="${escapeHtml(copy?.count)}">${escapeHtml(String(String(copy?.count ?? '').replaceAll('__shown__', total) ?? '').replaceAll('__total__', total))}</p>
  </div>
  <p class="met-empty" data-met-empty hidden>${escapeHtml(copy?.empty)}</p>
  <div class="met-grid" data-met-gallery>
    `;
  const items3 = entriesOf(snapshot?.objects);
  const previews = import.meta.env.PROD ? await Promise.all(items3.map(async ({ thumbnail }) => {
    const { path, width, height } = thumbnail;
    if (width <= 360) return '';
    const preview = await getImage({ src: { src: met_base + path, width, height, format: 'jpg' },
      width: 360, format: 'webp', quality: 85 });
    return ` srcset="${escapeHtml(preview.src)} 360w, ${escapeHtml(met_base + path)} ${width}w" sizes="(max-width: 500px) 90vw, 320px"`;
  })) : [];
  const periods = new Map((snapshot?.periods ?? []).map(entry => [entry.id, entry]));
  const materials = new Map((snapshot?.materials ?? []).map(entry => [entry.id, entry]));
  for (const [index3, item] of items3.entries()) {
    const loop3 = {
      index0: index3,
      index: index3 + 1,
      first: index3 === 0,
      last: index3 === items3.length - 1,
    };
    period = periods.get(item.period_id);
    material = materials.get(item.material_id);
    item_title = item?.title;
    item_date = item?.object_date;
    item_medium = item?.medium;
    if (met_lang === 'zh') {
      item_title = item?.title_zh;
      item_date = item?.object_date_zh;
      item_medium = item?.medium_zh;
    }
    output += `
    <article class="kt-panel met-card" id="met-object-${item?.object_id ?? ''}" data-met-object="${item?.object_id ?? ''}" data-material="${escapeHtml(item?.material_id)}" data-period="${escapeHtml(item?.period_id)}">
      <div class="met-image">
        <img src="${escapeHtml(String(met_base ?? '') + String(item?.thumbnail?.path ?? ''))}"${previews[index3] ?? ''}
             width="${item?.thumbnail?.width ?? ''}" height="${item?.thumbnail?.height ?? ''}"
             alt="${escapeHtml(item_title)}" decoding="async"${loop3.first ? ` fetchpriority="high"` : loop3?.index > 3 ? ` loading="lazy"` : ''}>
      </div>
      <div class="met-record">
        <p class="met-tags"><span>${escapeHtml(period?.[met_lang])}</span><span>${escapeHtml(material?.[met_lang])}</span></p>
        <h3>${escapeHtml(item_title)}</h3>
        <dl class="met-meta">
          <div><dt>${escapeHtml(copy?.date)}</dt><dd>${escapeHtml(item_date)}</dd></div>
          <div><dt>${escapeHtml(copy?.material)}</dt><dd>${escapeHtml(item_medium)}</dd></div>
          <div><dt>${escapeHtml(copy?.accession)}</dt><dd>${escapeHtml(item?.accession_number)}</dd></div>
          <div><dt>${escapeHtml(copy?.object_id)}</dt><dd>${item?.object_id ?? ''}</dd></div>
        </dl>
        <a class="met-detail" href="${escapeHtml(item?.object_url)}" aria-label="${escapeHtml(copy?.detail)}: ${escapeHtml(item_title)}">${escapeHtml(copy?.detail)} <svg width="16" height="16" aria-hidden="true"><use href="${site.tool_icon_path ?? ''}#arrow-up-right"></use></svg></a>
      </div>
    </article>
    `;
  }
  output += `
  </div>
</section>

<section class="met-method" aria-labelledby="met-method-heading">
  <h2 id="met-method-heading">${escapeHtml(copy?.method)}</h2>
  <p>${escapeHtml(copy?.grouping)}</p>
  <p>${escapeHtml(copy?.coverage)}</p>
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
`;
  return output;
}
