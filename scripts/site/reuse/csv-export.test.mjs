import assert from 'node:assert/strict';
import { test } from 'node:test';
import { csvField, protectCsvText, quotedCsvField, serializeCsv } from '../../../public/js/csv-export.mjs';
import { csvCell as scoutField } from '../../../public/tools/ai-model-scout/ranking.mjs';
import { toCSV as ossCsv } from '../../../public/tools/ai-oss/metrics.js';
import { rankingCSV } from '../../../public/tools/kannmu-culling/rank.mjs';
import { deckCsv } from '../../../public/games/undercover-pair-lab/engine.mjs';

const utf8 = (text) => new TextEncoder().encode(text);

test('serializes null, Unicode, quotes, delimiters and embedded line endings without normalization', () => {
  const rows = [['中文', '="quoted"', 'a,b', 'é\nβ', 'x\ry', 'x\r\ny', '', null, undefined, -6, 0], ['last']];
  assert.deepEqual(utf8(serializeCsv(rows, { bom: true, finalNewline: true })),
    utf8('\uFEFF中文,"=""quoted""","a,b","é\nβ","x\ry","x\r\ny",,,,-6,0\r\nlast\r\n'));
  assert.equal(serializeCsv(rows, { field: quotedCsvField }),
    '"中文","=""quoted""","a,b","é\nβ","x\ry","x\r\ny","","","","-6","0"\r\n"last"');
  assert.equal(serializeCsv([], { finalNewline: true }), '');
  assert.equal(serializeCsv([['A', 'B']], { field: (value, column) => column ? quotedCsvField(value) : csvField(value) }), 'A,"B"');
});

test('guards ASCII and optional fullwidth formulas separately from control characters and quoting', () => {
  for (const prefix of ['=', '+', '-', '@', ' \t=', '\t', '\r', '\n']) {
    assert.equal(protectCsvText(`${prefix}value`), `'${prefix}value`);
  }
  for (const prefix of ['＝', '＋', '－', '＠']) {
    assert.equal(protectCsvText(`  ${prefix}value`), `  ${prefix}value`);
    assert.equal(protectCsvText(`  ${prefix}value`, { fullwidth: true }), `'  ${prefix}value`);
  }
  for (const prefix of [' \t', ' \r', ' \n']) {
    assert.equal(protectCsvText(`${prefix}value`), `${prefix}value`);
    assert.equal(protectCsvText(`${prefix}value`, { controlsAfterWhitespace: true }), `'${prefix}value`);
  }
  assert.equal(csvField('=formula'), '=formula');
  assert.equal(scoutField(-6), `"'-6"`);
  assert.equal(scoutField(' \tname'), '" \tname"');
  assert.equal(scoutField(null), '""');
});

test('AI OSS retains negative numbers, missing metrics and the text-only guard', () => {
  const common = { category: 'tools', source: 'github', gapScore: 0, signal: 'low', stars: 0, weeklyDownloads: null,
    downloadStatus: 'unknown', issues: { opened: 0, closed: 0, rate: null } };
  const text = ossCsv([
    { ...common, name: ' \t示例, "a"', starChange: -6 },
    { ...common, name: 'other', starChange: '-6' },
  ], '2026-12-01');
  assert.equal(text,
    'observed_on,repository,category,source,gap_score,signal,stars,star_change,weekly_downloads,download_status,registry,package,download_start,download_end,issues_opened_90d,issues_closed_90d,issue_closure_pct\r\n' +
    '2026-12-01,"\' \t示例, ""a""",tools,github,0,low,0,-6,,unknown,,,,,0,0,\r\n' +
    "2026-12-01,other,tools,github,0,low,0,'-6,,unknown,,,,,0,0,\r\n");
});

test('Culling mixes quoted photo metadata and unquoted scores and keeps the ordered issue iterable', () => {
  const text = rankingCSV({ version: undefined, ranked: [{ id: ' ＠“照片”,x', score: 0 }],
    issues: new Set([{ id: ' \tfile', reason: 'decoder\nfailed' }, { id: null, reason: '=none' }]) });
  assert.equal(text, '\uFEFFrank,photo,score,model_version,issue\r\n' +
    '1,"\' ＠“照片”,x",0.00,"undefined",\r\n' +
    '," \tfile",,"undefined","decoder\nfailed"\r\n' +
    ',"null",,"undefined","\'=none"\r\n');
});

test('Undercover deck data keeps its raw text contract and leaves the BOM to the download', () => {
  const pairs = [{ id: 'pair', category: 'food', difficulty: 'easy',
    words: { en: ['a,"b"', 'plain'], 'zh-CN': ['中文\n示例', '词'] } }];
  assert.equal(deckCsv({ pairs }, serializeCsv), 'id,category,difficulty,word_en_a,word_en_b,word_zh_a,word_zh_b\r\n' +
    'pair,food,easy,"a,""b""",plain,"中文\n示例",词\r\n');
});
