import test from 'node:test';
import assert from 'node:assert/strict';
import { parseQuery, searchRecords } from '../../../public/tools/paper-status-lookup/app.mjs';

const snapshot = [
  ['A study of copper', 0, 0, '2025-06-01', '10.1234/abc.1', 123, '10.5678/corr.1', 456],
  ['A study of copper', 0, 1, '2025-06-02', '10.1234/abc.1', 123, '10.5678/rein.1', 457],
  ['Notes on iron', 1, 0, null, '10.2345/iron', null, null, null],
];

 test('recognizes DOI identifiers in bare, prefixed, and resolver forms', () => {
  for (const text of ['10.1234/ABC.1', 'doi:10.1234/AbC.1', 'https://doi.org/10.1234/AbC.1',
    'http://dx.doi.org/10.1234/AbC.1', 'https://doi.org/10.1234/foo%2Fbar']) {
    assert.equal(parseQuery(text).field, 4, text);
  }
  assert.equal(parseQuery('https://doi.org/10.1234/AbC.1').value, '10.1234/abc.1');
  assert.equal(parseQuery('https://doi.org/10.1234/foo%2Fbar').value, '10.1234/foo/bar');
  assert.equal(parseQuery('10.1234/invalid space'), null);
});

test('recognizes PMIDs and public PubMed URL forms', () => {
  for (const text of ['123', 'PMID: 123', 'https://pubmed.ncbi.nlm.nih.gov/123/',
    'https://pubmed.ncbi.nlm.nih.gov/123/?utm=x', 'https://www.ncbi.nlm.nih.gov/pubmed/123']) {
    assert.deepEqual(parseQuery(text), { field: 5, value: 123 }, text);
  }
  assert.equal(parseQuery('PMID: 0'), null);
  assert.equal(parseQuery('https://pubmed.ncbi.nlm.nih.gov/not-a-number/'), null);
});

test('searches exact original-paper DOI and PMID across every notice', () => {
  assert.equal(searchRecords(snapshot, parseQuery('10.1234/abc.1')).length, 2);
  assert.equal(searchRecords(snapshot, parseQuery('123')).length, 2);
  assert.equal(searchRecords(snapshot, parseQuery('456')).length, 0);
});

test('matches title terms without treating the search as a paper-status classifier', () => {
  assert.deepEqual(searchRecords(snapshot, parseQuery('COPPER study')),
    snapshot.slice(0, 2));
  assert.equal(searchRecords(snapshot, parseQuery('absent phrase')).length, 0);
  assert.equal(searchRecords(snapshot, parseQuery('   ')).length, 0);
});

test('normalized title search preserves term boundaries, compatibility forms and marks', () => {
  const rows = [['ＡＢＣ—def, Foo/bar'], ['abcDEF'], ['漢語：研究'], ['cafe\u0301']];
  assert.deepEqual(searchRecords(rows, parseQuery('abcdef')), [rows[1]]);
  assert.deepEqual(searchRecords(rows, parseQuery('abc DEF bar')), [rows[0]]);
  assert.deepEqual(searchRecords(rows, parseQuery('研究 漢語')), [rows[2]]);
  assert.deepEqual(searchRecords(rows, parseQuery('CAFÉ')), [rows[3]]);
});
