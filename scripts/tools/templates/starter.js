// Replace this working example with the tool's view and domain logic.
export function mount({ root, lang, report, createCopyFeedback, downloadFile, icon }) {
  const zh = lang === 'zh-CN';
  const copyLabel = zh ? '复制' : 'Copy';
  const downloadLabel = zh ? '下载' : 'Download';
  const characters = (count) => zh ? `${count} 字符` : `${count} characters`;
  root.innerHTML = `
    <div class="kt-panel">
      <label class="kt-label" for="input-text">${zh ? '文本' : 'Text'}</label>
      <textarea class="kt-field" id="input-text" rows="7"></textarea>
      <div class="kt-actions">
        <output for="input-text">${characters(0)}</output>
        <button class="kt-button" type="button" data-copy disabled>${copyLabel}</button>
        <button class="kt-button" type="button" data-download disabled>${downloadLabel}</button>
      </div>
      <textarea class="kt-field" data-manual readonly hidden aria-label="${zh ? '手动复制的文本' : 'Text to copy manually'}"></textarea>
    </div>`;
  const input = root.querySelector('textarea');
  const output = root.querySelector('output');
  const copy = root.querySelector('[data-copy]');
  const download = root.querySelector('[data-download]');
  copy.prepend(icon('copy'));
  download.prepend(icon('download'));
  const feedback = createCopyFeedback({
    status: root.ownerDocument.getElementById('tool-status'),
    field: root.querySelector('[data-manual]'),
    copied: zh ? '已复制。' : 'Copied.',
    manual: zh ? '请选择并复制文本。' : 'Select and copy the text.',
  });
  input.addEventListener('input', () => {
    output.value = characters(Array.from(input.value).length);
    copy.disabled = download.disabled = !input.value;
    feedback.reset();
    report('');
  });
  copy.addEventListener('click', () => feedback.copy(input.value));
  download.addEventListener('click', () => downloadFile(input.value, 'text.txt'));
}
