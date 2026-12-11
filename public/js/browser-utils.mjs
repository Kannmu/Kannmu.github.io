export async function copyText(text) {
  if (!navigator.clipboard) throw new Error('Clipboard is unavailable');
  await navigator.clipboard.writeText(String(text));
}

export function downloadFile(data, filename, type = 'text/plain;charset=utf-8') {
  const href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const link = Object.assign(document.createElement('a'), { href, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}