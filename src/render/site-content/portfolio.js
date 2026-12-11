import renderDialogCloseHtml from '../dialog-close.js';
import renderUiIconHtml from '../ui-icon.js';
import { entriesOf, escapeHtml, fallback, sizeOf } from '../../lib/format.js';
export default function renderSiteContentPortfolioHtml({ page, site } = {}) {
  let featured,
    featured_index,
    featured_src,
    featured_thumb,
    media_origin,
    photo_close_label,
    photo_label,
    photo_src,
    photo_thumb,
    photos,
    portfolio_lang;
  let output = '';
  photos = site.data?.portfolio_photos;
  featured = fallback((photos ?? []).filter((item) => item?.id === 'bg-12')?.[0], photos?.[0]);
  featured_index = 0;
  const items1 = entriesOf(photos);
  for (const [index1, photo] of items1.entries()) {
    const loop1 = {
      index0: index1,
      index: index1 + 1,
      first: index1 === 0,
      last: index1 === items1.length - 1,
    };
    if (photo?.id === featured?.id) {
      featured_index = loop1?.index0;
    }
  }
  media_origin = fallback(fallback(site.photography_media_origin, site.baseurl), '');
  portfolio_lang = 'en';
  if (page.lang === 'zh-CN') {
    portfolio_lang = 'zh';
  }
  photo_label = '';
  photo_label += `${portfolio_lang === 'zh' ? `摄影作品` : `Photograph`}`;
  output += `<div class="pf-page" data-media-origin="${escapeHtml(media_origin)}">
  <header class="pf-mast">
    <h1>${portfolio_lang === 'zh' ? `摄影` : `Photography`}</h1>
  </header>

  `;
  if (featured) {
    featured_src = String(media_origin ?? '') + String(featured?.full?.path ?? '');
    featured_thumb = String(media_origin ?? '') + String(featured?.thumb?.path ?? '');
    output += `<figure class="pf-feature" data-pf-feature data-year="${featured?.year ?? ''}">
      <a href="${escapeHtml(featured_src)}" data-pf-photo data-pf-id="${escapeHtml(featured?.id)}" data-pf-index="${featured_index ?? ''}" data-pf-year="${featured?.year ?? ''}" data-full-width="${featured?.full?.width ?? ''}" data-full-height="${featured?.full?.height ?? ''}" data-thumb-path="${escapeHtml(featured?.thumb?.path)}" data-thumb-width="${featured?.thumb?.width ?? ''}" data-thumb-height="${featured?.thumb?.height ?? ''}">
        <img src="${escapeHtml(featured_thumb)}" loading="eager"${
          featured?.thumb?.width < featured?.full?.width
            ? `
             srcset="${escapeHtml(featured_thumb)} ${featured?.thumb?.width ?? ''}w, ${escapeHtml(featured_src)} ${featured?.full?.width ?? ''}w"
             sizes="(max-width: 1400px) 94vw, 1280px"`
            : ''
        }
             alt="${escapeHtml(fallback(featured?.alt?.[portfolio_lang], photo_label))}"
             width="${featured?.full?.width ?? ''}" height="${featured?.full?.height ?? ''}" fetchpriority="high">
      </a>
    </figure>
  `;
  }
  output += `

  <section class="pf-collection" id="sp-pf-photography" aria-labelledby="pf-collection-title">
    <header class="pf-collection__head">
      <h2 id="pf-collection-title">${portfolio_lang === 'zh' ? `图库` : `Gallery`}</h2>
      <div class="pf-collection__tools">
        <p class="pf-count" role="status"><strong data-pf-count>${sizeOf(photos) ?? ''}</strong> ${portfolio_lang === 'zh' ? `张照片` : `photos`}</p>
        <label class="pf-filter" data-pf-filter hidden>
          <select data-pf-year aria-label="${portfolio_lang === 'zh' ? `拍摄年份` : `Capture year`}">
            <option value="all">${portfolio_lang === 'zh' ? `全部年份` : `All years`}</option>
          </select>
        </label>
      </div>
      <p class="pf-live-status" role="status" aria-live="polite" data-pf-status></p>
    </header>

    <ul class="pf-grid" role="list">`;
  const items2 = entriesOf(photos);
  for (const [index2, photo] of items2.entries()) {
    const loop2 = {
      index0: index2,
      index: index2 + 1,
      first: index2 === 0,
      last: index2 === items2.length - 1,
    };
    if (!(photo?.id === featured?.id)) {
      photo_src = String(media_origin ?? '') + String(photo?.full?.path ?? '');
      photo_thumb = String(media_origin ?? '') + String(photo?.thumb?.path ?? '');
      output += `<li class="pf-tile" data-pf-tile data-year="${photo?.year ?? ''}">
            <a href="${escapeHtml(photo_src)}" data-pf-photo data-pf-id="${escapeHtml(photo?.id)}" data-pf-index="${loop2?.index0 ?? ''}" data-pf-year="${photo?.year ?? ''}" data-full-width="${photo?.full?.width ?? ''}" data-full-height="${photo?.full?.height ?? ''}" data-thumb-path="${escapeHtml(photo?.thumb?.path)}" data-thumb-width="${photo?.thumb?.width ?? ''}" data-thumb-height="${photo?.thumb?.height ?? ''}">
              <img src="${escapeHtml(photo_thumb)}" alt="${escapeHtml(fallback(photo?.alt?.[portfolio_lang], photo_label))}"
                   width="${photo?.thumb?.width ?? ''}" height="${photo?.thumb?.height ?? ''}" loading="lazy" decoding="async">
              <span class="pf-tile__number" aria-hidden="true">${Number(loop2?.index0 ?? 0) + Number(1)}</span>
            </a>
          </li>`;
    }
  }
  output += `</ul>
  </section>
</div>

<dialog class="site-dialog pf-lightbox" id="pf-lightbox" aria-label="${portfolio_lang === 'zh' ? `照片查看器` : `Photo viewer`}" data-surface-dismiss>
  <header class="pf-lightbox__top">`;
  photo_close_label = '';
  photo_close_label += `${portfolio_lang === 'zh' ? `关闭照片` : `Close photo`}`;
  output += `${renderDialogCloseHtml(
    {
      site,
    },
    {
      label: photo_close_label,
      autofocus: true,
    },
  )}
    <div class="pf-lightbox__identity">
      <span data-pf-caption aria-live="polite" aria-atomic="true"></span>
      <code data-pf-id-label></code>
      <button class="pf-lightbox__copy" type="button" data-pf-copy disabled title="${portfolio_lang === 'zh' ? `复制照片编号` : `Copy photo ID`}">
        ${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'copy',
          },
        )}<span>${portfolio_lang === 'zh' ? `复制编号` : `Copy ID`}</span>
      </button>
    </div>
  </header>
  <figure class="pf-lightbox__stage">
    <button class="pf-lightbox__step" type="button" data-pf-prev aria-label="${portfolio_lang === 'zh' ? `上一张照片` : `Previous photo`}">${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'arrow-left',
      },
    )}</button>
    <div class="pf-lightbox__media" data-pf-media>
      <img id="pf-lightbox-image" alt="" draggable="false">
      <div class="pf-lightbox__photo-feedback">
        <p data-pf-photo-status role="status"></p>
        <button type="button" data-pf-retry hidden>${portfolio_lang === 'zh' ? `重新加载` : `Retry photo`}</button>
      </div>
    </div>
    <button class="pf-lightbox__step" type="button" data-pf-next aria-label="${portfolio_lang === 'zh' ? `下一张照片` : `Next photo`}">${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'arrow-left',
      },
    )}</button>
  </figure>
  <footer class="pf-lightbox__bottom">
    <span class="pf-lightbox__copy-status" role="status" aria-live="polite" data-pf-copy-status></span>
    <input class="pf-lightbox__copy-field" data-pf-copy-field readonly hidden aria-label="${portfolio_lang === 'zh' ? `照片编号` : `Photo ID`}">
    <div class="pf-lightbox__filmstrip" role="group" data-pf-filmstrip aria-label="${portfolio_lang === 'zh' ? `照片缩略图` : `Photo thumbnails`}"></div>
  </footer>
</dialog>

<script data-cfasync="false" type="module" src="/js/site-portfolio.mjs?v=${site.asset_versions?.portfolio_gallery_js ?? ''}"></script>
`;
  return output;
}
