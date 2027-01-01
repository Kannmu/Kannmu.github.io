import { projectNotes } from '../../lib/project-notes.js';
import renderToolGuideHtml from '../tool-guide.js';
import renderUiIconHtml from '../ui-icon.js';
export default function renderStaticToolsPholoHtml({ page, site } = {}) {
  return `<section class="tool-editorial tool-editorial--pholo">
  ${renderToolGuideHtml(
    {
      page,
      site,
    },
    {
      tool_id: 'pholo',
      anchor: 'tool-notes',
    },
  )}
  ${projectNotes({ page, site })}
  <div data-tool-lang="en" lang="en">
    <details class="tool-guide">
      <summary>${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'list-tree',
        },
      )}<span>Layout and export settings</span>${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'chevron-down',
          class: 'tool-guide-chevron',
        },
      )}</summary>
      <div class="tool-guide-body">
        <ul>
          <li><strong>Text:</strong> Use spaces and line breaks in <strong>Canvas text</strong> to place the words. Change <strong>Font size</strong> under Adjust to change their size.</li>
          <li><strong>Polygon:</strong> Drag the dots to change the outline. The photos move as the outline changes. Use + and − to add or remove a vertex.</li>
          <li><strong>Fill detail:</strong> In Text or Polygon, lower this setting for fewer, larger photos. Raise it to follow the outline more closely. Turn on <strong>Reuse photos</strong> if you want to cover more of the shape with the photos you’ve added.</li>
          <li><strong>Background:</strong> Leave it transparent or choose a color, a texture or an image. A background image keeps its full view.</li>
          <li><strong>Photo size:</strong> Open the menu on a photo and choose <strong>Bigger</strong> to give it more room in Auto or Keep photo order. The same menu lets you remove the photo.</li>
          <li><strong>Size uniformity:</strong> Raise it to give the photos more nearly equal amounts of space. Lower it if you want the layout to cover more of the frame.</li>
          <li><strong>Search depth:</strong> Raise it to give PhoLo more layouts to try. The preview may take longer, and this setting leaves the export resolution unchanged.</li>
          <li><strong>Separation:</strong> Change the gap between photos. A fixed rectangle may use a smaller gap to fit the photos. If Text or Polygon leaves out some photos, try reducing <strong>Spacing</strong>.</li>
          <li><strong>Layout</strong> controls how the photos are ordered in Rectangle. <strong>Frame</strong> sets the outer shape. In Text or Polygon, choose Custom under <strong>Canvas size</strong> to set the width and height.</li>
          <li><strong>Resolution:</strong> Choose Original or a fixed size when available. Percentage options scale the original dimensions, or the canvas dimensions if you set your own. At large sizes, choose PNG or SVG under Format.</li>
        </ul>
      </div>
    </details>
    <nav aria-label="PhoLo links"><a href="#app">Back to the workspace</a><a href="/tools/">All tools</a></nav>
  </div>
  <div data-tool-lang="zh-CN" lang="zh-CN">
    <details class="tool-guide">
      <summary>${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'list-tree',
        },
      )}<span>排版和导出设置</span>${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'chevron-down',
          class: 'tool-guide-chevron',
        },
      )}</summary>
      <div class="tool-guide-body">
        <ul>
          <li><strong>文字：</strong>在「画布文字」里用空格和换行摆放文字，再到「调整」里改<strong>字号</strong>。</li>
          <li><strong>多边形：</strong>拖动圆点可以改变轮廓，照片会随轮廓重新排列。点 + 或 − 可以增减顶点。</li>
          <li><strong>填充精细度：</strong>在文字或多边形模式下调低这一项，会用较少、较大的照片。调高可以让照片排得更贴合轮廓。想用手边这些照片多填一些地方，可以打开「重复用图」。</li>
          <li><strong>背景：</strong>可以保留默认的透明背景，也可以选纯色、纹理或自己的图片。背景图会完整显示。</li>
          <li><strong>照片大小：</strong>打开照片的菜单，选<strong>大一点</strong>，在「自动」或「按顺序排」时就会给这张照片留更多空间。也可以从这个菜单移除照片。</li>
          <li><strong>尺寸均一度：</strong>调高后，每张照片占的地方会更接近。如果想让照片尽量铺满画幅，可以把这一项调低。</li>
          <li><strong>搜索深度：</strong>调高后，PhoLo 会多试几种摆法，预览可能要多等一会儿。这一项不会改变导出的分辨率。</li>
          <li><strong>间距：</strong>用来调照片之间的距离。矩形的固定画幅放不下时，排版可能会用更小的间距。在文字或多边形里有照片排不进去时，可以试着调小「间距」。</li>
          <li><strong>排版方式</strong>控制矩形排版中的照片顺序，<strong>画幅</strong>决定外框的形状。文字和多边形可在<strong>画布尺寸</strong>里选「自定义」，再填宽和高。</li>
          <li><strong>分辨率：</strong>可选「原始」或可用的固定档位。百分比按原始尺寸缩放；设置了自定义宽高时，则按画布尺寸缩放。尺寸较大时，可以在「格式」里选 PNG 或 SVG。</li>
        </ul>
      </div>
    </details>
    <nav aria-label="PhoLo 相关链接"><a href="#app">返回工作区</a><a href="/zh/tools/">全部工具</a></nav>
  </div>
</section>
`;
}
