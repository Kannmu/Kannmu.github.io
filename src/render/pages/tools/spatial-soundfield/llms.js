export default function renderPagesToolsSpatialSoundfieldLlmsTxt({ site } = {}) {
  return `# Spatial Soundfield | 空间声场

Spatial Soundfield runs in your browser in English or Simplified Chinese. Choose a room and drag sound sources around the listener, who faces the top of the map. You can change how wide each sound is with Sound spread and watch its output level on the Live map. The library includes two separate café recordings, rain, noise and soft instrument sounds.

The tool calibrates each source's level before applying distance and room effects. Click a source to edit it. Outside the window muffles that sound, and Brightness changes its tone. Press Delete in its settings to remove the source, or use Clear all sounds to empty the field.

You can import audio, save scenes and set a focus timer. Imported stereo recordings keep both channels and stay in the local browser. Share links include built-in sounds and their scene settings. New links use v4, and the tool still opens earlier link formats. Imported recordings, output mode and headphone calibration stay on the listening device.

- [English tool](${new URL('/tools/spatial-soundfield/', site.url).href})
- [简体中文工具](${new URL('/tools/spatial-soundfield/zh/', site.url).href})
- [Recording credits and licenses](${new URL('/tools/spatial-soundfield/samples/credits.html', site.url).href})
- [Tools catalog (JSON)](${new URL(site.tool_catalog_path ?? '', site.url).href})

## Browser actions

In a browser with WebMCP support, call \`kannmu_spatial_soundfield_read_scene\` with the \`#s=\` fragment from a share link. It returns scene settings and the positions and levels of the built-in sounds. It does not play audio, read your saved mix or import files.
`;
}
