import guide from './tool-guide.js';
export default function render({page,site}) {
  const zh=page.lang==='zh-CN';
  const t=(en,cn)=>zh?cn:en;
  return `<header class="kt-title"><h1>${page.title}</h1>${guide({page,site})}</header>
    <div class="kuro-work">
      <div class="kuro-stage kr-presence" id="kuro-stage">
        <div class="kr-projection"><div class="kr-face"><img src="/js/kuro/poster.webp" width="320" height="320" alt="Kuro"></div></div>
        <small class="kr-credit">Made with AI <a href="/js/kuro/CHANGES.md" target="_blank" rel="noopener" title="Talking avatar by Steve Darlow, Pocket Avatar">ⓘ</a></small>
      </div>
      <section class="kt-panel kuro-script" aria-labelledby="line-label">
        <div class="kuro-fields">
          <label class="kt-visually-hidden" id="line-label" for="line">${t('What should Kuro say?', '想让 Kuro 说什么？')}</label>
          <select class="kt-field" id="voice" aria-label="${t('Spoken language','朗读语言')}">
            <option value="en">English</option><option value="zh" ${zh?'selected':''}>普通话</option><option value="ja">日本語</option>
          </select>
          <button class="kt-button" id="example">${t('Try an example','换个例句')}</button>
          <output for="line" id="count">0 / 200</output>
        </div>
        <textarea class="kt-field" id="line" rows="5" maxlength="200" placeholder="${t('Type up to 200 characters','最多输入 200 字')}"></textarea>
        <div class="kuro-controls">
          <button class="kt-button kt-button--primary" id="speak">${t('Speak','朗读')}</button>
          <button class="kt-button" id="film">${t('Save WebM','保存 WebM')}</button>
          <button class="kt-button" id="link">${t('Copy link','复制链接')}</button>
        </div>
        <input id="manual" class="kt-field" hidden readonly aria-label="${t('Share link','分享链接')}">
        <p id="report" role="status"></p>
        <p>${t('Local · ~12 MB once. Links include text.', '本机合成，首次约 12 MB。分享链接含原文。')}</p>
      </section>
    </div>`;
}
