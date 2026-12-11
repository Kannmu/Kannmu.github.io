import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsTextFileMergerLlmsTxt({ page, site } = {}) {
  return `# Text File Merger | 文本文件合并器

Use Text File Merger to combine local text, source code, Word, JSON and JSON Lines into one file. Add files, folders or pasted text, arrange the cards, then preview the complete merge. Export Markdown, TXT, DOCX, JSON or JSONL.

Markdown and Word can use file-name headings and normalize their heading levels. Choose a separator preset or use a template with {name}, {path}, {index}, {ext} and {lang}. JSON and JSONL retain one name/content record per source file. A JSON source stays structured, a JSONL source becomes an array, and other files become text.

- [English tool](${new URL('/tools/text-file-merger/', site.url).href})
- [简体中文工具](${new URL('/tools/text-file-merger/zh/', site.url).href})
- [Output formats and merge options (JSON)](${new URL('/tools/text-file-merger/data.json', site.url).href})

File contents are processed in the browser. The public JSON describes the tool’s options; it does not contain input files or merged documents.

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'text-file-merger',
  },
)}

## Browser actions

In a browser with WebMCP support: \`kannmu_text_file_merger_merge\` merges text documents supplied to the browser action; it does not enumerate visitor files.
`;
}
