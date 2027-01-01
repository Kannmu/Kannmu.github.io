import { entriesOf, fallback } from '../../lib/format.js';
export default function renderPagesLlmsTxt({ site } = {}) {
  let route;
  let output = '';
  output += `# Kannmu Blog & Tools

> Linhan Fan (范林涵, Kannmu) publishes human–computer interaction research, engineering notes, photography, and browser tools in English and Simplified Chinese.

Use the linked pages for original text, dates, methodology and limitations. English is the default; the Chinese entries below have their own URLs. Some tools require an external API key.

## Start here

- [Tools](${new URL('/tools/', site.url).href}): Browser calculators, photo layouts, image generation, model comparisons and travel planners.
- [工具箱](${new URL('/zh/tools/', site.url).href}): Simplified Chinese tool directory.
- [Spatial Soundfield](${new URL('/tools/spatial-soundfield/', site.url).href}): Place sounds around you with a two-dimensional mixer and listen on headphones. You can mix field recordings, generated noise, ambient tones and binaural beats. The tool also has a focus timer. [空间声场](${new URL('/tools/spatial-soundfield/zh/', site.url).href}).
- [Kannmu Dial](${new URL('/games/kannmu-dial/', site.url).href}): Spin a decision wheel in your browser. Use the built-in choices or paste in your own. [物理手感决策盘](${new URL('/games/kannmu-dial/zh/', site.url).href}).
- [Kannmu Skylight](${new URL('/tools/kannmu-skylight/', site.url).href}): Watch sunlight move through a generated room or set a focus timer. [素光窗](${new URL('/tools/kannmu-skylight/zh/', site.url).href}).
- [Kannmu Vector](${new URL('/tools/kannmu-vector/', site.url).href}): Draw and edit vector paths in your browser, then export your artwork. [极速矢量绘板](${new URL('/tools/kannmu-vector/zh/', site.url).href}).
- [Gyms](${new URL('/gyms/', site.url).href}): Reproducible AI evaluation environments. [中文](${new URL('/zh/gyms/', site.url).href}).
`;
  const items1 = entriesOf(site.data?.gyms?.gyms);
  for (const gym of items1) {
    output += `- [${gym?.copy?.name ?? ''}](${new URL(String('/gyms/' + String(gym?.id ?? '')) + '/', site.url).href}): ${gym?.machine?.summary ?? ''}
`;
  }
  output += `- [Browser games](${new URL('/games/', site.url).href}): Explore sandboxes, simulations and word games. [游戏目录](${new URL('/zh/games/', site.url).href}).
- [Infinite Castle](${new URL('/games/infinite-castle/', site.url).href}): Walk or fly in first person through timber halls lit by lanterns and across suspended bridges. The 3D castle is generated from a seed and extends out, up and down. [无限城](${new URL('/games/infinite-castle/zh/', site.url).href}).
- [Strata Courts](${new URL('/games/strata-courts/', site.url).href}): Explore white courtyards, stairs and bridges in first person. The 3D world is generated from a seed and keeps extending as you explore. [叠庭之城](${new URL('/games/strata-courts/zh/', site.url).href}) · [Field guide](${new URL('/games/strata-courts/guide/', site.url).href}) · [探索指南](${new URL('/games/strata-courts/zh/guide/', site.url).href}).
- [Research profile](${new URL('/about/', site.url).href}): Linhan Fan’s work on ultrasonic phased arrays, mid-air haptics, gaze interaction, and brain–computer interfaces. [学术主页](${new URL('/zh/about/', site.url).href}).
- [Article archive](${new URL('/archive/', site.url).href}): Engineering notes and research by year and topic.
- [Non-Euclidean Dimension](${new URL('/en/non-euclidean-dimension/', site.url).href}): Kannmu’s original science-fiction short story in English translation. [《非欧维度》中文原文](${new URL('/zh/2026/12/01/non-euclidean-dimension/', site.url).href}).
- [Photography](${new URL('/portfolio/', site.url).href}): Linhan Fan’s photography gallery. [摄影](${new URL('/zh/portfolio/', site.url).href}).

## Public interfaces

- [API catalog](${new URL('/.well-known/api-catalog', site.url).href}): Discover the public data APIs and their OpenAPI descriptions.
- [Developer docs](${new URL('/developers/', site.url).href}): Read public data without an account or API key.
- [Agent skills](${new URL('/.well-known/agent-skills/index.json', site.url).href}): Find and verify the site data, AI model, research and travel skills.
- [MCP server card](${new URL('/.well-known/mcp/server-card.json', site.url).href}): Search the site's public indexes from MCP clients.
- [Auth.md](${new URL('/auth.md', site.url).href}): Public agent access and registration information.

- [Research profile JSON](${new URL('/about/profile.json', site.url).href}): Bilingual biography, research projects, education, publications with DOIs, and patent counts.
- [Catalog JSON](${new URL(site.tool_catalog_path ?? '', site.url).href}): Stable tool IDs, two-level categories, per-tool update timestamps, canonical URLs and bilingual summaries.
- [Gyms catalog JSON](${new URL(site.gym_catalog_path ?? '', site.url).href}): Versioned evaluation environment entries.
`;
  const items2 = entriesOf(site.data?.gyms?.gyms);
  for (const gym of items2) {
    output += `- [${gym?.copy?.name ?? ''} protocol](${new URL(String(String('/gyms/' + String(gym?.id ?? '')) + '/') + String(gym?.machine?.context ?? ''), site.url).href}): Schemas, seeds, scoring and reproducibility.
`;
  }
  output += `- [Games catalog JSON](${new URL(site.game_catalog_path ?? '', site.url).href}): Game IDs, categories, playable URLs and bilingual summaries.
- [Data downloads](${new URL('/tools/datasets/', site.url).href}): Published data snapshots and their citation guides. [中文版](${new URL('/zh/tools/datasets/', site.url).href}).
`;
  const items3 = entriesOf(site.data?.tools?.tools);
  for (const tool of items3) {
    if (tool?.machine) {
      route = String('/tools/' + String(tool?.id ?? '')) + '/';
      route = fallback(tool?.url, route);
      output += `${
        tool?.machine?.context
          ? `- [${tool?.name ?? ''} guide](${new URL(String(route ?? '') + String(tool?.machine?.context ?? ''), site.url).href}): ${tool?.machine?.summary ?? ''}
`
          : ''
      }${
        tool?.machine?.overview
          ? `- [${tool?.name ?? ''} summary JSON](${new URL(String(route ?? '') + String(tool?.machine?.overview ?? ''), site.url).href}): The summary includes overall figures, filter options and a selection of records. Use the full snapshot to filter all records locally.
`
          : ''
      }${
        tool?.machine?.data
          ? `- [${tool?.name ?? ''} JSON](${new URL(String(route ?? '') + String(tool?.machine?.data ?? ''), site.url).href}): Current published data snapshot.
`
          : ''
      }${
        tool?.machine?.csv
          ? `- [${tool?.name ?? ''} CSV](${new URL(String(route ?? '') + String(tool?.machine?.csv ?? ''), site.url).href}): Tabular download.
`
          : ''
      }`;
    }
  }
  output += `- [Sitemap](${new URL('/sitemap.xml', site.url).href}): Indexable page URLs.
- [RSS feed](${new URL('/feed.xml', site.url).href}): Recently published articles.

## Optional paid API for agents

- [Unified catalog](${new URL(site.data.agent_catalog.path, site.url).href}): GET a single JSON index of tools, games and gyms, newest updates first, with bilingual summaries and resource links. ${Number(site.data.agent_catalog.amountMicroUSDC) / 1e6} USDC per request on Base mainnet (eip155:8453). For x402 v2, read PAYMENT-REQUIRED on HTTP 402, then retry with PAYMENT-SIGNATURE only if authorized to pay. The individual catalogs above remain free.

## Optional

- [Contact](${new URL('/contact/', site.url).href}): Corrections or questions about research and tools.
- [Privacy](${new URL('/privacy/', site.url).href}): Data handling, third-party services and advertising.
`;
  return output;
}
