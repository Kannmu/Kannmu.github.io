import assert from 'node:assert/strict';
import test from 'node:test';
import { compileJournalQuery, indexJournalIdentity } from '../../../public/tools/shared/journal-identity.mjs';
import { findJournals, indexJournals } from '../../../public/tools/oa-journal-finder/app.mjs';
import { filterCharges, indexCharges } from '../../../public/tools/journal-apc-compare/app.mjs';

const rows = [
  { id: 'clinic', title: ' Revista de Clínica ', alternate_title: '健康研究', online_issn: '1932-6203', print_issn: '0378-5955',
    subjects: ['Medicine: Medicine (General)', 'Medicine: Public health'], languages: ['Chinese'],
    apc_status: 'priced', apc_amounts: [{ currency: 'USD', amount: 150 }] },
  { id: 'idea', title: 'Ιδέα', alternate_title: '', online_issn: '1234-567x', print_issn: null,
    subjects: ['Social Sciences'], languages: ['Greek'], apc_status: 'none', apc_amounts: [] },
  { id: 'literal', title: 'Index 1234-567Y', alternate_title: '', online_issn: null, print_issn: '',
    subjects: [], languages: [], apc_status: 'unknown', apc_amounts: [] },
];

const identities = rows.map(indexJournalIdentity);
const find = (q) => {
  const matches = compileJournalQuery(q);
  return rows.filter((_, i) => matches(identities[i])).map(row => row.id);
};

const cases = [
  ['  ＣＬÍＮＩＣＡ  ', ['clinic']],
  ['de cli\u0301nica', ['clinic']],
  ['健康', ['clinic']],
  ['ΙΔΈΑ', ['idea']],
  ['ιδεα', []], // Accent marks on non-Latin scripts are not stripped.
  ['１９３２–６２０３', ['clinic']],
  [' 0378\u00a0 5955 ', ['clinic']],
  ['1234\u2011567X', ['idea']], // An ISSN-shaped identifier is matched without a checksum check.
  ['1932-620', []],
  ['1932−6203', []], // A mathematical minus is not Unicode dash punctuation.
  ['1234-567Y', ['literal']], // Malformed identifiers can still be literal title text.
  ['\u3000\t', ['clinic', 'idea', 'literal']],
];

test('indexes original and alternate titles and optional online/print identifiers separately', () => {
  assert.deepEqual(identities[0], { titles: ['revista de clinica', '健康研究'], issns: ['19326203', '03785955'] });
  assert.deepEqual(identities[1].issns, ['1234567X']);
  assert.deepEqual(identities[2].issns, []);
  assert.equal(compileJournalQuery('1234-567Y')({ titles: ['another journal'], issns: ['1234567Y'] }), false);
});

test('shares the same Unicode title and full ISSN matching across both tool exports', () => {
  const journals = indexJournals(rows);
  const charges = indexCharges(rows);
  for (const [q, ids] of cases) {
    assert.deepEqual(find(q), ids, q);
    assert.deepEqual(findJournals(journals, { q }).map(row => row.id), ids, q);
    assert.deepEqual(filterCharges(charges, { q }).rows.map(row => row.id), ids, q);
  }
  assert.strictEqual(findJournals(journals, { q: '健康', subject: 'Medicine', language: 'Chinese', apc: 'priced' })[0], rows[0]);
  assert.deepEqual(findJournals(journals, { q: '健康', language: 'Greek' }), []);
  assert.strictEqual(filterCharges(charges, { q: '19326203', currency: 'USD', min: '150', max: '150' }).rows[0], rows[0]);
  assert.deepEqual(filterCharges(charges, { q: '19326203', currency: 'USD', max: '149' }), { valid: true, rows: [] });
});
