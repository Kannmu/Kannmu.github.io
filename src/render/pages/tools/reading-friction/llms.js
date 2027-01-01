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

Each mark suggests a passage to review. The six checks draw on the feature families in Clark, Martin and Mahowald. The checker uses possible parts of speech, checks how a phrase is used in context, looks for a long gap between a subject and its verb, and relies on examples found in fixed samples of general and technical English. It treats phrases missing from those samples as unknown and protects established technical terms. The paper used dependency parses, external classification, unattested pairs, and a smoothed trigram model. This tool uses simpler rules that run in the browser. Use the counts to review the draft. The tool does not determine who wrote it.

After checking a draft, you can copy a revision prompt in English or Simplified Chinese to an AI or agent chat. The prompt includes the six editing rules and a Markdown table that quotes the exact marked passages. It includes neither line numbers nor the full draft. If the chat needs the draft, supply it separately. The tool checks the text on your device and does not send the draft to a text service.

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
