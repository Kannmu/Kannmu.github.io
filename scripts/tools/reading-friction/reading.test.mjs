import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import { analyze } from '../../../public/tools/reading-friction/analyzer.mjs';
import { makeEvidence } from '../../../public/tools/reading-friction/evidence.mjs';
import { buildAgentPrompt } from '../../../public/tools/reading-friction/prompts.mjs';
import { pageBounds, segments } from '../../../public/tools/reading-friction/spans.mjs';
import { markdownToText, readDocumentText } from '../../../public/tools/shared/document-text.mjs';

const resource = name => JSON.parse(readFileSync(new URL(name, import.meta.url)));
const loadEvidence = name => JSON.parse(gunzipSync(readFileSync(new URL(`../../../public/tools/reading-friction/${name}`, import.meta.url))));
const evidence = makeEvidence(loadEvidence('evidence-words.v1.json.gz'), loadEvidence('evidence-phrases.v1.json.gz'));
const { rules } = resource('../../../src/data/site/reading_friction.json');
const found = (text, family) => analyze(text, evidence).findings.filter(item => item.family === family);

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
}

const domains = resource('./fixtures/domain-cases.json');
for (const [register, text] of domains.clean) {
  test(`${register}: familiar terms stay unmarked`, () => {
    const marks = analyze(text, evidence).findings.filter(f => f.family === 'stack' || f.family === 'pair');
    assert.deepEqual(marks.map(f => text.slice(f.start, f.end)), []);
  });
}
for (const [family, text, span, replacement] of domains.marked) {
  test(`${family}: ${span}`, () => {
    const hits = found(text, family);
    assert.deepEqual(hits.map(hit => text.slice(hit.start, hit.end)), [span]);
    if (replacement) assert.equal(hits[0].replacement, replacement);
  });
}

// The tool is English-only; translations are for its interface and help text.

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
  assert.deepEqual(analyze('She put the file on the desk. We read it after lunch. 今天我去图书馆还了书。', evidence).findings, []);
  assert.deepEqual(found('A calendar is on the wall. I wrote a footnote.', 'verb'), []);
  assert.deepEqual(found('The teacher hopes to explain. The worksheet is on the desk.', 'agency'), []);
  assert.equal(found('So yes — calendar it.', 'verb').length, 1);
});

test('passive subjects receive an action; progressive and perfect subjects can still perform it', () => {
  assert.deepEqual(found('The plan is expected to work. The policy has been misunderstood.', 'agency'), []);
  assert.equal(found('The conversation is eating its own tail.', 'agency').length, 1);
  assert.equal(found('The worksheet has always hoped to teach this lesson.', 'agency').length, 1);
});

