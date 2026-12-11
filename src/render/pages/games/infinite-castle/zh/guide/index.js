import renderInfiniteCastleGuideHtml from '../../../../../infinite-castle-guide.js';
export default function renderPagesGamesInfiniteCastleZhGuideIndexHtml({ page, site } = {}) {
  return `${renderInfiniteCastleGuideHtml({
    page,
    site,
  })}

<h2>调试无限城</h2>
<p>暂停后选择<strong>渲染视图</strong>，或按 <kbd>B</kbd> 向前切换、<kbd>Shift</kbd> + <kbd>B</kbd> 向后切换。选择<strong>正式光照</strong>可恢复原画面。</p>
<p>点击<strong>调试</strong>图标或按 <kbd>G</kbd>。用准星对准目标，点击<strong>采样准星</strong>或按 <kbd>O</kbd>。点击<strong>复制报告</strong>可复制上一次采样的 JSON。</p>
<p>调试面板中的<strong>保存视图</strong>会固定当前视角，每个视图保存一张 PNG，并附可复拍的 <code>manifest.json</code>。支持文件夹访问的浏览器会让你选择保存位置，否则下载 ZIP。</p>
<p>链接中添加 <code>?debug=1</code>，进入后会打开调试面板。可用 <code>?inspect=parts</code> 指定视图；旧链接中的 <code>?inspect=1</code> 仍会选中<strong>材质平涂</strong>。</p>
`;
}
