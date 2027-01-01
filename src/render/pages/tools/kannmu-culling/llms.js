import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsKannmuCullingLlmsTxt({ page, site } = {}) {
  return `# Kannmu Culling | 批量照片评分

Add JPEG, PNG or still WebP photos or folders to one browser photo pool. A compact MobileNetV4 model trained on human photo-appeal ratings scores each whole, oriented frame without cropping. Scores from 0 to 100 appear as photos finish and higher scores move to the top. Add more while scoring, preview completed photos, or download a CSV of the completed scores and issues. Drag a box or tick checkboxes, then press Delete or use Remove selected to remove photos from the pool only. The browser does not upload, change, move, or delete original files.

可以分多次把照片或文件夹加入同一个照片池。模型按真人照片偏好训练，给浏览器读取的完整照片打 0–100 分，每张完成时实时更新排名。评分时也能继续添加、预览已评分的照片、导出已完成的分数和错误，或框选、勾选并移除照片。原图不上传、不改动。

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

Supported images: JPEG, PNG and still WebP, up to 50 million pixels and 16,384 pixels on either edge. The manual picker accepts up to 32 MiB per photo and does not have the 12-image WebMCP request limit. Native folder selection includes relative paths and subfolders when the browser supports the picker. JPEG files at least 8× the scoring edge use the browser's scaled JPEG decode when available; other files fall back to a complete decode. The scoring image is 192×192; the original file is always kept for preview.

Output \`modelVersion\`, \`requested\`, \`total\` (scored photos), \`offset\`, \`limit\`, \`returned\`, \`nextOffset\` (null when no further page), \`rows\` (\`id\`, one-based \`rank\`, numeric \`score\`), and \`issues\` (\`id\`, \`reason\`, such as \`decode\` or \`size\`). Sort on the unrounded 0–100 score; export scores to two decimal places. Exact ties use input order. To advance a page, pass the same ordered inputs with \`nextOffset\`. No file paths or URLs are opened; the action only processes its own argument bytes and never reads the files chosen by the visitor.
`;
}