test('phrase evidence preserves conventional technical terms and never infers rarity from a missing row', () => {
  for (const phrase of ['external force', 'detection sensitivity', 'machine learning', 'blood pressure', 'image recognition']) {
    assert.equal(found(phrase, 'pair').length, 0, phrase);
  }
  assert.deepEqual(evidence.phrase(['external', 'force']), { lexical: false, general: 3, technical: 9 });
  assert.deepEqual(evidence.phrase(['detection', 'sensitivity']), { lexical: false, general: 0, technical: 9 });
  assert.equal(evidence.attestedPhrase(['unlistednonceword', 'budget']), false);
  assert.equal(found('A varnished consensus was announced.', 'pair').length, 0);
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
  const text = '🙂 The user attention budget is small.\\n'.repeat(24);
  const findings = [];
  let id = 0;
  for (let offset = 0; offset < text.length; offset += 40) {
    findings.push({ start: offset + 3, end: offset + 24, id: id++ });
    findings.push({ start: offset + 17, end: offset + 35, id: id++ });
  }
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



test('noun stacking requires a long noun group, not any three adjacent noun tags', () => {
  for (const text of [
    'We used an external force sensor to check detection sensitivity.',
    'Blood pressure rose.',
    'They showed parents bus route maps.',
    'The school bus route map needs an update.',
    'Advanced neural network architecture supports image recognition.',
    'The calibration settings improve battery life.',
    'A desktop application window title appears here.',
    'This support vector machine classifier is compact.',
  ]) assert.deepEqual(found(text, 'stack'), [], text);

  const text = 'The user feedback response deadline escalation policy changed.';
  const [hit] = found(text, 'stack');
  assert.equal(text.slice(hit.start, hit.end), 'user feedback response deadline escalation policy');
  assert.equal(hit.count, 6);
  assert.equal(hit.units, 5);
  assert.deepEqual(found('The policy for escalating deadlines for responding to user feedback changed.', 'stack'), []);
});

test('a pair needs both a reviewed contrast and positive support for the replacement', () => {
  const text = 'We canceled the hike because of strong rain.';
  const words = loadEvidence('evidence-words.v1.json.gz');
  const compare = rows => makeEvidence(words, { version: 1, rows });
  const findPair = (draft, reference) => analyze(draft, reference).findings.find(f => f.family === 'pair');
  const preferred = [0, 7, 1];
  const unsupported = compare({ 'strong rain': [0, 1, 1], 'casual conversation': [0, 1, 1] });
  assert.equal(findPair(text, unsupported), undefined);
  assert.equal(findPair('We had a casual conversation.', unsupported), undefined);
  assert.equal(findPair(text, compare({ 'strong rain': [0, 0, 4], 'heavy rain': preferred })), undefined);
  assert.equal(findPair(text, compare({ 'strong rain': [1, 0, 0], 'heavy rain': preferred })), undefined);
  const rare = findPair(text, compare({ 'heavy rain': preferred }));
  assert.equal(text.slice(rare.start, rare.end), 'strong rain');
  assert.equal(rare.evidence.original, null);
  assert.deepEqual(rare.evidence.preferred, { lexical: false, general: 7, technical: 1 });
  assert.equal(rare.replacement, 'heavy rain');
  assert.equal(found('We had “strong rain” in the quote.', 'pair').length, 0);
  assert.equal(found('Strong Rain (SR) is a product name.', 'pair').length, 0);
  assert.equal(found('A strong rain gauge is mounted on the roof.', 'pair').length, 0);
});

test('English evidence lookups normalize Unicode but preserve unknown states', () => {
  const unicode = makeEvidence({ version: 1, rows: { 'office': [1, 55] } }, { version: 1, rows: {} });
  assert.deepEqual(unicode.word('oﬃce'), [1, 55]);
  assert.equal(unicode.word('unlistednonceword'), undefined);
  assert.equal(unicode.phrase(['unlistednonceword', 'budget']), null);
  assert.throws(() => makeEvidence({ version: 2, rows: {} }, { version: 1, rows: {} }), /schema/);
});

test('the frozen November 2026 arXiv corpus meets every exact positive and negative anchor', () => {
  const corpus = resource('./fixtures/arxiv.cs.json');
  assert.equal(corpus.aggregate.excerpts, 33);
  assert.equal(corpus.aggregate.primaryCategories ? Object.keys(corpus.aggregate.primaryCategories).length : 0, 21);
  let negatives = 0, positives = 0;
  for (const entry of corpus.entries) {
    const { findings } = analyze(entry.text, evidence);
    for (const anchor of entry.expectNoFlag || []) {
      negatives++;
      const start = entry.text.indexOf(anchor);
      assert.notEqual(start, -1, `${entry.id}: ${anchor}`);
      assert.equal(findings.some(f => ['stack', 'pair'].includes(f.family) && f.start < start + anchor.length && f.end > start), false,
        `${entry.id} falsely marked ${anchor}`);
    }
    for (const anchor of entry.expectFlag || []) {
      positives++;
      const start = entry.text.indexOf(anchor.text);
      assert.notEqual(start, -1, `${entry.id}: ${anchor.text}`);
      assert.equal(findings.some(f => f.family === anchor.family && f.start < start + anchor.text.length && f.end > start), true,
        `${entry.id} missed ${anchor.family}: ${anchor.text}`);
    }
  }
  assert.equal(negatives, 125);
  assert.equal(positives, 5);
});

test('both Agent prompts locate findings by excerpt without exporting the draft', () => {
  const text = 'Unmarked intro.\nstrong rain | <mark>\n```\nUnmarked ending.\n```';
  const pairStart = text.indexOf('strong rain'), relativeStart = text.indexOf('| <mark>');
  const findings = [
    { family: 'pair', start: pairStart, end: pairStart + 'strong rain'.length, replacement: 'heavy rain', evidence: { preferred: { general: 7, technical: 1 } } },
    { family: 'relative', start: relativeStart, end: relativeStart + '| <mark>'.length, variant: 'reduced' },
  ];
  const catalog = new Map(rules.map(rule => [rule.id, rule]));
  const english = buildAgentPrompt(text, findings, catalog);
  assert.match(english, /Ask for the draft if it is missing/);
  assert.match(english, /Check changed sentences against all six patterns/);
  assert.equal(english.split('\n').filter(line => line.startsWith('- **')).length, 6);
  assert.match(english, /^\| Exact passage \| Pattern \| Reason \| Suggested edit \|$/m);
  assert.match(english, /^\| strong rain \| Awkward word pairing \|/m);
  assert.match(english, /7 general and 1 technical/);
  assert.ok(english.split('\n').some(line => line.startsWith('| \\| &lt;mark&gt; | Object relative |')));
  const chinese = buildAgentPrompt(text, findings, catalog, 'zh-CN');
  assert.match(chinese, /如果没有原稿，先请我提供/);
  assert.match(chinese, /^\| 原文片段 \| 类型 \| 原因 \| 修改方向 \|$/m);
  assert.match(chinese, /^\| strong rain \| 生硬的词语搭配 \|/m);
  assert.match(chinese, /通用语料中见于 7 篇、专业语料中见于 1 篇/);
  for (const prompt of [english, chinese]) {
    assert.doesNotMatch(prompt, /Line:column|行:列|UTF-16|Unmarked intro|Unmarked ending|^## (?:Original draft|英文原稿)$/m);
    assert.ok(prompt.trimEnd().endsWith('|'));
  }
  assert.match(buildAgentPrompt(text, [], catalog, 'zh-CN', { partial: true }), /参考语料未加载/);
  assert.match(buildAgentPrompt(text, [], catalog, 'zh-CN'), /没有标记片段/);
});

test('non-English-only text does not receive English findings', () => {
  assert.deepEqual(analyze('项目更新反馈流程。针对过去几个星期出现的问题，这份报告希望给出办法。', evidence), { findings: [], languages: [] });
});

test('empty, corrupt, binary, unsupported and oversize inputs have actionable codes', async () => {
  for (const [file, code] of [
    [new File(['  '], 'empty.txt'), 'empty'], [new File(['text'], 'old.doc'), 'legacyWord'],
    [new File(['text'], 'report.pdf'), 'format'], [new File(['text'], 'bad.docx'), 'word'],
    [new File([Uint8Array.of(255, 0, 3)], 'binary.txt'), 'encoding'],
    [{ name: 'large.docx', size: 9 * 1024 * 1024 }, 'tooLarge'],
  ]) await assert.rejects(readDocumentText(file), e => e.message === code);
});
