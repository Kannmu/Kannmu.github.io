import { escapeHtml } from '../../lib/format.js';
export default function renderToolExamplesGgufSizeHtml({ page } = {}, props = {}) {
  let example, gib;
  let output = '';
  example = (props.snapshot?.rows ?? []).filter(
    (item) => item?.id === 'qwen-qwen2.5-72b-instruct-gguf--qwen2.5-72b-instruct-q4_k_m',
  )?.[0];
  if (example) {
    gib = Number(Number(Number(example?.cells?.total_bytes ?? 0) / Number(1073741824.0)).toFixed(2));
    output += `<section class="ai-radar__method" id="gguf-download-example" aria-labelledby="gguf-example-title">
    ${
      page.lang === 'zh-CN'
        ? `
    <h2 id="gguf-example-title">Qwen2.5-72B 的 Q4_K_M 要下载多大？</h2>
    <p><a href="${escapeHtml(example?.url)}">Qwen2.5-72B-Instruct Q4_K_M</a> 的完整权重为 <strong>${gib ?? ''} GiB，共 ${example?.cells?.files ?? ''} 个分片</strong>。把同一版本的所有编号文件大小相加；视觉投影器在表中另算。</p>
    `
        : `
    <h2 id="gguf-example-title">How big is the Qwen2.5-72B Q4_K_M download?</h2>
    <p><a href="${escapeHtml(example?.url)}">Qwen2.5-72B-Instruct Q4_K_M</a> takes <strong>${gib ?? ''} GiB across ${example?.cells?.files ?? ''} shards</strong> for the complete weights. Add up every numbered file in the same set; vision projectors are listed separately.</p>
    `
    }
  </section>`;
  }
  return output;
}
