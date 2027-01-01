import renderAiRadarCitationTxt from '../../../ai-radar-citation.js';
import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsBrowserOnnxPayloadLlmsTxt({ page, site } = {}) {
  return `${renderAiRadarCitationTxt({
    page,
    site,
  })}

## Compare download sizes

Match the Hub task, repository and data type before comparing \`payload_bytes\`. The total includes the model repository files for that loading path. Count application JavaScript and the WASM runtime separately. The file sizes do not give load times or browser memory use.

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'browser-onnx-payload',
  },
)}
`;
}
