import { downloadFile } from '../../tools/shared/runtime.js';

const denied = error => error?.name === 'SecurityError' || error?.name === 'NotAllowedError';
const safeFilename = name => typeof name === 'string' && name.endsWith('.png') &&
  /^[a-z0-9][a-z0-9_-]{0,95}\.png$/.test(name) && !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])\./.test(name);

async function chooseFolder(view) {
  try {
    if (typeof view?.showDirectoryPicker === 'function') return await view.showDirectoryPicker({ mode: 'readwrite' });
  } catch (error) {
    // AbortError includes closing the picker. It must not turn into a download.
    if (!denied(error)) throw error;
  }
  return null;
}

async function isMissing(getHandle) {
  try { await getHandle(); }
  catch (error) {
    if (error?.name === 'NotFoundError') return true;
    if (error?.name !== 'TypeMismatchError') throw error;
  }
  return false;
}

async function makeFolder(parent, stem, signal) {
  // The API has no exclusive-create flag: use a random suffix and skip any existing entry.
  for (let attempt = 0; attempt < 8; attempt++) {
    signal.throwIfAborted();
    const token = [...crypto.getRandomValues(new Uint32Array(2))].map(word => word.toString(36)).join('-');
    const name = `${stem}-${token}`;
    if (!await isMissing(() => parent.getDirectoryHandle(name))) continue;
    signal.throwIfAborted();
    return parent.getDirectoryHandle(name, { create: true });
  }
  throw new Error('Could not allocate a capture folder');
}

async function saveNewFile(folder, name, blob, signal) {
  signal.throwIfAborted();
  if (!await isMissing(() => folder.getFileHandle(name))) throw new Error('Capture filename already exists');
  signal.throwIfAborted();
  const file = await folder.getFileHandle(name, { create: true });
  signal.throwIfAborted();
  const writable = await file.createWritable();
  try {
    signal.throwIfAborted();
    await writable.write(blob);
    signal.throwIfAborted();
    await writable.close();
  } catch (error) {
    try { await writable.abort(); } catch { /* The stream may have already closed. */ }
    throw error;
  }
}

/** Bind the Debug capture controls; capture awaits each onFrame and returns the manifest. */
export function installCaptureUi(root, copy, capture, { getPose, signal } = {}) {
  const save = root.querySelector('#debug-capture');
  const cancel = root.querySelector('#capture-cancel');
  const progress = root.querySelector('#capture-progress');
  const status = root.querySelector('#capture-status');
  if (!save || !cancel || !progress || !status || signal?.aborted) return;

  const doc = root.ownerDocument;
  const view = doc.defaultView;
  let current;

  function announce(key) {
    if (signal?.aborted) return;
    const message = copy[key];
    if (status.textContent !== message) status.textContent = message;
  }

  function showProgress(key, done, total) {
    if (Number.isFinite(done) && Number.isFinite(total) && total > 0) {
      progress.max = total;
      progress.value = Math.max(0, Math.min(done, total));
    } else {
      progress.removeAttribute('value');
    }
    announce(key);
  }

  cancel.addEventListener('click', () => {
    if (!current || current.signal.aborted) return;
    cancel.setAttribute('aria-disabled', 'true');
    showProgress('cancelling');
    current.abort();
  }, { signal });

  save.addEventListener('click', async () => {
    if (current) return;
    const controller = current = new AbortController();
    const captureSignal = signal ? AbortSignal.any([controller.signal, signal]) : controller.signal;
    const stem = `infinite-castle-${new Date().toISOString().replaceAll(/[:.]/g, '-')}`;
    const names = new Set(), entries = [];
    let folder, wroteFrame = false;

    save.setAttribute('aria-disabled', 'true');
    cancel.hidden = progress.hidden = false;
    try {
      const options = { signal: captureSignal };
      if (getPose) options.pose = getPose();
      captureSignal.throwIfAborted();
      if (typeof view?.showDirectoryPicker === 'function') showProgress('picking');
      // Make the picker call before the click's first await so it receives user activation.
      let parent = await chooseFolder(view);
      captureSignal.throwIfAborted();
      showProgress('stream');
      const manifest = await capture(options, async ({ filename }, blob) => {
        captureSignal.throwIfAborted();
        if (!safeFilename(filename) || names.has(filename) || !(blob instanceof Blob) || blob.type !== 'image/png' || !blob.size) {
          throw new Error('Invalid capture frame');
        }
        names.add(filename);
        if (parent) {
          try {
            folder ??= await makeFolder(parent, stem, captureSignal);
            await saveNewFile(folder, filename, blob, captureSignal);
            wroteFrame = true;
            return;
          } catch (error) {
            captureSignal.throwIfAborted();
            // Before the first completed write, ZIP fallback still has every frame.
            if (wroteFrame || !denied(error)) throw error;
            parent = null;
          }
        }
        entries.push({ name: filename, blob });
      }, ({ phase, done, total }) => {
        if (!captureSignal.aborted && (phase === 'stream' || phase === 'light' || phase === 'frames')) {
          showProgress(phase, done, total);
        }
      });
      captureSignal.throwIfAborted();
      if (!names.size || !manifest || typeof manifest !== 'object') throw new Error('Missing capture output');
      const manifestName = 'manifest.json';
      const manifestBlob = new Blob([`${JSON.stringify(manifest, null, 2)}\n`], { type: 'application/json' });
      if (parent) {
        showProgress('finishing');
        await saveNewFile(folder, manifestName, manifestBlob, captureSignal);
        announce('saved');
      } else {
        showProgress('packing');
        const { zipStored } = await import('../../tools/shared/zip-store.mjs');
        entries.push({ name: manifestName, blob: manifestBlob });
        const zip = await zipStored((function* () {
          for (const entry of entries) {
            captureSignal.throwIfAborted();
            yield entry;
          }
        })());
        captureSignal.throwIfAborted();
        downloadFile(zip, `${stem}.zip`);
        announce(folder ? 'downloadPartial' : 'download');
      }
    } catch (error) {
      const cancelled = captureSignal.aborted || error?.name === 'AbortError';
      if (cancelled) announce(folder ? 'cancelledPartial' : 'cancelled');
      else announce(folder ? 'failedPartial' : 'failed');
    } finally {
      const returnFocus = doc.activeElement === cancel;
      cancel.hidden = progress.hidden = true;
      cancel.removeAttribute('aria-disabled');
      save.removeAttribute('aria-disabled');
      current = undefined;
      if (returnFocus && !signal?.aborted) save.focus();
    }
  }, { signal });
}
