---
name: kannmu-public-data
description: Read Kannmu’s public tools and games catalogs, find a tool’s dataset, or cite a published data snapshot.
---

# Kannmu public data

1. Fetch the [tools catalog](https://kannmu.com/tools/catalog.json) and find an entry in `tools` by `id` or `name`. Use `url` for its page, or `localized_urls["zh-CN"]` when available and requested. For games, fetch the [games catalog](https://kannmu.com/games/catalog.json) and read `games` in the same way.
2. Read `resources.context` for the upstream source, license, snapshot date, record count and filter keys. Use `resources.overview` first when present; its aggregates and examples are not all the records. Fetch `resources.data` only when you need the full snapshot. If it is absent, return the tool's page URL and say that its catalog entry has no dataset link. Static downloads do not filter on URL query strings: apply the documented filters in code.
3. For the GGUF Size Planner, read `rows[].cells` from its [data snapshot](https://kannmu.com/tools/gguf-size-planner/data.json). Use `total_bytes` for the full package and `largest_shard_bytes` for the biggest individual file. Filter by `repo` and `variant` to compare equivalent entries.
4. Report the matching item or result with its page or dataset URL. Cite `updated_at` and the relevant `sources` or row `url` when they are available. Prefer the snapshot's timestamp for data and the catalog entry's timestamp for directory metadata.

Example with `curl` and `jq`, both optional:

```sh
curl -fsS https://kannmu.com/tools/catalog.json |
  jq -r '.tools[] | select(.id == "gguf-size-planner") | .resources.data'
```

Use `GET` without credentials. For response fields and other read-only interfaces, see the [developer guide](https://kannmu.com/developers/) or the [OpenAPI document](https://kannmu.com/developers/openapi.json).
