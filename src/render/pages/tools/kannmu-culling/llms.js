import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsKannmuCullingLlmsTxt({ page, site } = {}) {
  return `# Kannmu Culling | 批量照片评分

Add JPEG, PNG or still WebP photos in batches. The browser can also add a folder where the folder picker is supported. A compact MobileNetV4 model trained on human photo ratings scores the whole frame after it is oriented, without cropping it. Each finished photo appears in the list with a score from 0 to 100, highest first. While scoring runs, you can add more photos, preview finished photos, or use Download CSV to save the scores and issues found so far. Drag a box or tick checkboxes to select photos, then press Delete in the results area or click Remove selected to take them out of the list. The browser does not upload, change, move, or delete the original files.

可以分批添加 JPEG、PNG 或静态 WebP 照片。浏览器支持文件夹选择时，也可以添加文件夹。MobileNetV4 模型用人给照片打的分来训练，给摆正后未经裁切的完整画面打 0 到 100 分。每评完一张，列表就更新一次，分数高的在前。评分时可以继续添加照片、打开已评分照片的预览，或点「下载 CSV」保存已经评出的分数和已发现的问题。用鼠标框选或勾选后，可以在结果区按 Delete 键，或点「删除所选」把照片移出列表。浏览器不会上传、改动、移动或删除原文件。

- [English tool](${new URL('/tools/kannmu-culling/', site.url).href})
- [简体中文工具](${new URL('/tools/kannmu-culling/zh/', site.url).href})
- [Model manifest](${new URL('/tools/kannmu-culling/model.json', site.url).href}): current ONNX filename, SHA-256 digest, 192 px input, padding colour and preprocessing mode.
- [Model and data notices](${new URL('/tools/kannmu-culling/model-license.txt', site.url).href})
- [Inference source](https://github.com/Kannmu/Kannmu.github.io/tree/master/docs/tools/kannmu-culling)
- [Model evaluation and training provenance](${new URL('/tools/kannmu-culling/model-report.json', site.url).href})
- [Frozen independent challenge protocol](${new URL('/tools/kannmu-culling/evaluation-protocol.txt', site.url).href})
- [Related tool: LiveCrop](${new URL('/tools/livecrop/', site.url).href}) changes a photo's framing rather than ranking whole photos.

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'kannmu-culling',
  },
)}

## Browser action: \`kannmu_culling_rank\`

Call through WebMCP on either language page (\`window.toolManager\`, with \`document.modelContext\` as a fallback). This is not a remote MCP endpoint. Inputs \`photos\` (1–12 entries), optional \`offset\` (0–12, default 0), and optional \`limit\` (1–12, default 10). Each entry has a unique ASCII \`id\` (1–80 letters, digits, dots, underscores or hyphens) and \`imageBase64\` (raw padded standard base64, not a data URL). Up to 256 KiB of decoded data per entry and 1,048,576 base64 characters overall. Resize photo copies to fit the agent limit when necessary.

Supported images: JPEG, PNG and still WebP, up to 50 million pixels and 16,384 pixels on either edge. The manual picker accepts up to 32 MiB per photo and does not have the 12-image WebMCP request limit. Native folder selection includes relative paths and subfolders when the browser supports the picker. When an eligible JPEG still covers the scoring image at one eighth of its original width and height, the browser tries scaled decoding if available. Other files use a full decode. The scoring image is 192×192. Previews of scored photos use the original file.

Output \`modelVersion\`, \`requested\`, \`total\` (scored photos), \`offset\`, \`limit\`, \`returned\`, \`nextOffset\` (null when no further page), \`rows\` (\`id\`, one-based \`rank\`, numeric \`score\`), and \`issues\` (\`id\`, \`reason\`, such as \`decode\` or \`size\`). Sort on the unrounded 0–100 score; export scores to two decimal places. Exact ties use input order. To advance a page, pass the same ordered inputs with \`nextOffset\`. No file paths or URLs are opened; the action only processes its own argument bytes and never reads the files chosen by the visitor.
`;
}
