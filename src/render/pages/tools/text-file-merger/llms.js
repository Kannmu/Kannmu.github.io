import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsTextFileMergerLlmsTxt({ page, site } = {}) {
  return `# Text File Merger | 文本文件合并器

Text File Merger combines local text, source code, Word, JSON and JSON Lines files. Add files, a folder or pasted text and put the cards in the order you want. Choose Markdown, TXT, DOCX, JSON or JSONL under File format, then open Preview merge to check the result before you download it.

Markdown and Word support file-name headings and can adjust heading levels. TXT places each file-name heading on a plain line. For TXT output, setting both Separator and File-name heading to None joins the text as it is, with no added line break. Choose a separator preset or use a template with {name}, {path}, {index}, {ext} and {lang}. Custom templates go before every file, including the first one.

JSON and JSONL output use one name/content record per source file. JSON input stays structured, JSONL input becomes an array, and other inputs become text.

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
