---
title: "How much disk space does a split GGUF download need?"
lang: en
date: 2026-12-31
permalink: /en/gguf-size-planner/
translation_key: gguf-size-planner-article
original_post: /zh/2026/12/31/gguf-size-planner/
project_page: /tools/gguf-size-planner/
---

The first Qwen2.5-72B-Instruct Q4_K_M file ends in `00001-of-00012.gguf`. That suffix is useful before you download anything: it tells you to look for eleven more files. In the November 29, 2026 UTC snapshot, the 12 files from the pinned Hugging Face commit total 44,010,465,472 bytes, or about 40.99 GiB. The largest single shard is about 3.72 GiB. A target drive with 5 GiB free can take any one shard, but it can’t hold the set.

## Keep the parts from one revision

Search for `Qwen2.5-72B-Instruct` and use the Q4_K_M row. Open the linked folder and check that all twelve numbered files have the same stem and `of-00012` suffix. Don’t fill gaps with files from another commit. If you see a vision projector in the listing for a multimodal model, that’s a different artifact, not one of the numbered weight shards.

Disk space and inference memory answer different questions. Context length, the runtime and where it puts the weights all affect what fits in memory. Start with the file total for storage, and check the loader separately before committing to a download.
