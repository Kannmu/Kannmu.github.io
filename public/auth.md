# Kannmu auth.md

Kannmu publishes public, read-only browser tools, research notes, catalogs, datasets, and an MCP endpoint for automated agents.

## Public access

The following resources need no account, registration, OAuth token, API key, or bearer credential.

- `GET https://kannmu.com/tools/catalog.json`
- `GET https://kannmu.com/games/catalog.json`
- `GET https://kannmu.com/gyms/catalog.json`
- `GET https://kannmu.com/search.json`
- `GET https://kannmu.com/about/profile.json`
- `GET https://kannmu.com/tools/gguf-size-planner/data.json`
- `POST https://kannmu.com/mcp` with the public MCP protocol

The API catalog at `https://kannmu.com/.well-known/api-catalog` and the developer guide at `https://kannmu.com/developers/` describe the public JSON interfaces.

The MCP server card at `https://kannmu.com/.well-known/mcp/server-card.json` describes the read-only tool endpoint. It does not create accounts, accept credentials, or change site data.

This document is the registration path for public agent access. No separate agent registration endpoint is required.
