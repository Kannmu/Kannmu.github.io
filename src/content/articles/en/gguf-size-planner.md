---
title: "How much disk space does a split GGUF download need?"
lang: en
date: 2026-12-31
permalink: /en/gguf-size-planner/
translation_key: gguf-size-planner-article
original_post: /zh/2026/12/31/gguf-size-planner/
project_page: /tools/gguf-size-planner/
---

Someone showed up with an old box and 5 GiB of free space after clearing caches. Could it hold Qwen2.5-72B-Instruct at Q4_K_M? I pointed at the filename instead: `00001-of-00012.gguf`. That suffix answers the question before you download anything. Twelve shards, and you're looking at the first. In the November 29, 2026 UTC snapshot, the twelve files for that row add up to 44,010,465,472 bytes, which is about 40.99 GiB. The largest shard is about 3.72 GiB. So 5 GiB holds any single file, but not the set.

That gap is why I built the planner. On Hugging Face the shards sit as a dozen separate rows, and no line on the page says how much the whole package weighs. If you want to plan disk space, you add the numbers yourself and hope you didn't miss the last file. The table gives you two figures on purpose. Total bytes is the download. Largest single file is the biggest piece, which tells you the smallest amount of space a resumed download needs to survive.

![gguf-size-planner running](/img/articles/gguf-size-planner/screenshot.webp)

## Budget for the whole download

Open the tool and pick a repository and a variant. For `Qwen2.5-72B-Instruct` at Q4_K_M, read **Total bytes** for the package and **Largest file (bytes)** for the largest shard. Rows are grouped into a set only when the numbered files share a folder, a filename stem and the declared shard count. That grouping rule matters: mixed revisions produce files that look right in your file manager and fail when the loader stitches them together. The bar chart below compares Q4_K_M weights only, in GiB, so you can compare models at a glance. The table keeps the raw byte counts from Hugging Face file metadata and does no rounding.

## Keep the parts from one revision

The repository link opens the file or shard folder at the exact commit that was measured. If the first name ends in `00001-of-00012.gguf`, expect eleven more. Before you start the download queue, list the folder and check that all twelve names share the same stem and the same `of-00012` suffix. Fill a gap from that same folder only. A file with the same shard number from another commit or another quantisation can be a different size, and a stitched GGUF that is missing a byte will fail only when you load it.

Multimodal repositories often carry a separate vision projector. It is not one of the numbered shards, so the table gives it its own row. If your loader needs both, budget for both rows. If you only run the text path, you can skip the projector.

## Disk space is not a memory estimate

40.99 GiB says how much disk to clear, not whether inference will fit. Once downloaded, the weights get mapped into RAM or VRAM, and context length, the KV cache and how the runtime splits layers between CPU and GPU all change the real footprint. I keep the two checks separate: use the table to decide whether to free up disk, then look at the loader to see what your context length costs in memory. Mixing them usually means deleting files you didn't need to delete, or downloading forty gigabytes and discovering it won't run.

What I want next is a quantisation filter and a copy-all-filenames button, so a download script can verify a folder in one pass. For now the tool does one narrow job: before you download, know how big the package actually is.
