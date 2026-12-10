import assert from 'node:assert/strict';
import { test } from 'node:test';
import { base64Bytes, encodeUtf8Base64, decodeUtf8Base64, formatJsonText } from '../../../public/tools/shared/text-codec.mjs';

test('Base64 round-trips Unicode, BOM, large text, and arbitrary bytes without coercing invalid UTF-8', () => {
  const text = '\uFEFF临时的 note 😀\r\n'.repeat(4096);
  assert.equal(encodeUtf8Base64(text), Buffer.from(text).toString('base64'));
  assert.equal(decodeUtf8Base64(encodeUtf8Base64(text)), text);
  assert.deepEqual(base64Bytes('AP8='), Uint8Array.of(0, 255));
  assert.throws(() => decodeUtf8Base64('/w=='));
  assert.throws(() => base64Bytes('??'));
});

test('pretty-prints, minifies and preserves number lexemes, duplicate keys and string escapes', () => {
  const source = String.raw`{"id": 9007199254740993, "id": -0, "unicode":"\u4e2d\\\"", "array":[{},[],{"x":1e-99} ]}`;
  assert.equal(formatJsonText(source, 0), String.raw`{"id":9007199254740993,"id":-0,"unicode":"\u4e2d\\\"","array":[{},[],{"x":1e-99}]}`);
  assert.match(formatJsonText(source, 4), /\n {4}"array": \[\n {8}\{\},\n {8}\[\]/);
  for (const value of [null, false, true, ['a\t b', {}, [2, 3]], { nested: { p: 'text' }, array: [] }]) {
    assert.equal(formatJsonText(JSON.stringify(value), 2), JSON.stringify(value, null, 2));
  }
  assert.throws(() => formatJsonText('[1,]'), SyntaxError);
  assert.throws(() => formatJsonText('[ [ [ 3 ] ] ]', 4, 12), /text-limit/);
});
