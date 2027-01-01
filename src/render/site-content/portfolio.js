import presence from './kuro.js';
import renderDialogCloseHtml from '../dialog-close.js';
import renderUiIconHtml from '../ui-icon.js';
import { escapeHtml } from '../../lib/format.js';

export default function renderSiteContentPortfolioHtml({ page, site }) {
  const photos = site.data.portfolio_photos;
  const origin = site.photography_media_origin || site.baseurl || '';
  const portfolio_lang = page.lang === 'zh-CN' ? 'zh' : 'en';
  const label = portfolio_lang === 'zh' ? '摄影作品' : 'Photograph';

  const zh = portfolio_lang === 'zh';
  const t = (en, cn) => zh ? cn : en;
  const icon = name => renderUiIconHtml({site}, {name});
  const key = (action, symbol, text) =>
    `<button type="button" class="kt-key kt-key--icon" data-${action} title="${text}" aria-label="${text}">${icon(symbol)}</button>`;
  const view = (name, symbol, text) =>
    `<button type="button" class="kt-key" data-view="${name}" aria-pressed="${name==='home'}">${icon(symbol)}${text}</button>`;
  function photoLink({ id, year, alt, full, thumb }, index) {
    return `<a href="${escapeHtml(origin + full.path)}" data-pf-photo data-pf-id="${escapeHtml(id)}" data-pf-index="${index}" data-pf-year="${year ?? ''}" data-full-width="${full.width}" data-full-height="${full.height}">
      <img src="${escapeHtml(origin + thumb.path)}" alt="${escapeHtml(alt?.[portfolio_lang] || label)}" width="${thumb.width}" height="${thumb.height}" loading="lazy" decoding="async">
      <span class="pf-tile__number" aria-hidden="true">${index + 1}</span>
    </a>`;
  }

  let output = `<div class="pf-page" data-media-origin="${escapeHtml(origin)}">
  <section class="pf-room" aria-labelledby="pf-title" data-pf-room>
    <header class="pf-mast">
      <h1 id="pf-title">${t('Photography','摄影')}</h1>
      ${presence('portfolio',zh)}
      <div class="pf-views">
        <div class="kt-keybank" data-room-controls role="group" aria-label="${t('Views','视角')}">
          ${view('home','box',t('Exhibition','全馆'))}
          ${view('archive','table',t('Index','阅览桌'))}
          ${view('zone','camera','Kannmu Zone')}
        </div>
        <a class="kt-key pf-jump" href="#sp-pf-photography">${icon('layout-grid')}${t('Gallery','图库')}</a>
      </div>
    </header>
    <div class="pf-stage">
      <img class="pf-poster" src="/portfolio/gallery/poster.webp?v=${site.asset_versions.portfolio_room}" width="1560" height="975" fetchpriority="high" alt="${t('Photography exhibition with eight frames, a contact sheet table and the Kannmu Zone camera','摄影展馆，设有八幅画框、印样阅览桌及 Kannmu Zone 相机展柜')}">
      <canvas tabindex="0" aria-label="${t('Drag to orbit, pinch or scroll to zoom. Select a frame to change its photo.','拖动旋转，双指或滚轮缩放，点选画框后可换图。')}"></canvas>
      <div class="pf-zoom kt-keybank" data-room-controls>
        ${key('zoom-in','plus',t('Zoom in','放大'))}
        ${key('zoom-out','minus',t('Zoom out','缩小'))}
        ${key('reset','focus',t('Reset view','恢复全景'))}
      </div>
    </div>
    <div class="pf-bar" data-room-controls>
      <div class="kt-keybank">
        <select class="kt-key" data-frame aria-label="${t('Frame','画框')}"></select>
        ${key('prev','arrow-left',t('Previous photograph','上一张作品'))}
        ${key('next','arrow-left',t('Next photograph','下一张作品'))}
        ${key('open','image',t('View full photo','查看大图'))}
      </div>
      <output data-number></output><span data-caption aria-live="polite"></span>
      <span class="pf-help">${t('Drag to rotate · Scroll to zoom · Select a frame','拖动旋转　滚轮缩放　点选画框')}</span>
    </div>
    <p class="pf-live-status" data-room-status role="status"></p>
  </section>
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
    output += `<li class="pf-tile" data-pf-tile data-year="${photo.year ?? ''}" style="--ratio:${photo.thumb.width / photo.thumb.height}">${photoLink(photo, index)}</li>`;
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
      <button type="button" class="pf-lightbox__copy" data-pf-install hidden></button>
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
