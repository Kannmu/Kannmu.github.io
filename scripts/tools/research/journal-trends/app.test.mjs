import {
  isSnapshot,
  matchesJournal,
  publicationRows,
  selectJournal,
} from '../../../../docs/tools/journal-output-trends/app.mjs';

const journals = [
  { title: 'Nature', aliases: [], issns: ['0028-0836', '1476-4687'], query_issn: '1476-4687', counts: [2, 3, 4] },
  { title: 'Science', aliases: [], issns: ['0036-8075', '1095-9203'], query_issn: '1095-9203', counts: [5, 6, 7] },
  { title: 'Cell', aliases: [], issns: ['0092-8674'], query_issn: '0092-8674', counts: [0, 1, null] },
];
const snapshot = { schema_version: 1, tool_id: 'journal-output-trends', years: [2020, 2021, 2022], journals, record_count: 3, default_journals: journals.map(({ query_issn }) => query_issn) };

if (!matchesJournal(journals[0], '0028 0836') || !matchesJournal(journals[2], 'cell')) throw new Error('search should match aliases and names');
if (matchesJournal(journals[0], 'plos')) throw new Error('search should reject unrelated journals');
if (JSON.stringify(selectJournal(['1476-4687', '1095-9203', ''], 2, '0092-8674')) !== JSON.stringify(['1476-4687', '1095-9203', '0092-8674'])) throw new Error('selection should fill third slot');
if (JSON.stringify(publicationRows([2020, 2021, 2022], journals, 2)) !== JSON.stringify([{ year: 2021, counts: [3, 6, 1] }, { year: 2022, counts: [4, 7, null] }])) throw new Error('range rows should preserve null');
if (!isSnapshot(snapshot)) throw new Error('valid snapshot should pass');
if (isSnapshot({ ...snapshot, journals: [{ ...journals[0], counts: [1] }, journals[1], journals[2]] })) throw new Error('short count series should fail');
console.log('app.mjs checks passed');
