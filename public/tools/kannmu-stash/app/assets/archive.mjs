import { zipStored } from '../../../shared/zip-store.mjs';
import { hasZipMember, readZip } from '../../../shared/zip-reader.mjs';
import { sha256Hex } from '../../../shared/sha256.mjs';
import { binaryLimit, downloadName, noteLimit, searchIndex, textLimit, textTypes, types } from './model.mjs';

const maxBytes = 256 * 1024 * 1024;
const maxItems = 20_000;
const zipLimits = { maxBytes, maxEntries: maxItems * 2 + 1, maxFileBytes: binaryLimit };
const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const inheritedFields = ['id', 'originalType', 'name', 'mimeType', 'createdAt', 'lastUsedAt', 'favorite', 'favoriteOrder',
  'note', 'hashKey', 'asText', 'originalTable', 'table', 'imageState', 'width', 'height', 'sequence', 'svgNormalized'];

function baseFor(item) {
  const name = downloadName(item.name || item.originalType);
  const suffix = name.match(/\.[a-z0-9]{1,12}$/i)?.[0] || '';
  const base = suffix ? name.slice(0, -suffix.length) : name;
  return [`${base || 'item'}--${item.id}`, suffix || ({ 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif', 'image/svg+xml': '.svg' }[item.mimeType] ?? '.bin')];
}

export function createBackup(snapshot) {
  if (snapshot.length > maxItems) throw new RangeError('zip-limit');
  const entries = [];
  const items = snapshot.map(({ item, blob }) => {
    const [base, extension] = baseFor(item);
    const text = textTypes.includes(item.originalType);
    const original = `${base}${text ? '.txt' : extension}`;
    const originalBlob = text ? new Blob([item.originalText]) : blob;
    if (!(originalBlob instanceof Blob)) throw new Error('Missing original file');
    entries.push({ name: original, blob: originalBlob });
    let edited;
    if (text && item.editedText !== null) {
      edited = `${base}--edited.txt`;
      entries.push({ name: edited, blob: new Blob([item.editedText]) });
    }
    const record = Object.fromEntries(inheritedFields.map(key => [key, item[key]]));
    return { ...record, original, ...(edited ? { edited } : {}) };
  });
  const manifest = new Blob([JSON.stringify({ format: 'kannmu-stash', schemaVersion: 1, exportedAt: new Date().toISOString(), items }, null, 2)]);
  if (manifest.size > binaryLimit) throw new RangeError('zip-limit');
  return zipStored([{ name: 'manifest.json', blob: manifest }, ...entries], maxBytes);
}

const nonnegative = value => Number.isSafeInteger(value) && value >= 0;
const optionalText = (value, maximum) => typeof value === 'string' && value.length <= maximum;
const boundedTime = value => nonnegative(value) && value <= 8.64e15;
const requireBackup = condition => { if (!condition) throw new Error('Invalid Kannmu Stash backup'); };

function validatedTable(table) {
  if (table == null) return null;
  requireBackup(typeof table.headers === 'boolean' && ['csv', 'tsv', 'markdown', 'json'].includes(table.format) && Array.isArray(table.rows));
  let length = 0;
  const rows = table.rows.map(row => {
    requireBackup(Array.isArray(row));
    return row.map(cell => {
      requireBackup(typeof cell === 'string');
      length += cell.length + 1;
      requireBackup(length <= textLimit);
      return cell;
    });
  });
  return { rows, headers: table.headers, format: table.format };
}

export async function inspectBackup(file) {
  const files = await readZip(file, zipLimits);
  const manifestBytes = files.get('manifest.json');
  if (!manifestBytes) return null;
  const manifest = JSON.parse(decoder.decode(manifestBytes));
  if (manifest?.format !== 'kannmu-stash') return null;
  requireBackup(manifest.schemaVersion === 1 && Array.isArray(manifest.items) && manifest.items.length <= maxItems);
  files.delete('manifest.json');
  const ids = new Set(), hashes = new Set(), entries = [];
  function take(path) {
    requireBackup(typeof path === 'string' && !path.includes('/') && files.has(path));
    const bytes = files.get(path);
    files.delete(path);
    return bytes;
  }
  for (const record of manifest.items) {
    requireBackup(record && typeof record === 'object' && !Array.isArray(record));
    const { id, originalType, createdAt, lastUsedAt, favorite, favoriteOrder, asText, hashKey, width, height } = record;
    requireBackup(typeof id === 'string' && idPattern.test(id) && !ids.has(id) && typeof originalType === 'string' && Object.hasOwn(types, originalType));
    requireBackup(boundedTime(createdAt) && boundedTime(lastUsedAt) && typeof favorite === 'boolean' &&
      nonnegative(favoriteOrder) && favoriteOrder <= 8.64e15 && typeof asText === 'boolean' &&
      optionalText(record.name, 1024) && optionalText(record.mimeType, 255) && optionalText(record.note, noteLimit));
    const text = textTypes.includes(originalType);
    const original = take(record.original);
    if (hashKey === null) requireBackup(originalType === 'text' && original.byteLength === 0);
    else {
      requireBackup(typeof hashKey === 'string' && /^(?:binary|text):[a-f0-9]{64}$/.test(hashKey));
      const actual = `${text ? 'text' : 'binary'}:${await sha256Hex(original)}`;
      requireBackup(hashKey === actual && !hashes.has(hashKey));
      hashes.add(hashKey);
    }
    const edited = record.edited === undefined ? null : take(record.edited);
    requireBackup(text ? original.byteLength <= textLimit && (!edited || edited.byteLength <= textLimit) : !edited && hashKey !== null && !asText);
    const image = originalType === 'image';
    requireBackup(image ? nonnegative(width) && width > 0 && width <= 8192 && nonnegative(height) && height > 0 && height <= 8192 && width * height <= 24_000_000 : width == null && height == null);
    const blob = text ? null : new Blob([original], { type: record.mimeType });
    let thumbnail = null, imageState = null, originalWidth = width, originalHeight = height;
    const svgNormalized = record.svgNormalized === true;
    if (image) {
      const { validateImageState } = await import('./image-state.mjs');
      if (typeof document !== 'undefined') {
        const { openImage, imageThumbnail } = await import('./image-canvas.mjs');
        const lease = openImage(blob, { intrinsicViewBox: !svgNormalized });
        try {
          const source = await lease.ready;
          originalWidth = source.naturalWidth; originalHeight = source.naturalHeight;
          if (record.imageState != null) imageState = validateImageState(record.imageState, originalWidth, originalHeight);
          ({ thumbnail } = imageThumbnail(source, imageState));
        } catch { /* Do not show an unredacted thumbnail or drop existing edits on decode failure. */ }
        finally { lease.close(); }
        if (imageState == null && record.imageState != null) imageState = validateImageState(record.imageState, originalWidth, originalHeight);
      } else if (record.imageState != null) imageState = validateImageState(record.imageState, width, height);
    }
    const item = {
      id, originalType, createdAt, lastUsedAt, favorite, favoriteOrder, asText, width: originalWidth, height: originalHeight, thumbnail, thumbnailCurrent: Boolean(thumbnail), svgNormalized, imageState, hashKey,
      name: record.name, mimeType: record.mimeType, note: record.note, size: original.byteLength,
      originalText: text ? decoder.decode(original) : null, editedText: edited ? decoder.decode(edited) : null,
      originalTable: originalType === 'table' ? validatedTable(record.originalTable) : null,
      table: originalType === 'table' ? validatedTable(record.table) : null,
      sequence: nonnegative(record.sequence) ? record.sequence : 0, deletedAt: null, deleteToken: null, revision: 0,
    };
    item.searchText = searchIndex(item);
    entries.push({ item, blob });
    ids.add(id);
  }
  requireBackup(files.size === 0);
  return entries;
}

// Ordinary archives remain generic files, including formats unsupported by the
// backup reader. The explicit restore picker always reports validation errors.
export const hasStashManifest = blob => hasZipMember(blob, 'manifest.json', zipLimits).catch(() => false);
