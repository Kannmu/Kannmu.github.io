import renderDialogCloseHtml from '../dialog-close.js';
import renderUiIconHtml from '../ui-icon.js';
import { escapeHtml } from '../../lib/format.js';

export default function renderSiteContentPortfolioHtml({ page, site }) {
  const photos = site.data.portfolio_photos;
  const featureIndex = Math.max(0, photos.findIndex(photo => photo.id === 'bg-12'));
  const origin = site.photography_media_origin || site.baseurl || '';
  const portfolio_lang = page.lang === 'zh-CN' ? 'zh' : 'en';
  const label = portfolio_lang === 'zh' ? '摄影作品' : 'Photograph';

  function photoLink({ id, year, alt, full, thumb }, index) {
    const featured = index === featureIndex;
    const src = escapeHtml(origin + thumb.path);
    const href = escapeHtml(origin + full.path);
    const { width, height } = featured ? full : thumb;
    // Grid thumbnails already carry their own URL and dimensions on the image.
    const extra = featured ? ` data-thumb-width="${thumb.width}" data-thumb-height="${thumb.height}"` : '';
    const responsive = featured && thumb.width < full.width
      ? ` srcset="${src} ${thumb.width}w, ${href} ${full.width}w" sizes="(max-width: 1400px) 94vw, 1280px"` : '';
    return `<a href="${href}" data-pf-photo data-pf-id="${escapeHtml(id)}" data-pf-index="${index}" data-pf-year="${year ?? ''}" data-full-width="${full.width}" data-full-height="${full.height}"${extra}>
      <img src="${src}" alt="${escapeHtml(alt?.[portfolio_lang] || label)}" width="${width}" height="${height}"${responsive} ${featured ? 'loading="eager" fetchpriority="high"' : 'loading="lazy" decoding="async"'}>
      ${featured ? '' : `<span class="pf-tile__number" aria-hidden="true">${index + 1}</span>`}
    </a>`;
  }

  const featured = photos[featureIndex];
  let output = `<div class="pf-page" data-media-origin="${escapeHtml(origin)}">
  <header class="pf-mast">
    <h1>${portfolio_lang === 'zh' ? `摄影` : `Photography`}</h1>
  </header>
  ${featured ? `<figure class="pf-feature" data-pf-feature data-year="${featured.year ?? ''}">${photoLink(featured, featureIndex)}</figure>` : ''}

  <section class="pf-collection" id="sp-pf-photography" aria-labelledby="pf-collection-title">
    <header class="pf-collection__head">
      <h2 id="pf-collection-title">${portfolio_lang === 'zh' ? `图库` : `Gallery`}</h2>
      <div class="pf-collection__tools">
        <p class="pf-count" role="status"><strong data-pf-count>${photos.length}</strong> ${portfolio_lang === 'zh' ? `张照片` : `photos`}</p>
        <label class="pf-filter" data-pf-filter hidden>
          <select data-pf-year aria-label="${portfolio_lang === 'zh' ? `拍摄年份` : `Capture year`}">
            <option value="all">${portfolio_lang === 'zh' ? `全部年份` : `All years`}</option>
          </select>
        </label>
      </div>
      <p class="pf-live-status" role="status" aria-live="polite" data-pf-status></p>
    </header>

    <ul class="pf-grid" role="list">`;
  for (const [index, photo] of photos.entries()) {
    if (index !== featureIndex) {
      output += `<li class="pf-tile" data-pf-tile data-year="${photo.year ?? ''}">${photoLink(photo, index)}</li>`;
    }
  }
  output += `</ul>
  </section>
</div>

<dialog class="site-dialog pf-lightbox" id="pf-lightbox" aria-label="${portfolio_lang === 'zh' ? `照片查看器` : `Photo viewer`}" data-surface-dismiss>
  <header class="pf-lightbox__top">`;
  const photo_close_label = portfolio_lang === 'zh' ? '关闭照片' : 'Close photo';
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
