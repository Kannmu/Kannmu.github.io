// Keep native input/button activation and reset after taking a snapshot, so
// the same file (or directory) can be selected again. File validation is local.
export function bindFilePicker(input, onFiles, { triggers = [], signal } = {}) {
  for (const trigger of triggers) trigger.addEventListener('click', () => input.click(), { signal });
  input.addEventListener('change', () => {
    const files = Array.from(input.files);
    input.value = '';
    if (files.length) onFiles(files);
  }, { signal });
}

const isFileDrag = transfer => Array.prototype.includes.call(transfer?.types ?? [], 'Files');

// A local drop target only; the caller owns processing and any document-wide guards.
export function bindFileDrop(zone, onFiles, { activeValue = '', dropEffect, signal } = {}) {
  if (signal?.aborted) return;
  let depth = 0;
  function reset() {
    depth = 0;
    delete zone.dataset.drag;
  }
  zone.addEventListener('dragenter', event => {
    if (!isFileDrag(event.dataTransfer)) return;
    event.preventDefault();
    if (++depth === 1) zone.dataset.drag = activeValue;
  }, { signal });
  zone.addEventListener('dragover', event => {
    if (!isFileDrag(event.dataTransfer)) return;
    event.preventDefault();
    if (dropEffect) event.dataTransfer.dropEffect = dropEffect;
  }, { signal });
  zone.addEventListener('dragleave', () => {
    if (depth && --depth === 0) reset();
  }, { signal });
  zone.addEventListener('drop', event => {
    const transfer = event.dataTransfer;
    if (depth) reset();
    // FileList is only readable during drop, and the reported types may be empty.
    if (!transfer?.files?.length && !isFileDrag(transfer)) return;
    event.preventDefault();
    if (transfer.files?.length) onFiles(Array.from(transfer.files));
  }, { signal });
  signal?.addEventListener('abort', reset, { once: true });
}
