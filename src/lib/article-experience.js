import { escapeHtml } from './format.js';

// Only audited canonical experiences. Keys omit trailing slash and locale.
const flow = [
  'tools/ai-doi-metadata', 'tools/ai-modality-map', 'tools/ai-model-scout', 'tools/ai-oss',
  'tools/ai-policy-diff', 'tools/ai-prices', 'tools/ai-review-visibility', 'tools/ai-sdk-release-gap',
  'tools/ai-status-recovery', 'tools/ai-wheel-coverage', 'tools/browser-onnx-payload',
  'tools/camera-prices', 'tools/china-holiday-planner', 'tools/china-photo-light', 'tools/china-trip-weather',
  'tools/conference-proceedings', 'tools/deepseek-prices', 'tools/evaluation-dataset-audit',
  'tools/flight-planner', 'tools/gguf-size-planner', 'tools/journal-apc-compare', 'tools/journal-output-trends',
  'tools/livecrop', 'tools/met-chinese-art', 'tools/model-license-trail', 'tools/oa-journal-finder',
  'tools/paper-status-lookup', 'tools/reading-friction', 'tools/rmb-trip-fx', 'tools/seu-charging',
  'tools/text-file-merger', 'tools/web-slop-index', 'games/kannmu-dial', 'games/undercover-pair-lab',
];
// Canvas / viewport-sized shells must not use their own viewport height as a resize input.
const viewport = [
  'tools/calcflow', 'tools/genplant', 'tools/kannmu-skylight',
  'tools/kannmu-vector', 'tools/pholo', 'games/desert-forest', 'games/ladder-moon',
  'games/paint-moon',
];
const sameStorage = new Set([
  'tools/calcflow', 'tools/genplant', 'tools/kannmu-skylight', 'tools/kannmu-vector', 'tools/pholo',
  'games/desert-forest', 'games/kannmu-dial', 'games/ladder-moon', 'games/paint-moon',
]);
const profiles = new Map([...flow.map(key => [key, 'flow']), ...viewport.map(key => [key, 'viewport'])]);

export const experienceMarker = 'data-article-experience';
export const experienceQuery = 'article-embed';

export function experienceProfile(path) {
  const match = /^\/(tools|games)\/([a-z0-9-]+)\/(zh\/)?$/.exec(path ?? '');
  return match && profiles.get(`${match[1]}/${match[2]}`);
}

export function articleExperience(page, site) {
  const url = page.project_page;
  const profile = experienceProfile(url);
  if (!profile) return null;
  const target = site.pages.find(item => item.url === url);
  if (!target || target.lang !== page.lang || !(target.tool_id || target.game_id) || target.layout === 'moved') {
    throw new Error(`Not a localized experience: ${page.url} → ${url}`);
  }
  return { url, profile, title: target.title, lang: page.lang, shared: sameStorage.has(url.split('/').slice(1, 3).join('/')) };
}

export function experienceMarkup({ url, profile, title, lang, shared }) {
  const zh = lang === 'zh-CN';
  const open = zh ? '在正文中体验' : 'Try here';
  const close = zh ? '关闭体验' : 'Close experience';
  const full = zh ? '打开完整页面' : 'Open full page';
  const loading = zh ? '正在载入体验…' : 'Loading experience…';
  const failure = zh ? '无法在正文中载入，请打开完整页面。' : 'Could not load here. Open the full page to continue.';
  const sharedNote = zh ? '与完整页面共用此浏览器中的保存数据。' : 'Uses the same saved browser data as the full page.';
  const fullUrl = zh ? url : `${url}?lang=en`;
  const frameTitle = `${zh ? '体验' : 'Interactive'}: ${title}`;
  return `<figure class="article-experience" data-experience-profile="${profile}" data-tts-skip>
  <figcaption class="article-experience__caption">
    <strong>${escapeHtml(title)}</strong>
    <div class="article-experience__actions">
      <button type="button" class="panel-key" aria-controls="article-experience-slot" aria-expanded="false" data-experience-toggle data-close-text="${close}" hidden>${open}</button>
      <a href="${escapeHtml(fullUrl)}" class="article-experience__link" data-experience-link>${full}</a>
    </div>
    ${shared ? `<small class="article-experience__note">${sharedNote}</small>` : ''}
  </figcaption>
  <div id="article-experience-slot" class="article-experience__slot" data-src="${escapeHtml(`${url}?${experienceQuery}=1`)}" data-title="${escapeHtml(frameTitle)}" hidden></div>
  <div class="article-experience__status" data-experience-status data-loading="${loading}" data-failure="${failure}" role="status" hidden></div>
</figure>`;
}
