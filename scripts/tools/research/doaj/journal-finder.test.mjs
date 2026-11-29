import assert from 'node:assert/strict';
import test from 'node:test';
import {findJournals, indexJournals} from '../../../../docs/tools/oa-journal-finder/app.mjs';

const rows = [
  {title: 'Revista de Clínica', alternate_title: '健康研究', subjects: ['Medicine: Medicine (General)'],
    languages: ['Portuguese', 'Chinese'], online_issn: '1932-6203', print_issn: '0378-5955', apc_status: 'none'},
  {title: 'Open Sciences', alternate_title: '', subjects: ['Science: Biology', 'Medicine'],
    languages: ['English'], online_issn: '1234-567X', print_issn: null, apc_status: 'priced'},
];
const index = indexJournals(rows);

test('matches Unicode titles, alternate titles and both ISSN forms', () => {
  for (const q of ['clinica', '  Clínica ', '健康', '03785955', '1932–6203', '１９３２６２０３']) {
    assert.deepEqual(findJournals(index, {q}), [rows[0]]);
  }
  assert.deepEqual(findJournals(index, {q: '1234567x'}), [rows[1]]);
});

test('combines subject roots, manuscript language and APC status', () => {
  assert.deepEqual(findJournals(index, {subject: 'Medicine'}), rows);
  assert.deepEqual(findJournals(index, {subject: 'Medicine', language: 'Chinese', apc: 'none'}), [rows[0]]);
  assert.deepEqual(findJournals(index, {subject: 'Medicine', language: 'Chinese', apc: 'priced'}), []);
});
