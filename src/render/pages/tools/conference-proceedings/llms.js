import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsConferenceProceedingsLlmsTxt({ page, site } = {}) {
  return `# Conference Proceedings Finder

> Look up indexed computer science conference proceedings volumes by series, acronym, publication year, or research area. Each record links to the DBLP volume, table of contents, and a paper linked to that volume.

- [English tool](https://kannmu.com/tools/conference-proceedings/)
- [简体中文](https://kannmu.com/tools/conference-proceedings/zh/)
- [Versioned JSON snapshot](https://kannmu.com/tools/conference-proceedings/data.json)
- [DBLP Knowledge Graph (CC0 1.0)](https://sparql.dblp.org/)
- [DBLP RDF schema](https://dblp.org/rdf/docu/)

## What the JSON contains

- \`updated_at\` is the UTC time of the last snapshot change. \`coverage\` gives the rolling six-publication-year window and volume counts by year. \`record_count\` counts volume/contents pairs.
- \`series\` lists the DBLP conference stream ID and title, short name, aliases, site-assigned subject area ID, source stream URI, and DBLP series index. \`areas\` gives English and Simplified Chinese labels.
- \`records\` contains \`series_id\`, \`year\` (DBLP publication year of the volume), \`title\`, \`toc_url\`, \`volume_url\`, \`indexed_count\`, \`sample_url\`, and \`sample_title\`.
- \`indexed_count\` counts distinct \`dblp:Inproceedings\` URIs on the volume's TOC (\`dblp:listedOnTocPage\`) that link to its \`dblp:Editorship\` volume record (BibTeX type \`Proceedings\`) via \`dblp:publishedAsPartOf\`. The example paper is the matching record with the smallest DBLP URI. A series can have multiple volumes in one year, including separately indexed companion or workshop volumes.
- Share a filter using \`q\` (search), \`series\` (stream ID), \`year\`, and \`area\` (subject ID), e.g. [NeurIPS 2025](https://kannmu.com/tools/conference-proceedings/?series=nips&year=2025).

简中：\`year\` 是 DBLP 记录的卷出版年；\`indexed_count\` 是同目录中明确关联到该卷的论文记录数。\`toc_url\`、\`volume_url\`、\`sample_url\` 分别指向目录、卷记录和同卷的论文样本。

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
