export default function renderSiteWebmcpHtml({ site } = {}) {
  return `<script>
(() => {
  if (!('modelContext' in document) || typeof document.modelContext?.registerTool !== 'function') return;
  const context = document.modelContext;
  const registration = import(${JSON.stringify(String('/js/site-webmcp.js' + '?v=') + String(site.asset_versions?.site_webmcp_js ?? '')) ?? ''})
    .then(({ installWebMCP }) => installWebMCP({
      root: ${JSON.stringify('/') ?? ''},
      canonical: ${JSON.stringify(site.url ?? null) ?? ''},
      catalog: ${JSON.stringify(site.tool_catalog_path ?? null) ?? ''}
    }))
    .catch(() => {});
  try { context.waitForToolsUntil?.(registration); } catch { /* Optional during the trial. */ }
})();
</script>
`;
}
