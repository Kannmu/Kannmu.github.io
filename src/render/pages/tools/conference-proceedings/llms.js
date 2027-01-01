import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsConferenceProceedingsLlmsTxt({ page, site } = {}) {
  return `# Conference Proceedings Finder

> Find computer science conference proceedings by series, acronym, publication year, or research area. Each row links to the DBLP volume record, its table of contents, and one example paper from the volume.

- [English tool](https://kannmu.com/tools/conference-proceedings/)
- [简体中文](https://kannmu.com/tools/conference-proceedings/zh/)
- [Versioned JSON snapshot](https://kannmu.com/tools/conference-proceedings/data.json)
- [DBLP Knowledge Graph (CC0 1.0)](https://sparql.dblp.org/)
- [DBLP RDF schema](https://dblp.org/rdf/docu/)

## What the JSON contains

- \`updated_at\` is the UTC time when the snapshot last changed. \`coverage\` gives the rolling window of six publication years and counts volumes by year. \`record_count\` counts pairs of a volume and its table of contents.
- \`series\` lists the DBLP conference stream ID and title, short name, aliases, site-assigned subject area ID, source stream URI, and DBLP series index. \`areas\` gives the subject area labels in English and Simplified Chinese.
- \`records\` contains \`series_id\`, \`year\` (DBLP publication year of the volume), \`title\`, \`toc_url\`, \`volume_url\`, \`indexed_count\`, \`sample_url\`, and \`sample_title\`.
- \`indexed_count\` counts distinct \`dblp:Inproceedings\` URIs. An entry counts if \`dblp:listedOnTocPage\` points to the volume's table of contents and \`dblp:publishedAsPartOf\` points to its \`dblp:Editorship\` record (BibTeX type \`Proceedings\`). The example paper is the matching record with the smallest DBLP URI. A series can have several volumes in a year, including companion or workshop volumes with their own records.
- Use \`q\` (search), \`series\` (stream ID), \`year\`, and \`area\` (subject ID) in the URL to share a filter. For example, see [NeurIPS 2025](https://kannmu.com/tools/conference-proceedings/?series=nips&year=2025).

简中：\`year\` 是 DBLP 记录的卷出版年。\`indexed_count\` 统计 DBLP 归到这一卷、并列在这一卷目录中的记录。\`toc_url\`、\`volume_url\` 和 \`sample_url\` 分别指向目录、卷记录和同卷的论文样本。

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'conference-proceedings',
  },
)}
`;
}
