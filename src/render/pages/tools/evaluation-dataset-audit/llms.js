import renderAiRadarCitationTxt from '../../../ai-radar-citation.js';
import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsEvaluationDatasetAuditLlmsTxt({ page, site } = {}) {
  return `${renderAiRadarCitationTxt({
    page,
    site,
  })}

## Read the row counts

* \`rows\` in \`rows[].cells\` is the total number of rows in the splits served by Dataset Viewer. The dataset card may give a total that covers more examples.
* \`split_rows\` groups counts by split name across all configurations. To check the count for one configuration, follow \`rows[].url\` to the Hugging Face dataset and select that configuration and split in Dataset Viewer.
* For a gated repository, the snapshot keeps the Hub's license and gate fields but leaves \`rows\`, \`configs\`, \`splits\`, and \`split_rows\` as \`null\`. The collector queries Dataset Viewer anonymously only for ungated repositories. A numeric zero is a measured count; \`null\` means no count is available.

简中：\`split_rows\` 会合计各配置下的同名拆分。只用一个配置时，请到数据集查看器核对该配置下的拆分行数。受限仓库的行数字段为 \`null\`，表示没有查询到行数。

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'evaluation-dataset-audit',
  },
)}
`;
}
