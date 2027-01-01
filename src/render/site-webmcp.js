export default function renderSiteWebmcpHtml({ site } = {}) {
  return `<script>
(() => {
  if (document.documentElement.hasAttribute('data-article-frame')) return;
  // Notify the browser before the lazy import begins; registration stays in webmcp.mjs.
  const manager = window.toolManager;
  const context = typeof manager?.registerTool === 'function' ? manager : document.modelContext;
  if (typeof context?.registerTool !== 'function') return;
  const registration = import(${JSON.stringify(String('/js/site-webmcp.js' + '?v=') + String(site.asset_versions?.site_webmcp_js ?? '')) ?? ''})
    .then(({ installWebMCP }) => installWebMCP({
      root: ${JSON.stringify('/') ?? ''},
      canonical: ${JSON.stringify(site.url ?? null) ?? ''},
      catalog: ${JSON.stringify(site.tool_catalog_path ?? null) ?? ''},
      ttsVersion: ${JSON.stringify(site.asset_versions?.tts_runtime ?? '')}
    }))
    .catch(() => {});
  try { context.waitForToolsUntil?.(registration); } catch { /* Optional during the trial. */ }
})();
</script>
`;
}
