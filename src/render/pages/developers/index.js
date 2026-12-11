export default function renderPagesDevelopersIndexMd({} = {}) {
  return `
<a href="/developers/zh/" lang="zh-CN" hreflang="zh-CN">简体中文</a>

Use \`GET\` to read a full JSON snapshot. No account, API key, or query parameters are needed. Filter the results in your client.

<details>
<summary class="panel-key">Endpoints</summary>

- [\`/tools/catalog.json\`](/tools/catalog.json) returns \`groups\` and \`tools\`. Each tool has an \`id\` and page \`url\`. Tools that publish data may include \`resources.data\`.
- [\`/games/catalog.json\`](/games/catalog.json) returns \`groups\` and \`games\`. Use \`localized_urls\` for translated game pages when available.
- [\`/gyms/catalog.json\`](/gyms/catalog.json) returns \`groups\` and \`gyms\`, with links to each gym's protocol and schema where available.
- [\`/search.json\`](/search.json) indexes articles, tools, games, gyms, and portfolio projects. Filter by \`type\` and \`lang\`, and group translations by \`note\`. Only article entries use \`note\` as the original article path.
- [\`/tools/gguf-size-planner/data.json\`](/tools/gguf-size-planner/data.json) returns GGUF file sizes and source links. Read \`rows[].cells.total_bytes\` for package size and \`updated_at\` for the snapshot time.
- [\`/about/profile.json\`](/about/profile.json) returns the research profile, including \`research_topics\`, \`publication_counts\`, and \`publications\`.

</details>

<details>
<summary class="panel-key">Try the tools catalog</summary>

<pre tabindex="0" role="region" aria-label="Tools catalog curl example"><code>curl -fsS https://kannmu.com/tools/catalog.json</code></pre>

</details>

<details>
<summary class="panel-key">Machine discovery</summary>

- [API catalog (RFC 9727)](/.well-known/api-catalog) links each endpoint to its specification and guide.
- [OpenAPI 3.1 JSON](/developers/openapi.json) describes requests and response fields.
- [Agent Skills index](/.well-known/agent-skills/index.json) lists the skill for finding catalog entries and datasets. Compare the downloaded artifact’s SHA-256 with \`digest\` before loading it.

</details>

`;
}
