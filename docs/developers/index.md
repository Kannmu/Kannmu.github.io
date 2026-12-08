---
layout: page
title: Kannmu public data API
description: Read the tools and games catalogs, site search index, research profile, and a GGUF dataset over HTTPS.
lang: en
translation_key: developers
permalink: /developers/
ads: false
---

[简体中文]({{ '/developers/zh/' | relative_url }}){: lang="zh-CN" hreflang="zh-CN"}

Use `GET` to read a full JSON snapshot. No account, API key, or query parameters are needed. Filter the results in your client.

## Endpoints

- [`/tools/catalog.json`]({{ '/tools/catalog.json' | relative_url }}) returns `groups` and `tools`. Each tool has an `id` and page `url`. Tools that publish data may include `resources.data`.
- [`/games/catalog.json`]({{ '/games/catalog.json' | relative_url }}) returns `groups` and `games`. Use `localized_urls` for translated game pages when available.
- [`/gyms/catalog.json`]({{ '/gyms/catalog.json' | relative_url }}) returns `groups` and `gyms`, with links to each gym's protocol and schema where available.
- [`/search.json`]({{ '/search.json' | relative_url }}) indexes articles, tools, games, gyms, and portfolio projects. Filter by `type` and `lang`, and group translations by `note`. Only article entries use `note` as the original article path.
- [`/tools/gguf-size-planner/data.json`]({{ '/tools/gguf-size-planner/data.json' | relative_url }}) returns GGUF file sizes and source links. Read `rows[].cells.total_bytes` for package size and `updated_at` for the snapshot time.
- [`/about/profile.json`]({{ '/about/profile.json' | relative_url }}) returns the research profile, including `research_topics`, `publication_counts`, and `publications`.

## Try the tools catalog

<pre tabindex="0" role="region" aria-label="Tools catalog curl example"><code>curl -fsS https://kannmu.com/tools/catalog.json</code></pre>

## Machine discovery

- [API catalog (RFC 9727)]({{ '/.well-known/api-catalog' | relative_url }}) links each endpoint to its specification and guide.
- [OpenAPI 3.1 JSON]({{ '/developers/openapi.json' | relative_url }}) describes requests and response fields.
- [Agent Skills index]({{ '/.well-known/agent-skills/index.json' | relative_url }}) lists the skill for finding catalog entries and datasets. Compare the downloaded artifact’s SHA-256 with `digest` before loading it.
