import { pageOf, registerWebMCP, schema } from '../shared/webmcp.mjs';
import { rankPhotos } from './rank.mjs';

const MAX_PHOTOS = 12;
const MAX_BYTES = 256 * 1024;
const MAX_ENCODED = 4 * Math.ceil(MAX_BYTES / 3);
const MAX_REQUEST_CHARACTERS = 1_048_576;
const id = { type: 'string', minLength: 1, maxLength: 80, pattern: '^[A-Za-z0-9_.-]+$' };
const integer = (minimum = 0, maximum = MAX_PHOTOS) => ({ type: 'integer', minimum, maximum });

function decodeBase64(text) {
  if (text.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}(?![\s\S])/u.test(text)) {
    throw new TypeError('Use padded base64 image bytes, not a URL or path.');
  }
  const pad = text.endsWith('==') ? 2 : Number(text.endsWith('='));
  if (text.length / 4 * 3 - pad > MAX_BYTES) throw new RangeError('Images must be at most 256 KiB each.');
  if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(text);
  return Uint8Array.from(atob(text), char => char.charCodeAt(0));
}

export function registerCulling(options) {
  let busy = false;
  return registerWebMCP({
    name: 'kannmu_culling_rank',
    description: 'Score and rank up to 12 explicitly supplied JPEG, PNG or still WebP photos, highest score first. Supply raw padded base64 for each photo (256 KiB decoded each, 1,048,576 base64 characters total); no URLs, local paths or access to the page’s selected files. Output excludes image bytes.',
    inputSchema: schema({
      photos: { type: 'array', minItems: 1, maxItems: MAX_PHOTOS, items: schema({
        id, imageBase64: { type: 'string', minLength: 4, maxLength: MAX_ENCODED },
      }) },
      offset: integer(), limit: integer(1),
    }, ['photos']),
    outputSchema: schema({
      modelVersion: { type: 'string', maxLength: 64 }, requested: integer(1), total: integer(),
      returned: integer(), offset: integer(), limit: integer(1), nextOffset: { type: ['integer', 'null'] },
      rows: { type: 'array', maxItems: MAX_PHOTOS, items: schema({
        id, rank: integer(1), score: { type: 'number', minimum: 0, maximum: 100 },
      }) },
      issues: { type: 'array', maxItems: MAX_PHOTOS, items: schema({
        id, reason: { type: 'string', enum: ['type', 'size', 'animated', 'decode'] },
      }) },
    }),
    async execute({ photos, offset = 0, limit = 10 }, { signal }) {
      if (busy) throw new Error('Another agent ranking is running on this page. Retry once it finishes.');
      busy = true;
      try {
        if (new Set(photos.map(photo => photo.id)).size !== photos.length) throw new TypeError('Photo IDs must be unique.');
        if (photos.reduce((sum, photo) => sum + photo.imageBase64.length, 0) > MAX_REQUEST_CHARACTERS) {
          throw new RangeError('Use fewer or smaller images per request.');
        }
        const entries = photos.map(({ id: photoId, imageBase64 }) => ({ id: photoId, blob: new Blob([decodeBase64(imageBase64)]) }));
        const { version, ranked, issues } = await rankPhotos(entries, { signal });
        signal.throwIfAborted();
        const publicRows = ranked.map(({ id: photoId, score }, index) => ({
          id: photoId, rank: index + 1, score: Number(score.toFixed(2)),
        }));
        return {
          modelVersion: version, requested: entries.length, ...pageOf(publicRows, { limit, offset }),
          issues: issues.map(({ id: photoId, reason }) => ({ id: photoId, reason })),
        };
      } finally { busy = false; }
    },
  }, options);
}
