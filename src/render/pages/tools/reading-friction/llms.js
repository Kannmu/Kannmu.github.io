import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsReadingFrictionLlmsTxt({ page, site } = {}) {
  return `# Reading Friction | English Readability Checker

> An on-device readability checker for English text only. Paste an English draft or import one as plain text, Markdown or Word (.docx).

- [English interface](${new URL('/tools/reading-friction/', site.url).href})
- [简体中文界面](${new URL('/tools/reading-friction/zh/', site.url).href})
- [English rule definitions and examples](${new URL('/tools/reading-friction/rules.json', site.url).href})
- [Local word evidence](${new URL('/tools/reading-friction/evidence-words.v1.json.gz', site.url).href})
- [Local phrase evidence](${new URL('/tools/reading-friction/evidence-phrases.v1.json.gz', site.url).href})
- [Evidence sources and licenses](${new URL('/tools/reading-friction/evidence-sources.txt', site.url).href})
- [Clark, Martin and Mahowald, arXiv:2610.29162v1](https://arxiv.org/abs/2610.29162v1): section 3.1 defines the six English feature families; Appendix B describes parser and n-gram methods.
The regression tests use [recent arXiv computer science abstracts](https://arxiv.org/list/cs/recent) and separately authored synthetic controls.

## Interpretation

Marks are local editing suggestions for English text. The six checks follow candidate feature families in Clark, Martin and Mahowald. The implementation uses POS candidates, contextual phrase gates, a long subject-to-verb gap, and positive evidence from pinned general and technical samples. A missing phrase is unknown, not rare. Established technical terms are protected. The original paper used dependency parses, external classification, unattested pairs and a smoothed trigram model, while this browser editor uses a smaller reproducible local approximation. Counts describe this draft, not its author.

After a check, copy an English or Simplified Chinese revision prompt into an AI or agent chat. The prompt contains the six editing rules and a Markdown table that identifies issues by their exact marked passages, without line numbers or the full draft. Provide the draft separately if the agent does not already have it. The tool does not send the draft to a text service.

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'reading-friction',
  },
)}

## Browser actions

In a browser with WebMCP support: \`kannmu_reading_friction_check\` evaluates only the English text supplied to the action, in the browser.
`;
}
