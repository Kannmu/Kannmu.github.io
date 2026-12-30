import { projectNotes } from '../../lib/project-notes.js';
import renderToolGuideHtml from '../tool-guide.js';
export default function renderStaticToolsSpatialSoundfieldHtml({ app_en, page, site } = {}) {
  return `<section class="soundfield-editorial" aria-label="${page.lang === 'zh-CN' ? `使用指南` : `Tool guide`}">
  ${renderToolGuideHtml({
    page,
    site,
  })}
  ${projectNotes({ page, site })}
  <nav aria-label="${page.lang === 'zh-CN' ? `空间声场链接` : `Spatial Soundfield links`}">
    <a href="${String(app_en ?? '') + 'samples/credits.html'}">${page.lang === 'zh-CN' ? `录音来源` : `Recording credits`}</a>
    ${page.lang === 'zh-CN' ? `<a href="/zh/tools/">全部工具</a>` : `<a href="/tools/">All tools</a>`}
  </nav>
</section>
`;
}
