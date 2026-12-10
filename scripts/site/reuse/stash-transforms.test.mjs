import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  cleanText, convertPunctuation, markdownToPlain, restorePdfLineBreaks,
  sortLines, stripBlankLines, trimLines, uniqueLines,
} from '../../../public/tools/shared/text-clean.mjs';
import {
  detectTable, parseDelimited, parseHtmlTable, parseJsonTable, parseMarkdownTable, tableAs,
} from '../../../public/tools/shared/table-format.mjs';
import { colorFormats, parseColor, tuneColor } from '../../../public/tools/shared/color-values.mjs';
import {
  cleanTrackingUrl, composeUrlQuery, decodeUrl, encodeUrl, mapUrlLines, markdownLinks, parseHttpUrl, readUrlQuery,
} from '../../../public/tools/shared/url-tools.mjs';

test('PDF wraps preserve paragraphs, join Latin hyphenation and join CJK', () => {
  const pdf = ' An algo-\r\nrithm for\rhandling soft\u00ad\nwraps. \r\n\t\u200b\r\n 中文\n内容，\n继续。\n';
  assert.equal(restorePdfLineBreaks(pdf), 'An algorithm for handling softwraps.\n\n中文内容，继续。');
  assert.equal(restorePdfLineBreaks(pdf, 'single'), 'An algorithm for handling softwraps.中文内容，继续。');
  assert.equal(restorePdfLineBreaks('well-\n\nbeing'), 'well-\n\nbeing');
  assert.equal(restorePdfLineBreaks('word\n, then\n(next\nword)'), 'word, then (next word)');
  assert.equal(restorePdfLineBreaks('\n\t\n'), '');
});

test('Markdown cleaning keeps fenced and inline code, lexical underscores and escaped markers', () => {
  const source = [
    '# Heading ###', '> - [x] **bold** and _italic_', '1. [label](https://example.org/a(b))',
    '````js', '  ## literal', '```', '\t*x*', '', '`````', '~~~sh', 'echo [abc]', '~~~   ',
    '`` `x` `` and foo_bar_baz and \\*literal\\*', '~~~', '*unclosed fence content*',
  ].join('\r\n');
  assert.equal(markdownToPlain(source), [
    'Heading', 'bold and italic', 'label', '  ## literal', '```', '\t*x*', '', 'echo [abc]',
    '`x` and foo_bar_baz and *literal*', '*unclosed fence content*',
  ].join('\n'));
  assert.equal(markdownToPlain('**x** `a\0b` \0'), 'x a\0b \0');
  assert.equal(markdownToPlain('**bold and *italic*** with ***both***'), 'bold and italic with both');
});

test('line operations handle zero width characters without changing inline text', () => {
  assert.equal(stripBlankLines(' a \r\n\u200b \r\n b\r'), ' a \n b');
  assert.equal(trimLines(' \u200c a\u200dinside \u2060 \n\u200d b \ufeff '), 'a\u200dinside\nb');
  assert.equal(uniqueLines('a\r\n b\r\na\r\n b\nB'), 'a\n b\nB');
  assert.equal(uniqueLines('a\n\n\nb\na\n'), 'a\n\nb\n');
  assert.equal(sortLines('c\r\na\r\nb\r\n'), 'a\nb\nc\n');
  assert.equal(sortLines('c\na\nb', true), 'c\nb\na');
  assert.equal(convertPunctuation('ＡＢＣ１２３，。！？【甲】　「乙」'), 'ＡＢＣ１２３,.!?[甲]　"乙"');
  assert.equal(convertPunctuation('ABC123, .!?', false), 'ABC123， 。！？');
  assert.equal(cleanText('\u200b # Markdown \n \u200b \r \t- preserved '), '# Markdown\n- preserved');
});

test('quoted CSV/TSV round trips preserve text, BOM data, empty cells, and embedded separators', () => {
  const rows = [['\ufefflabel', 'text', 'number'], ['x', 'space\tand\r\n"quote",', '001'], ['', ' ', '==literal']];
  for (const [format, delimiter] of [['csv', ','], ['tsv', '\t']]) {
    const serialized = tableAs(format, rows);
    assert.deepEqual(parseDelimited(serialized, delimiter), rows);
    assert.deepEqual(parseDelimited(tableAs(format, [[''], ['']]), delimiter), [[''], ['']]);
    assert.deepEqual(detectTable(serialized), { delimiter, rows });
  }
  assert.deepEqual(parseDelimited('\ufeffa,b,\r\n1,"a""b",\r\n', ','), [['a', 'b', ''], ['1', 'a"b', '']]);
  assert.deepEqual(parseDelimited('a,b\r"a\rb","c\nd"\r', ','), [['a', 'b'], ['a\rb', 'c\nd']]);
  for (const malformed of ['a,"b', 'a,"b" junk', 'a,b"c']) assert.equal(parseDelimited(malformed, ','), null);
  assert.equal(detectTable('a,b,c\nb,c'), null);
  assert.equal(detectTable('a,b'), null);
  assert.deepEqual(detectTable('a\tb\n\n1\t2\n').rows, [['a', 'b'], ['', ''], ['1', '2']]);
});

