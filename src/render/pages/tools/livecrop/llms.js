import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsLivecropLlmsTxt({ page, site } = {}) {
  return `# LiveCrop Lite

Kannmu, 2026. LiveCrop Lite 3.0.0 tries cropping, rotating and changing the perspective of the same photo. The model compares the results and the page shows up to three distinct options. For export, the browser maps four points on the original photo to the corners of the output image. It uses WebGPU for this step when available and the CPU otherwise. Photos are processed on the device.

- English tool: https://kannmu.com/tools/livecrop/
- Simplified Chinese tool: https://kannmu.com/tools/livecrop/zh/
- Preprint, *LiveCrop Lite: Automatic Photo Composition with Projective Search*: https://kannmu.com/tools/livecrop/livecrop-auto.pdf
- LaTeX source and figures: https://kannmu.com/downloads/livecrop-auto-3.0.0-tex.zip
- Release record and browser measurement: https://kannmu.com/tools/livecrop/auto-release.json
- Model, training data counts, and held-out evaluation: https://kannmu.com/tools/livecrop/auto-model.json
- Archived corner recovery experiment (2.0.0): https://kannmu.com/tools/livecrop/livecrop-quad.pdf
- Archived rectangle experiment (1.0.0): https://kannmu.com/tools/livecrop/livecrop-lite.pdf

The model learns from pairs of views of the same photo and from human ratings of rectangular crops in GAIC. On the GAIC test, the model agreed with 69.78% of the rated pairs. Its top-ranked rectangle averaged 3.466/5, and the rule based on area and center averaged 3.700/5. The rotation and perspective metrics use weak preferences from held-out photographs.

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'livecrop',
  },
)}

## Browser actions

In a browser with WebMCP support, \`kannmu_livecrop_rank_crops\` ranks candidate frames from the supplied image data, and \`kannmu_livecrop_output_size\` estimates the output dimensions from the supplied corners. Both actions take explicit input and cannot read the photos selected on the page.
`;
}
