---
layout: page
title: Kannmu 公共数据 API
description: 通过 HTTPS 读取工具和游戏目录、站内搜索索引、学术资料和 GGUF 数据集。
lang: zh-CN
translation_key: developers
permalink: /developers/zh/
ads: false
---

[English]({{ '/developers/' | relative_url }}){: lang="en" hreflang="en"}

用 `GET` 读取完整的 JSON 快照。无需账号、API 密钥或查询参数，可以在客户端筛选结果。

## 数据地址

- [`/tools/catalog.json`]({{ '/tools/catalog.json' | relative_url }}) 返回分组 `groups` 和工具列表 `tools`。每个工具都有 `id` 和页面地址 `url`。部分工具通过 `resources.data` 提供数据。
- [`/games/catalog.json`]({{ '/games/catalog.json' | relative_url }}) 返回分组 `groups` 和游戏列表 `games`。有译文时，可从 `localized_urls` 获取对应页面地址。
- [`/gyms/catalog.json`]({{ '/gyms/catalog.json' | relative_url }}) 返回分组 `groups` 和训练场列表 `gyms`，并列出可用的训练场协议和字段定义。
- [`/search.json`]({{ '/search.json' | relative_url }}) 收录文章、工具、游戏、训练场和作品。用 `type` 和 `lang` 筛选，用 `note` 归并不同语言版本。仅文章条目的 `note` 指向原文路径。
- [`/tools/gguf-size-planner/data.json`]({{ '/tools/gguf-size-planner/data.json' | relative_url }}) 返回 GGUF 文件大小和来源链接。`rows[].cells.total_bytes` 是文件包总字节数，`updated_at` 是快照时间。
- [`/about/profile.json`]({{ '/about/profile.json' | relative_url }}) 返回学术资料，包含研究主题 `research_topics`、论文计数 `publication_counts` 和论文列表 `publications`。

## 试读工具目录

<pre tabindex="0" role="region" aria-label="工具目录的 curl 示例"><code>curl -fsS https://kannmu.com/tools/catalog.json</code></pre>

## 自动发现

- [API 目录（RFC 9727）]({{ '/.well-known/api-catalog' | relative_url }}) 为各端点列出接口规范和使用指南。
- [OpenAPI 3.1 JSON]({{ '/developers/openapi.json' | relative_url }}) 描述请求和响应字段。
- [Agent Skills 索引]({{ '/.well-known/agent-skills/index.json' | relative_url }}) 列出用于查找目录条目和数据集的技能。加载技能前，先比对下载文件的 SHA-256 与 `digest`。
