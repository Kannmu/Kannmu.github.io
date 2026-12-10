import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsLivecropLlmsTxt({ page, site } = {}) {
  return `# LiveCrop Lite

Kannmu, 2026. Release 3.0.0 compares photographs that are produced by cropping, rotating, or changing perspective. The model ranks the finished views and the browser shows up to three distinct results. It projects pixels with WebGPU when a device is available and uses a CPU path as a fallback. Photos are processed on the device.

- English tool: https://kannmu.com/tools/livecrop/
- Simplified Chinese tool: https://kannmu.com/tools/livecrop/zh/
- Preprint, *LiveCrop Lite: Automatic Photo Composition with Projective Search*: https://kannmu.com/tools/livecrop/livecrop-auto.pdf
- LaTeX source and figures: https://kannmu.com/downloads/livecrop-auto-3.0.0-tex.zip
- Release record and browser measurement: https://kannmu.com/tools/livecrop/auto-release.json
- Model, training data counts, and held-out evaluation: https://kannmu.com/tools/livecrop/auto-model.json
- Archived corner recovery experiment (2.0.0): https://kannmu.com/tools/livecrop/livecrop-quad.pdf
- Archived rectangle experiment (1.0.0): https://kannmu.com/tools/livecrop/livecrop-lite.pdf

The model learns from same-photograph pairs and from human ratings for shared GAIC rectangles. The model agreed with 69.78% of the rated pairs on the GAIC test. Its top-ranked rectangle averaged 3.466/5; the area and center rule averaged 3.700/5. The rotation and perspective metrics use weak preferences from held-out photographs.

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

In a browser with WebMCP support: \`kannmu_livecrop_rank_crops\` ranks supplied candidates; \`kannmu_livecrop_output_size\` estimates the output dimensions.
`;
}
