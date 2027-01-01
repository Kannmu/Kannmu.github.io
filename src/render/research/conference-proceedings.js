import { entriesOf, escapeHtml } from '../../lib/format.js';
export default function renderResearchConferenceProceedingsHtml({ page, site } = {}) {
  let area_label,
    contents_label,
    proceedings,
    sample_label,
    series_index,
    series_label,
    volume_label,
    volume_record,
    year_label,
    zh;
  let output = '';
  proceedings = site.data?.research?.['conference-proceedings'];
  zh = false;
  if (page.lang === 'zh-CN') {
    zh = true;
  }
  series_label = '';
  series_label += `${zh ? `会议系列` : `Series`}`;
  area_label = '';
  area_label += `${zh ? `研究方向` : `Research area`}`;
  year_label = '';
  year_label += `${zh ? `出版年` : `Publication year`}`;
  volume_label = '';
  volume_label += `${zh ? `论文集` : `Proceedings volume`}`;
  series_index = '';
  series_index += `${zh ? `历届目录` : `Series index`}`;
  contents_label = '';
  contents_label += `${zh ? `目录` : `Contents`}`;
  volume_record = '';
  volume_record += `${zh ? `卷记录` : `Volume record`}`;
  sample_label = '';
  sample_label += `${zh ? `论文样本` : `Example paper`}`;
  output += `<section class="kt-panel" data-proceedings data-snapshot="${escapeHtml('/tools/conference-proceedings/data.json')}" aria-labelledby="proceedings-results-title">
  <dl class="research-kpis">
    <div><dt>${zh ? `论文集卷` : `Volumes`}</dt><dd>${proceedings?.record_count ?? ''}</dd></div>
    <div><dt>${zh ? `会议系列` : `Conference series`}</dt><dd>${proceedings?.series_count ?? ''}</dd></div>
    <div><dt>${area_label ?? ''}</dt><dd>${proceedings?.area_count ?? ''}</dd></div>
    <div><dt>${zh ? `出版年份` : `Publication years`}</dt><dd>${proceedings?.coverage?.first_year ?? ''}–${proceedings?.coverage?.last_year ?? ''}</dd></div>
  </dl>

  <form class="research-controls" data-proceedings-form aria-label="${zh ? `筛选论文集` : `Filter proceedings`}" hidden>
    <label>
      <span class="kt-label">${zh ? `搜索` : `Search`}</span>
      <input class="kt-field" type="search" name="q" maxlength="120" enterkeyhint="search" autocomplete="off" placeholder="${zh ? `如 NeurIPS、SIGCOMM` : `e.g. NeurIPS, SIGCOMM`}">
    </label>
    <label><span class="kt-label">${series_label ?? ''}</span><select class="kt-field" name="series"><option value="">${zh ? `全部系列` : `All series`}</option></select></label>
    <label><span class="kt-label">${year_label ?? ''}</span><select class="kt-field" name="year"><option value="">${zh ? `全部年份` : `All years`}</option></select></label>
    <label><span class="kt-label">${area_label ?? ''}</span><select class="kt-field" name="area"><option value="">${zh ? `全部方向` : `All areas`}</option></select></label>
  </form>
  <div class="kt-actions" data-proceedings-actions hidden>
    <button class="kt-button" type="button" data-reset>
      <svg aria-hidden="true"><use href="${site.tool_icon_path ?? ''}#x"></use></svg>${zh ? `清除筛选` : `Clear filters`}
    </button>
    <button class="kt-button" type="button" data-share>
      <svg aria-hidden="true"><use href="${site.tool_icon_path ?? ''}#copy"></use></svg>${zh ? `复制筛选链接` : `Copy filter link`}
    </button>
    <label class="kt-visually-hidden" for="proceedings-share">${zh ? `筛选链接` : `Filter link`}</label>
    <input id="proceedings-share" class="kt-field" data-share-link readonly hidden>
    <span class="research-fine" data-share-status role="status"></span>
  </div>
  <p class="research-fine" data-proceedings-status role="status" hidden></p>
  <h2 id="proceedings-results-title" class="kt-visually-hidden">${zh ? `论文集索引` : `Proceedings index`}</h2>
  <div class="research-table-wrap" role="region" aria-labelledby="proceedings-results-title" tabindex="0">
    <table class="research-table" aria-describedby="proceedings-method">
      <caption class="research-fine" data-preview-caption>${zh ? `近期样本，每个研究方向列出一卷` : `Recent examples, one volume per research area`}</caption>
      <thead>
        <tr><th scope="col">${series_label ?? ''} / ${year_label ?? ''}</th><th scope="col">${volume_label ?? ''}</th><th scope="col">${zh ? `收录条目` : `Indexed records`}</th></tr>
      </thead>
      <tbody data-proceedings-rows>
        `;
  const items1 = entriesOf(proceedings?.preview);
  for (const record of items1) {
    output += `
          <tr>
            <th scope="row">
              ${escapeHtml(record?.abbr)} · ${record?.year ?? ''}<br>
              <span class="research-fine">${zh ? `${escapeHtml(record?.area_zh)}` : `${escapeHtml(record?.area_en)}`}</span><br>
              <a class="research-fine" href="${escapeHtml(record?.index_url)}">${series_index ?? ''}</a>
            </th>
            <td>
              <strong lang="en">${escapeHtml(record?.title)}</strong><br>
              <a href="${escapeHtml(record?.toc_url)}">${contents_label ?? ''}</a> · <a href="${escapeHtml(record?.volume_url)}">${volume_record ?? ''}</a><br>
              <span class="research-fine">${sample_label ?? ''}: <a href="${escapeHtml(record?.sample_url)}" lang="en">${escapeHtml(record?.sample_title)}</a></span>
            </td>
            <td>${record?.indexed_count ?? ''}</td>
          </tr>
        `;
  }
  output += `
      </tbody>
    </table>
  </div>
  <div class="kt-actions" data-proceedings-more-wrap hidden>
    <button class="kt-button" type="button" data-proceedings-more>
      <svg aria-hidden="true"><use href="${site.tool_icon_path ?? ''}#chevron-down"></use></svg>${zh ? `显示更多卷` : `Show more volumes`}
    </button>
  </div>
  <p class="research-fine" id="proceedings-method">
    ${
      zh
        ? `DBLP 按卷的出版年归档。「收录条目」统计的是 DBLP 归到这一卷、并列在这一卷目录中的记录。同一年里的主卷、附卷和研讨会卷可以分开收录。`
        : `DBLP lists each volume by its year of publication. The Indexed records column counts entries that DBLP links to the volume and lists in its table of contents. Main, companion, and workshop volumes can have separate records in the same year.`
    }
  </p>
  <details class="research-fine">
    <summary>${zh ? `各出版年收录卷数` : `Volume counts by publication year`}</summary>
    <ul>
      `;
  const items2 = entriesOf(proceedings?.coverage?.by_year);
  for (const item of items2) {
    output += `
        <li>${item?.year ?? ''}: ${item?.volume_count ?? ''} ${zh ? `卷` : `volumes`}</li>
      `;
  }
  output += `
    </ul>
  </details>
</section>
`;
  return output;
}
