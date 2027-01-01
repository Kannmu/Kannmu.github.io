---
name: kannmu-public-data
description: Read Kannmu’s public tools and games catalogs, find a tool’s dataset, or cite a published data snapshot.
---

# Kannmu public data

1. Fetch the [tools catalog](https://kannmu.com/tools/catalog.json). In `tools`, find the entry with the matching `id` or `name`. Use `url` to open its page. If you need the Simplified Chinese page and `localized_urls["zh-CN"]` is present, use that link. For a game, fetch the [games catalog](https://kannmu.com/games/catalog.json) and look for the entry in `games` using the same fields.
2. Open `resources.context` to find the original source, license, snapshot date, record count and filter keys. If `resources.overview` is available, start there for summary figures and examples. Fetch `resources.data` only if you need the full snapshot. If that link is missing, give the tool’s page URL and say that its catalog entry has no dataset link. A static download returns the same file regardless of the URL query string. Apply the documented filters in your code after downloading it.
3. In the GGUF Size Planner’s [data snapshot](https://kannmu.com/tools/gguf-size-planner/data.json), read `rows[].cells`. Use `total_bytes` for the size of the whole package and `largest_shard_bytes` for the size of the largest file. Filter by `repo` and `variant` so you compare equivalent entries.
4. Give the matching item or result and link to its page or dataset. Include `updated_at` and the relevant `sources` or row `url` if available. Use the snapshot timestamp when you cite data. Use the catalog entry’s timestamp when you cite information from the directory.

Example with `curl` and `jq`, both optional:

```sh
curl -fsS https://kannmu.com/tools/catalog.json |
  jq -r '.tools[] | select(.id == "gguf-size-planner") | .resources.data'
```

Use `GET` without credentials. For response fields and other read-only interfaces, see the [developer guide](https://kannmu.com/developers/) or the [OpenAPI document](https://kannmu.com/developers/openapi.json).
