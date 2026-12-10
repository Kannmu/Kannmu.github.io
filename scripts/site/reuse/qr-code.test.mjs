import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { encodeQr, renderQr } from '../../../public/tools/shared/qr-code.mjs';

test('matches independent Model 2 byte-mode and UTF-8 ECI vectors', () => {
  // OpenCV 4.13 QRCodeEncoder, level L, BYTE for ASCII / ECI for Unicode.
  // Digests cover the full row-major matrix (one 0/1 byte per module, no border).
  const prefix = 'https://example.com/?q=';
  const fixtures = [
    ['https://a.test', 1, '2440011b9ef25a7efce6659630e30a90da3ec67637c670ccc4d8fde24d9a18f5'],
    ['中文🚀', 1, '12ef511415c0e584225ce0c2a446231b29d442bed61058f5e131923cdff4010d'],
    [`${prefix}${'a'.repeat(225)}`, 10, 'aea95449087dc0372eedd266ca5dfa4e03fea806d01d24ecaaa108e9e18f8ef7'],
    [`${prefix}${'a'.repeat(1820)}`, 32, '9ceb3ac90b63121b4fa9c23c4fd760239fc91903d0eb0c624c94d5ea4e9f6455'],
    [`${prefix}${'b'.repeat(2929)}`, 40, '708f7ceb519437d500e83059e90713021ebd2bf4e946f7c3ebdb7d47f21764ab'],
  ];
  for (const [text, version, digest] of fixtures) {
    const matrix = encodeQr(text);
    assert.equal(matrix.length, 4 * version + 17);
    assert.equal(createHash('sha256').update(Buffer.from(matrix.flat())).digest('hex'), digest, `version ${version}`);
  }
});

test('uses the smallest version for every standard level L byte capacity', () => {
  const limits = [
    17, 32, 53, 78, 106, 134, 154, 192, 230, 271, 321, 367, 425, 458, 520, 586, 644, 718, 792, 858,
    929, 1003, 1091, 1171, 1273, 1367, 1465, 1528, 1628, 1732, 1840, 1952, 2068, 2188, 2303, 2431,
    2563, 2699, 2809, 2953,
  ];
  for (const [i, limit] of limits.entries()) {
    const matrix = encodeQr('x'.repeat(limit));
    const size = 4 * (i + 1) + 17;
    assert.equal(matrix.length, size);
    assert.ok(matrix.every(row => Array.isArray(row) && row.length === size && row.every(bit => bit === 0 || bit === 1)));
    if (i > 0) assert.equal(encodeQr('x'.repeat(limits[i - 1] + 1)).length, size);
  }
  assert.throws(() => encodeQr('x'.repeat(2954)), RangeError);
});

test('counts UTF-8 bytes and ECI overhead, not JavaScript characters', () => {
  assert.equal(encodeQr('🚀'.repeat(4)).length, 21); // 16 payload bytes + ECI fit version 1.
  assert.equal(encodeQr(`${'🚀'.repeat(4)}x`).length, 25);
  assert.equal(encodeQr(`${'x'.repeat(2948)}🚀`).length, 177);
  assert.throws(() => encodeQr(`${'x'.repeat(2949)}🚀`), RangeError);
  assert.deepEqual(encodeQr('\ud800'), encodeQr('\ufffd')); // TextEncoder's standard replacement.
});

test('is deterministic, accepts empty strings and returns independent rows', () => {
  const matrix = encodeQr('');
  assert.equal(matrix.length, 21);
  const expected = encodeQr('');
  assert.deepEqual(matrix, expected);
  assert.notStrictEqual(matrix[0], matrix[1]);
  matrix[0][0] ^= 1;
  assert.notDeepEqual(matrix, expected);
  assert.deepEqual(encodeQr(''), expected);
  assert.throws(() => encodeQr(null), TypeError);
  assert.throws(() => encodeQr(42), TypeError);
});

test('paints the exact modules with a four-module opaque white quiet zone', () => {
  const text = 'https://a.test';
  const matrix = encodeQr(text);
  for (const [scale, options] of [[3, { scale: 3 }], [6, undefined]]) {
    const size = (matrix.length + 8) * scale;
    const pixels = Array.from({ length: size }, () => Array(size));
    const context = {
      fillRect(x, y, width, height) {
        assert.ok(x >= 0 && y >= 0 && x + width <= size && y + height <= size);
        for (let row = y; row < y + height; row++) pixels[row].fill(this.fillStyle, x, x + width);
      },
    };
    const canvas = { getContext(type) { assert.equal(type, '2d'); return context; } };
    renderQr(canvas, text, options);
    assert.equal(canvas.width, size);
    assert.equal(canvas.height, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const expected = matrix[Math.floor(y / scale) - 4]?.[Math.floor(x / scale) - 4] ? '#000' : '#fff';
        assert.equal(pixels[y][x], expected);
      }
    }
  }
});

test('rejects unsupported rendering inputs without resizing the canvas', () => {
  const canvas = { width: 2, height: 3, getContext: () => null };
  for (const scale of [0, -1, 1.5, Infinity, NaN, '6', 2 ** 32]) {
    assert.throws(() => renderQr(canvas, 'x', { scale }), RangeError);
  }
  assert.throws(() => renderQr(canvas, 'x'.repeat(2954)), RangeError);
  assert.throws(() => renderQr(canvas, 'x'), /2D canvas context/);
  assert.equal(canvas.width, 2);
  assert.equal(canvas.height, 3);
});
