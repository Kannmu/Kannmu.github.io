import renderToolQueryContextTxt from '../../../tool-query-context.js';
export default function renderPagesToolsTactileFieldLlmsTxt({ page, site } = {}) {
  return `# Tactile Field | 触场

> Use a short code to open a physical toy. Follow its gesture hint to set it in motion.

- [Play in English](https://kannmu.com/tools/tactile-field/)
- [简体中文](https://kannmu.com/tools/tactile-field/zh/)
- [Capability manifest](./info.json)

## Play and share

Open either language route with a fragment such as \`#V-4K9P2\`. Sharing the link lets someone start with the same toy. A valid code starting with X, M, L, G, K, P or S maps to a canonical V- code. Each old link or saved favorite always opens the same replacement toy. The code describes its initial setup. The pose reached during play stays in the current session.

Tab to the toy and use the arrows to choose a target. Press Enter to touch it, or hold Enter and use the arrows to drag. Space opens the next toy, R remixes it, F toggles a favorite and M mutes sound. Favorites, recent codes and settings stay in this browser. Sound is synthesized locally after interaction. On HTTPS or localhost, play works offline once the service worker has cached the app.

## Machine reference

The \`engines\` array in the manifest lists four simulation types by ID and English and Chinese labels: \`cascade\`, \`linkage\`, \`billiard\` and \`sculpture\`. Each code selects an engine, a prototype within that engine, a suggested gesture and three integer axes (\`shape\`, \`form\`, \`law\`) from 0 through 1023. An engine can produce many starting toys. Unknown or malformed codes are invalid lookup inputs.

On the site, the optional read-only WebMCP action \`tactile_field_describe_seed\` accepts a current or older code without \`#\`. It returns the canonical V- code, its prefix (\`family\`), material, background color, engine, prototype, gesture, bilingual name and hint ([English, 简体中文]), and the shape, form and law axes. A lookup leaves the current toy and favorites in place.

${renderToolQueryContextTxt(
  {
    page,
    site,
  },
  {
    id: 'tactile-field',
  },
)}
`;
}
