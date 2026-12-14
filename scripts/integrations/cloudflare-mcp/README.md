# Kannmu remote MCP

This is the thin Worker deployment for `https://mcp.kannmu.com/mcp`. It reuses
the Pages MCP handler and the built site directory as a static asset binding.
The Worker does not fetch upstream APIs and does not accept secrets. Its tools
only search the published catalog and read the five published JSON snapshots.

Build the site first, then deploy from the repository root:

```powershell
npm run build
npx wrangler deploy --config scripts/integrations/cloudflare-mcp/wrangler.toml
```

The custom domain in `wrangler.toml` requires the `mcp.kannmu.com` DNS zone to
be managed by the same Cloudflare account. Keep `/mcp` on POST with JSON and
leave the static discovery files available through the asset fallback.
