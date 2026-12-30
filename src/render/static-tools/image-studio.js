import { projectNotes } from '../../lib/project-notes.js';
export default function renderStaticToolsImageStudioHtml({ page, site } = {}) {
  return `<section class="tool-editorial" id="tool-notes" tabindex="-1">
  ${projectNotes({ page, site })}
  <div data-tool-lang="en" lang="en">
    <nav aria-label="Image Studio links"><a href="#app">Back to Image Studio</a><a href="/tools/">All tools</a><a href="/privacy/">Privacy</a></nav>
  </div>
  <div data-tool-lang="zh-CN" lang="zh-CN">
    <nav aria-label="图片工具链接"><a href="#app">返回图片工作台</a><a href="/zh/tools/">全部工具</a><a href="/zh/privacy/">隐私</a></nav>
  </div>
</section>
`;
}