test('Markdown table escapes literally, and JSON uses non-colliding keys and string values', () => {
  const rows = [['a', 'b'], [' |\\*x*\t\r\n ', '\u00a0literal &#10; and <br> [link]\u00a0']];
  assert.deepEqual(parseMarkdownTable(tableAs('markdown', rows)), { rows, headers: true });
  assert.deepEqual(parseMarkdownTable('a | b\n:- | -:\nx | y'), { rows: [['a', 'b'], ['x', 'y']], headers: true });
  assert.equal(parseMarkdownTable('a | b\n1 | 2'), null);
  const json = tableAs('json', [['name', 'name', 'name_2', '', '__proto__'], ['001', '\t\n', 'true', '', 'value']]);
  assert.deepEqual(JSON.parse(json), [{ name: '001', name_3: '\t\n', name_2: 'true', column_4: '', ['__proto__']: 'value' }]);
  assert.deepEqual(JSON.parse(tableAs('json', [['001', 'no header']], false)), [{ column_1: '001', column_2: 'no header' }]);
  assert.deepEqual(parseJsonTable('[{"__proto__":"a","b":1},{"c":null}]'), {
    rows: [['__proto__', 'b', 'c'], ['a', '1', ''], ['', '', '']], headers: true,
  });
  assert.deepEqual(parseJsonTable('[[1,"002"],[true]]'), { rows: [['1', '002'], ['true']], headers: false });
  assert.equal(parseJsonTable('[1,2]'), null);
  assert.equal(parseJsonTable(JSON.stringify(Array.from({ length: 600 }, (_, i) => ({ [i]: '' })))), null);
  assert.equal(detectTable(json), null);
});

test('HTML adapter uses an inert template, bounded grid, and blank merged slots', () => {
  const head = { localName: 'thead' }, tbody = { localName: 'tbody' };
  const text = data => ({ nodeType: 3, data });
  const cell = (localName, children, colSpan = 1, rowSpan = 1) => {
    const parent = { localName, colSpan, rowSpan, firstChild: children[0] };
    children.forEach((child, i) => Object.assign(child, { parentNode: parent, nextSibling: children[i + 1] }));
    return parent;
  };
  let table = { rows: [
    { parentNode: head, cells: [cell('th', [text('heading')], 3)] },
    { parentNode: tbody, cells: [cell('td', [text('first'), { localName: 'br' }, text('line')], 1, 0), cell('td', [text('two')], 2)] },
    { parentNode: tbody, cells: [cell('td', [text('three')])] },
  ] };
  let created = 0;
  const source = '<table>fixture</table>';
  const doc = { createElement(tag) {
    assert.equal(tag, 'template');
    created++;
    let supplied;
    return {
      set innerHTML(value) { supplied = value; },
      content: { querySelector(query) { assert.equal(supplied, source); assert.equal(query, 'table'); return table; } },
    };
  } };
  assert.deepEqual(parseHtmlTable(source, doc), { rows: [['heading', '', ''], ['first\nline', 'two', ''], ['', 'three', '']], headers: true });
  assert.equal(parseHtmlTable('x'.repeat(2 * 1024 * 1024 + 1), doc), null);
  assert.equal(created, 1);
  table = { rows: [{ parentNode: tbody, cells: [cell('td', [text('too wide')], 513)] }] };
  assert.equal(parseHtmlTable(source, doc), null);
  table = { rows: [{ parentNode: tbody, cells: [cell('td', [text('one')])] }] };
  assert.deepEqual(parseHtmlTable(source, doc), { rows: [['one']], headers: false });
  assert.equal(parseHtmlTable(source), null); // Node provides no document by default.
});

test('color parser recognizes strict, complete CSS color syntax and unit ranges', () => {
  assert.deepEqual(parseColor(' #0fA8 '), { r: 0, g: 255, b: 170, a: 136 / 255 });
  assert.deepEqual(parseColor('#12345600'), { r: 18, g: 52, b: 86, a: 0 });
  assert.deepEqual(parseColor('RGBA(100%, 50%, 0%, 25%)'), { r: 255, g: 128, b: 0, a: 0.25 });
  assert.deepEqual(parseColor('rgb(0 50% 2.55e2 / .5)'), { r: 0, g: 128, b: 255, a: 0.5 });
  assert.deepEqual(parseColor('hsla(-.5turn 100% 50% / 1)'), { r: 0, g: 255, b: 255, a: 1 });
  assert.deepEqual(parseColor('hsl(200grad, 100%, 50%, 10%)'), { r: 0, g: 255, b: 255, a: 0.1 });
  assert.deepEqual(parseColor('hsl(3.141592653589793rad 100% 50%)'), { r: 0, g: 255, b: 255, a: 1 });
  for (const invalid of ['ffdead', '#abcd12e', 'x #abc', 'rgb(256 0 0)', 'rgb(1, 2%, 3)', 'rgb(1 2 3 4)', 'rgb(1 2 3 /)',
    'rgb(1, 2 3)', 'rgb(1px 2 3)', 'rgb(1 2 3 / 101%)', 'hsl(10% 50% 40%)', 'hsl(1 0.5 40%)', 'hsl(10 50% 40%) tail']) {
    assert.equal(parseColor(invalid), null, invalid);
  }
});

