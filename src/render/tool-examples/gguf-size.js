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
    <h2 id="gguf-example-title">Qwen2.5-72B-Instruct 的 Q4_K_M 分片</h2>
    <p><a href="${escapeHtml(example?.url)}">Qwen2.5-72B-Instruct Q4_K_M</a> 的完整权重由 <strong>${example?.cells?.files ?? ''} 个分片</strong>组成，合计约 <strong>${gib ?? ''} GiB</strong>。打开链接，可以在统计时使用的提交里找到整组文件。</p>
    `
        : `
    <h2 id="gguf-example-title">Q4_K_M shards for Qwen2.5-72B-Instruct</h2>
    <p>The full set of weights for <a href="${escapeHtml(example?.url)}">Qwen2.5-72B-Instruct Q4_K_M</a> has <strong>${example?.cells?.files ?? ''} shards</strong> and takes about <strong>${gib ?? ''} GiB</strong> on disk. Follow the link to find all the files at the commit used for the calculation.</p>
    `
    }
  </section>`;
  }
  return output;
}
