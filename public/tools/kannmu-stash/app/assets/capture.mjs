import { normalizePhotoFile } from '../../../shared/local-photo.mjs';
import { sha256Hex } from '../../../shared/sha256.mjs';
import { parseHtmlTable, tableAs } from '../../../shared/table-format.mjs';
import { base64Bytes } from '../../../shared/text-codec.mjs';
import { parseHttpUrl } from '../../../shared/url-tools.mjs';
import { binaryLimit, detectText, isStandaloneSVG, searchIndex, textLimit } from './model.mjs';

const encoder = new TextEncoder();
let sequence = 0;
const nextItem = (createdAt, order) => ({
  id: crypto.randomUUID(), instance: crypto.randomUUID(), createdAt, lastUsedAt: createdAt, sequence: order,
  asText: false, favorite: false, favoriteOrder: 0, note: '', revision: 0, deletedAt: null, deleteToken: null,
  name: '', mimeType: '', originalText: null, editedText: null, width: null, height: null, thumbnail: null, imageState: null,
  originalTable: null, table: null,
});

export function capturedText(transfer) {
  if (!transfer) return null;
  const text = transfer.getData('text/plain');
  const html = transfer.getData('text/html');
  if (text || /<table[\s>]/i.test(html)) return { text, html };
  const urls = transfer.getData('text/uri-list').split(/\r?\n/).filter(line => line && !line.startsWith('#'));
  if (urls.length && urls.every(line => parseHttpUrl(line))) return { text: urls.join('\n') };
  if (!html) return null;
  if (html.length <= textLimit && isStandaloneSVG(html)) return { text: html };
  const template = document.createElement('template');
  template.innerHTML = html;
  const image = template.content.querySelector('img');
  const source = image?.getAttribute('src');
  if (!source) return null;
  const data = /^data:(image\/[\w.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(source);
  if (data && data[2].length <= binaryLimit * 4 / 3 + 4) {
    try {
      const bytes = base64Bytes(data[2]);
      return { file: new File([bytes], 'pasted-image', { type: data[1] }) };
    } catch { return null; }
  }
  return parseHttpUrl(source) ? { text: source } : null;
}

export async function prepareCapture(input, createdAt = Date.now()) {
  const item = nextItem(createdAt, ++sequence);
  let blob = null, imageFallback = false;
  if (input.file) {
    const { file } = input;
    if (file.size > binaryLimit) throw new RangeError('file-limit');
    item.name = file.name.slice(0, 1024);
    item.size = file.size;
    item.originalType = 'file';
    const image = normalizePhotoFile(file);
    blob = image ?? file;
    item.mimeType = blob.type;
    const hash = sha256Hex(await blob.arrayBuffer());
    if (image) {
      try {
        Object.assign(item, await (await import('./image-canvas.mjs')).prepareImage(image));
        item.originalType = 'image';
        if (image.type === 'image/svg+xml') item.svgNormalized = true;
      } catch { imageFallback = true; }
    }
    item.hashKey = `binary:${await hash}`;
  } else {
    let text = String(input.text ?? '').toWellFormed();
    if (text.length > textLimit || (input.html && input.html.length > textLimit * 2)) throw new RangeError('text-limit');
    const htmlTable = input.html && /<table[\s>]/i.test(input.html) ? parseHtmlTable(input.html) : null;
    if (htmlTable && !text) text = tableAs('tsv', htmlTable.rows, htmlTable.headers);
    const bytes = encoder.encode(text);
    if (bytes.length > textLimit) throw new RangeError('text-limit');
    Object.assign(item, detectText(text, htmlTable && { ...htmlTable, format: 'tsv' }));
    if (input.forceText) Object.assign(item, { originalType: 'text', originalTable: null, asText: true });
    item.originalText = text;
    item.size = bytes.length;
    item.hashKey = input.blank ? null : `text:${await sha256Hex(bytes)}`;
  }
  item.searchText = searchIndex(item);
  return { item, blob, imageFallback };
}
