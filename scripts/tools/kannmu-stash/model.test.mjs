import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBackup, hasStashManifest, inspectBackup } from '../../../public/tools/kannmu-stash/app/assets/archive.mjs';
import { prepareCapture } from '../../../public/tools/kannmu-stash/app/assets/capture.mjs';
import { dateSection, detectText, downloadName, isStandaloneSVG, matchesTerms, searchIndex, searchTerms, sortItems, sourceText } from '../../../public/tools/kannmu-stash/app/assets/model.mjs';
import { readZip } from '../../../public/tools/shared/zip-reader.mjs';
import { zipStored } from '../../../public/tools/shared/zip-store.mjs';

test('recognition does not treat arbitrary schemes, prose, or ragged rows as a specialized type', () => {
  const samples = [
    ['https://example.test/one\nhttps://example.test/two#part', 'url'], ['javascript:alert(1)', 'text'],
    ['Fruit,Count\r\n"Apple, red",4\r\nPear,5', 'table'], ['mixed, prose\nno, consistent, columns', 'text'],
    ['{"id":123}', 'code'], ['```python\nprint(3)\n```', 'code'], ['[1,2,3]', 'code'],
    [' #A9dac9 ', 'color'], ['rgba(120, 55, 37, .36)', 'color'], ['use #adc123 on the title', 'text'],
  ];
  for (const [input, type] of samples) assert.equal(detectText(input).originalType, type, input);
});

test('standalone SVG markup and SVG fenced blocks are detected ahead of HTML code', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 12"><path d="M0 0h24v12H0z"/></svg>';
  assert.equal(isStandaloneSVG(svg), true);
  assert.equal(isStandaloneSVG(`\`\`\`svg\n${svg}\n\`\`\``), true);
  assert.equal(detectText(svg).originalType, 'svg');
  assert.equal(detectText(`<div>${svg}</div>`).originalType, 'code');
  assert.equal(isStandaloneSVG('<svg><script>alert(1)</script>'), false);
});

test('captures preserve raw UTF-8 and distinguish blank manual records from captured text', async () => {
  const input = '\uFEFFThis is a\r\n短いメモ';
  const a = await prepareCapture({ text: input });
  const b = await prepareCapture({ text: input });
  assert.equal(a.item.originalText, input);
  assert.equal(a.item.size, Buffer.byteLength(input));
  assert.equal(a.item.hashKey, b.item.hashKey);
  assert.notEqual(a.item.id, b.item.id);
  assert.equal((await prepareCapture({ text: '', blank: true })).item.hashKey, null);
  const file = new File([Uint8Array.of(1, 2, 3)], 'memo.pdf', { type: 'application/pdf' });
  const binary = await prepareCapture({ file });
  assert.equal(binary.item.originalType, 'file');
  assert.match(binary.item.hashKey, /^binary:[a-f0-9]{64}$/);
  assert.equal(binary.blob, file);
});

test('search covers original, edits, names, and notes; local calendar groups keep dates meaningful', () => {
  const index = searchIndex({ originalText: 'ＣＡＦＥ and 手稿', editedText: 'Alpha', name: 'Archive.pdf', note: 'Review' });
  assert.ok(matchesTerms(index, searchTerms('cafe 手稿  ALPHA PDF review')));
  assert.ok(!matchesTerms(index, searchTerms('test review')));
  const now = new Date(2026, 11, 17, 12);
  assert.equal(dateSection(new Date(2026, 11, 17), now), 'today');
  assert.equal(dateSection(new Date(2026, 11, 16), now), 'yesterday');
  assert.equal(dateSection(new Date(2026, 11, 14), now), 'week');
  assert.equal(dateSection(new Date(2026, 11, 8), now), 'month');
  assert.equal(dateSection(new Date(2026, 10, 8), now), '2026-11');
  const a = { id: 'a', createdAt: 20, lastUsedAt: 30, size: 100 }, b = { id: 'b', createdAt: 21, lastUsedAt: 21, size: 90 };
  assert.deepEqual(sortItems([a, b], 'created'), [b, a]);
  assert.deepEqual(sortItems([a, b], 'recent'), [a, b]);
  assert.deepEqual(sortItems([b, a], 'size'), [a, b]);
  assert.equal(downloadName('../冷色:试稿😀.pdf'), '_冷色_试稿😀.pdf');
  assert.ok(downloadName('a'.repeat(169) + '😀').isWellFormed());
});

test('backup preserves original bytes, editable table state, and separate manual notes', async () => {
  const text = await prepareCapture({ text: '\uFEFFColor\tCount\nRed\t12\nBlue\t11' });
  text.item.favorite = true;
  text.item.note = '排版';
  text.item.editedText = 'Color,Count\r\nRed,12\r\nBlue,11';
  text.item.table = { rows: text.item.originalTable.rows, headers: false, format: 'csv' };
  const binary = await prepareCapture({ file: new File([Uint8Array.of(255, 10, 12)], '展览素材.bin', { type: 'application/octet-stream' }) });
  const empty = await prepareCapture({ text: '', blank: true });
  empty.item.editedText = 'Temporary scratch';
  const archive = await createBackup([text, binary, empty]);
  assert.equal(await hasStashManifest(archive), true);
  const files = await readZip(archive);
  const manifest = JSON.parse(new TextDecoder().decode(files.get('manifest.json')));
  assert.equal(manifest.items.length, 3);
  assert.ok(manifest.items[1].original.startsWith('展览素材'));
  const restored = await inspectBackup(archive);
  assert.equal(sourceText(restored[0].item), text.item.editedText);
  assert.equal(restored[0].item.originalText, text.item.originalText);
  assert.equal(restored[0].item.favorite, true);
  assert.deepEqual(restored[0].item.table, text.item.table);
  assert.deepEqual(await restored[1].blob.arrayBuffer(), await binary.blob.arrayBuffer());
  assert.equal(restored[2].item.hashKey, null);
  assert.equal(restored[2].item.editedText, 'Temporary scratch');
  assert.equal(await inspectBackup(await zipStored([{ name: 'ordinary.txt', blob: new Blob(['content']) }])), null);
  files.set(manifest.items[1].original, Uint8Array.of(1, 2, 3));
  const rewritten = await zipStored([...files].map(([name, bytes]) => ({ name, blob: new Blob([bytes]) })));
  await assert.rejects(inspectBackup(rewritten), /Invalid Kannmu Stash backup/);
});
