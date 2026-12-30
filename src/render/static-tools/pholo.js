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
          <li><strong>Text:</strong> Use spaces and line breaks to arrange your words. Change <strong>Font size</strong> in Adjust.</li>
          <li><strong>Polygon:</strong> Drag the dots to rearrange photos as you reshape the collage. Use + and − to add or remove a dot.</li>
          <li><strong>Fill detail:</strong> In Text or Polygon, go lower for fewer, larger photos or higher for a closer outline. Turn on <strong>Reuse photos</strong> to fill more of the shape.</li>
          <li><strong>Background:</strong> Keep it transparent, pick a color or texture, or choose an image. Background images fit without cropping.</li>
          <li><strong>Photo size:</strong> Use the three dots on a photo and choose <strong>Bigger</strong> to give it more room. The same menu can remove the photo.</li>
          <li><strong>Size uniformity:</strong> Turn it up to give photos more equal space, or down to fill more of the frame.</li>
          <li><strong>Search depth:</strong> Turn it up to try more layouts. It can take longer, but won’t make the saved image sharper.</li>
          <li><strong>Separation:</strong> Adjust the space between photos.</li>
          <li><strong>Layout</strong> sets the photo order. <strong>Frame</strong> sets the rectangle’s shape. For Text or Polygon, use <strong>Canvas size</strong> to enter your own width and height.</li>
          <li><strong>Resolution:</strong> Choose Original or a fixed size. Percentages scale the original size, or the canvas size when you set your own. For a large canvas, download as PNG or SVG.</li>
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
          <li><strong>文字：</strong>用空格和换行摆放文字，在「调整」里修改<strong>字号</strong>。</li>
          <li><strong>多边形：</strong>拖动圆点时，照片会随轮廓重新排列。用 + 和 − 增减顶点。</li>
          <li><strong>填充精细度：</strong>文字和多边形都能调。档位越低，照片越大越少；档位越高，小图越多，轮廓越细。打开「重复用图」可以填得更满。</li>
          <li><strong>背景：</strong>默认透明，也可选纯色、纹理或自己的图片。背景图不会被裁切。</li>
          <li><strong>照片大小：</strong>点照片上的三个点，选<strong>大一点</strong>，排版时就会优先给它留更多空间。也可以在这里移除照片。</li>
          <li><strong>尺寸均一度：</strong>调高，让每张照片占的地方差不多大；调低，让照片尽量填满画布。</li>
          <li><strong>搜索深度：</strong>调高会多试几种摆法，可能要多等一会儿，但不会让图片更清晰。</li>
          <li><strong>间距：</strong>调整照片之间的空隙。</li>
          <li><strong>排版方式</strong>决定照片顺序，<strong>画幅</strong>决定矩形外框。文字和多边形可在<strong>画布尺寸</strong>里自定义宽高。</li>
          <li><strong>分辨率：</strong>可选原始尺寸或固定档位。百分比按原始尺寸缩放，设置了自定义宽高时则按画布尺寸缩放。大画布可下载为 PNG 或 SVG。</li>
        </ul>
      </div>
    </details>
    <nav aria-label="PhoLo 相关链接"><a href="#app">返回工作区</a><a href="/zh/tools/">全部工具</a></nav>
  </div>
</section>
`;
}
