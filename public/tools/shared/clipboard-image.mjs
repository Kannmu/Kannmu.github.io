/** Write a deferred PNG while the initiating gesture still owns clipboard access. */
export async function writeClipboardPNG(render) {
  const clipboard = navigator.clipboard;
  if (!clipboard?.write || !globalThis.ClipboardItem) throw new DOMException('Image clipboard unavailable', 'NotSupportedError');
  let renderError;
  const png = Promise.resolve().then(render).catch(error => { renderError = error; throw error; });
  // Some browsers reject write() without consuming the promised representation.
  void png.catch(() => {});
  try { await clipboard.write([new ClipboardItem({ 'image/png': png })]); }
  catch (error) { throw renderError ?? error; }
}
