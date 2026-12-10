export default function renderPagesToolsSpatialSoundfieldLlmsTxt({ site } = {}) {
  return `# Spatial Soundfield | 空间声场

Spatial Soundfield is a browser tool for creating a headphone sound scene. Drag sounds closer or farther away, choose a room, adjust how far each sound spreads, and see its changing output level on the live map. The library includes two separately recorded café ambiences, rain, noise, and gentle instruments.

The listener faces forward while sources move around them. Source levels are calibrated before distance and room effects. Open a source and press Delete to remove it, or select Clear all sounds to empty the field. The Outside the window switch muffles a source, while Brightness changes its tone. Imported stereo recordings retain both channels.

The tool supports English and Simplified Chinese, a focus timer, local audio imports, saved scenes, and share links for built-in sounds. The share format is v4 and can read earlier links. Headphone calibration is stored on the listening device.

- [English tool](${new URL('/tools/spatial-soundfield/', site.url).href})
- [简体中文工具](${new URL('/tools/spatial-soundfield/zh/', site.url).href})
- [Recording credits and licenses](${new URL('/tools/spatial-soundfield/samples/credits.html', site.url).href})
- [Tools catalog (JSON)](${new URL(site.tool_catalog_path ?? '', site.url).href})

## Browser actions

In a browser with WebMCP support: \`kannmu_spatial_soundfield_read_scene\` parses a supplied scene; it does not play audio.
`;
}