test('color outputs round-trip channels and brightness is neutral at zero', () => {
  const base = { r: 18, g: 52, b: 86, a: 0.5 };
  const formats = colorFormats(base);
  assert.equal(formats.hex, '#12345680');
  assert.equal(formats.rgb, 'rgba(18, 52, 86, 0.5)');
  assert.deepEqual(parseColor(formats.hsl), base);
  assert.deepEqual(tuneColor(base), base);
  assert.deepEqual(tuneColor(base, -0.5, 0), { r: 9, g: 26, b: 43, a: 0 });
  assert.deepEqual(tuneColor(base, 0.5, 0.6), { r: 137, g: 154, b: 171, a: 0.6 });
  assert.deepEqual(tuneColor(base, 2, 2), { r: 255, g: 255, b: 255, a: 1 });
});

test('URL line mapping and tracking cleanup preserve untouched bytes', () => {
  const text = '  HTTPS://EXAMPLE.org:443/a?%75tm_source=ad&keep=a+b&keep=%2f&empty=&flag#%E4%B8%AD  \r\n' +
    'not a link\rhttps://ex.org/?fbclid=abc&Vd_Source=z&Share_Token=q#anchor\nhttps://ex.org?\n';
  const expected = '  HTTPS://EXAMPLE.org:443/a?keep=a+b&keep=%2f&empty=&flag#%E4%B8%AD  \r\n' +
    'not a link\rhttps://ex.org/#anchor\nhttps://ex.org?\n';
  assert.equal(cleanTrackingUrl(text), expected);
  assert.equal(mapUrlLines('note\r\n https://ex.org \r\n', (_, url) => url.hostname), 'note\r\n ex.org \r\n');
  assert.equal(parseHttpUrl(' https://example.org ').hostname, 'example.org');
  for (const invalid of ['//ex.org/', 'https:/ex.org', 'https:///ex.org', 'http://', 'javascript:alert(1)', 'https://ex.org\\path', 'https://ex\n.org']) {
    assert.equal(parseHttpUrl(invalid), null, invalid);
  }
});

test('URL query round trips bare, empty, repeated and malformed fields, editing only changed components', () => {
  const input = 'https://ex.org/p?one=a+b&one=%e4%b8%ad&flag&empty=&bad=%FF%21&&#';
  const query = readUrlQuery(input);
  assert.equal(query.base, 'https://ex.org/p');
  assert.equal(query.fragment, '#');
  assert.deepEqual(query.params[0], { key: 'one', value: 'a b', enabled: true, raw: 'one=a+b', hasEquals: true });
  assert.equal(query.params[4].value, '%FF!');
  assert.equal(composeUrlQuery(query), input);
  query.params[0].key = 'a&b';
  query.params[1].enabled = false;
  query.params[2].value = '中文 = &';
  query.params[3].hasEquals = false;
  assert.equal(composeUrlQuery(query), 'https://ex.org/p?a%26b=a+b&flag=%E4%B8%AD%E6%96%87%20%3D%20%26&empty&bad=%FF%21&&#');
  assert.equal(composeUrlQuery(readUrlQuery('https://ex.org?#')), 'https://ex.org?#');
  assert.equal(readUrlQuery('not an URL'), null);
});

test('URL encoding is component-aware and cannot silently turn encoded data into separators', () => {
  const encoded = 'https://ex.org/%E4%B8%AD%20space%2F%E6%96%87?x=a%26b%3Dc&y=%2B+%E4%B8%AD#%23x';
  const decoded = 'https://ex.org/中 space%2F文?x=a%26b%3Dc&y=%2B+中#%23x';
  assert.equal(decodeUrl(encoded), decoded);
  assert.equal(encodeUrl(decoded), encoded);
  assert.equal(encodeUrl(encoded), encoded);
  assert.equal(encodeUrl('https://用户:口令@例子.test:443/一'), 'https://%E7%94%A8%E6%88%B7:%E5%8F%A3%E4%BB%A4@xn--fsqu00a.test:443/%E4%B8%80');
  assert.equal(encodeUrl('a/b?中 & %'), 'a%2Fb%3F%E4%B8%AD%20%26%20%25');
  assert.equal(decodeUrl('%E4%B8%AD%2F%E0%A4%Z'), '中/%E0%A4%Z');
  assert.equal(decodeUrl('https://ex.org/%0a%5c%25%20'), 'https://ex.org/%0a%5c%25%20');
  assert.equal(markdownLinks('https://ex.org/a(b)?x=中\ninvalid'), '[ex.org](https://ex.org/a\\(b\\)?x=%E4%B8%AD)\ninvalid');
});
