// Replace this working example with the tool's view and domain logic.
export function mount({ root, report, copyText, downloadFile }) {
  root.innerHTML = `
    <div class="kt-panel">
      <label class="kt-label" for="input-text">文本</label>
      <textarea class="kt-field" id="input-text" rows="7"></textarea>
      <div class="kt-actions">
        <output for="input-text">0 字符</output>
        <button class="kt-button" type="button" data-copy disabled>
          <svg aria-hidden="true"><use href="../shared/icons.svg#copy"></use></svg> 复制
        </button>
        <button class="kt-button" type="button" data-download disabled>
          <svg aria-hidden="true"><use href="../shared/icons.svg#download"></use></svg> 下载
        </button>
      </div>
    </div>`;
  const input = root.querySelector('textarea');
  const output = root.querySelector('output');
  const copy = root.querySelector('[data-copy]');
  const download = root.querySelector('[data-download]');
  input.addEventListener('input', () => {
    output.value = `${Array.from(input.value).length} 字符`;
    copy.disabled = download.disabled = !input.value;
    report('');
  });
  copy.addEventListener('click', async () => {
    try { await copyText(input.value); report('已复制。'); }
    catch { input.focus(); input.select(); report('剪贴板不可用，已选中文本。', 'error'); }
  });
  download.addEventListener('click', () => downloadFile(input.value, 'text.txt'));
}
