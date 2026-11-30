import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { analyze, makePairIndex } from '../../../docs/tools/reading-friction/analyzer.mjs';
import { pageBounds, segments } from '../../../docs/tools/reading-friction/spans.mjs';
import { markdownToText, readDocumentText } from '../../../docs/tools/shared/document-text.mjs';

const resource = name => JSON.parse(readFileSync(new URL(name, import.meta.url)));
const reference = makePairIndex(resource('../../../docs/tools/reading-friction/pairs.json'));
const { rules } = resource('../../../docs/_data/reading_friction.json');
const found = (text, family) => analyze(text, reference).findings.filter(item => item.family === family);

for (const rule of rules) {
  test(`English editing example: ${rule.paper_measure}`, () => {
    const text = `🙂  ${rule.example[0]}`;
    const hits = found(text, rule.id);
    assert.ok(hits.length, text);
    for (const hit of hits) {
      assert.ok(hit.start >= 3 && hit.start < hit.end && hit.end <= text.length);
      assert.equal(hit.lang, 'en');
      assert.ok(text.slice(hit.start, hit.end).trim());
    }
  });
  if (rule.zh_example) test(`Chinese editorial example: ${rule.id}`, () => {
    const hits = found(rule.zh_example[0], rule.id);
    assert.ok(hits.length);
    assert.ok(hits.every(f => f.lang === 'zh-CN'));
  });
}

test('reduced and overt relatives are distinct; subject relatives and passive clauses are not ORCs', () => {
  const text = 'He likes the book you wrote.';
  const [f] = found(text, 'relative');
  assert.equal(f.variant, 'reduced');
  assert.equal(text.slice(f.start, f.insert) + ' that' + text.slice(f.insert, f.end), 'book that you wrote');
  assert.equal(found('The map which the drivers reviewed was helpful.', 'relative')[0].variant, 'overt');
  assert.deepEqual(found('The house that was built last year is small. The cat that ate the mouse slept.', 'relative'), []);
});

test('long links identify both endpoints and a word gap, not just a long sentence', () => {
  const [f] = found('A cat who can always get up and away is a much calmer cat.', 'dependency');
  assert.deepEqual([f.left, f.right, f.gap], ['cat', 'is', 7]);
  assert.deepEqual(found('The team will review the report, update the plan, and send the notes to everyone in the office today.', 'dependency'), []);
});

test('plain writing, literal nouns and ordinary people as agents are left alone', () => {
  assert.deepEqual(analyze('She put the file on the desk. We read it after lunch. 今天我去图书馆还了书。', reference).findings, []);
  assert.deepEqual(found('A calendar is on the wall. I wrote a footnote.', 'verb'), []);
  assert.deepEqual(found('The teacher hopes to explain. The worksheet is on the desk.', 'agency'), []);
  assert.equal(found('So yes — calendar it.', 'verb').length, 1);
});

test('passive subjects receive an action; progressive and perfect subjects can still perform it', () => {
  assert.deepEqual(found('The plan is expected to work. The policy has been misunderstood.', 'agency'), []);
  assert.equal(found('The conversation is eating its own tail.', 'agency').length, 1);
  assert.equal(found('The worksheet has always hoped to teach this lesson.', 'agency').length, 1);
});

test('a pair needs two individually known words and a genuine reference miss', () => {
  assert.equal(reference('attention', 'budget'), true);
  assert.equal(reference('machine', 'learning'), false);
  assert.equal(reference('unlistednonceword', 'budget'), false);
  assert.equal(reference('attention', 'unlistednonceword'), false);
  assert.equal(found('machine learning', 'pair').length, 0);
});

test('preserve pasted code/URL text but do not scan it or bridge boundaries', () => {
  const text = '🙂 中文\n```demo\ncalendar it\n```\n`calendar it`\nhttps://example.com/calendar\nPlease calendar it.';
  const [f] = found(text, 'verb');
  assert.equal(f.start, text.lastIndexOf('calendar')); assert.equal(f.end, f.start + 8);
  assert.equal(found('The worksheet. Hopes to explain.', 'agency').length, 0);
  assert.equal(found('The worksheet\nhopes to explain.', 'agency').length, 0);
  assert.deepEqual(analyze('```\nThe worksheet hopes to explain\n```').languages, []);
  assert.deepEqual(analyze('').findings, []);
});

test('overlapping annotations and page boundaries preserve every source character', () => {
  const text = '🙂 The user attention budget is small.\n'.repeat(24);
  const { findings } = analyze(text, reference);
  const bounds = pageBounds(text, 103);
  const parts = bounds.slice(1).flatMap((end, i) => segments(findings, bounds[i], end));
  assert.equal(parts.map(s => text.slice(s.start, s.end)).join(''), text);
  assert.ok(parts.some(s => s.ids.length > 1));
  assert.deepEqual(new Set(parts.flatMap(s => s.ids)), new Set(findings.map(f => f.id)));
  for (const s of parts) for (const id of s.ids) assert.ok(findings[id].start <= s.start && findings[id].end >= s.end);
  const emoji = '🙂'.repeat(100); for (const b of pageBounds(emoji, 7)) assert.equal(b % 2, 0);
});

test('Markdown imports retain labels and paragraphs and remove fenced examples', async () => {
  const md = '# A letter\n\n- **See** [our *map*](https://example.org/map).\n---\n~~~js\ncalendar it\n~~~\nPlease calendar it.';
  const text = markdownToText(md);
  assert.match(text, /^A letter\n\nSee our map\./); assert.ok(!text.includes('https:') && !text.includes('---'));
  assert.equal(found(text, 'verb').length, 1);
  assert.equal(await readDocumentText(new File([md], 'draft.MARKDOWN')), text);
  assert.equal(await readDocumentText(new File(['\uFEFF甲\r\n乙'], 'draft.text')), '甲\n乙');
});

test('empty, corrupt, binary, unsupported and oversize inputs have actionable codes', async () => {
  for (const [file, code] of [
    [new File(['  '], 'empty.txt'), 'empty'], [new File(['text'], 'old.doc'), 'legacyWord'],
    [new File(['text'], 'report.pdf'), 'format'], [new File(['text'], 'bad.docx'), 'word'],
    [new File([Uint8Array.of(255, 0, 3)], 'binary.txt'), 'encoding'],
    [{ name: 'large.docx', size: 9 * 1024 * 1024 }, 'tooLarge'],
  ]) await assert.rejects(readDocumentText(file), e => e.message === code);
});
