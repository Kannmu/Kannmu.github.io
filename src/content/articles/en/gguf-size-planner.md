---
title: "GGUF Size Planner: disk space for a full set of shards"
lang: en
date: 2026-12-31
permalink: /en/gguf-size-planner/
translation_key: gguf-size-planner-article
original_post: /zh/2026/12/31/gguf-size-planner/
project_page: /tools/gguf-size-planner/
---

This article uses the Q4_K_M variant of Qwen2.5-72B-Instruct to show how to check the disk space for the full GGUF download and find all the files on Hugging Face. You may first come across a filename ending in `00001-of-00012.gguf`. The `00001` marks it as the first shard, and `00012` tells you how many numbered files make up the set. That first file's size leaves out the other eleven.

## Read the total and the largest file size

In **Complete GGUF packages**, set **Repository** to `Qwen/Qwen2.5-72B-Instruct-GGUF` and **Variant** to `Q4_K_M`. You can also search the table for `Qwen2.5-72B-Instruct` to narrow down the list. To see the weights alone, set **Artifact** to **Model weights**. The screenshot shows where the filters are. It also shows Qwen2.5 72B at 40.99 GiB in the chart above the table.

![The Q4_K_M bar chart in GGUF Size Planner, with the table filters below it, shown in Chinese](/img/articles/gguf-size-planner/screenshot.webp)

In the November 29, 2026 UTC snapshot, that row shows 12 under **Files** and 44,010,465,472 under **Total bytes**. Divide the total by 1,073,741,824, the number of bytes in a GiB, to get about 40.99 GiB. **Largest file (bytes)** shows 3,995,005,888 bytes, or about 3.72 GiB. With 5 GiB free, you have room for any one shard, but the whole set takes more space. If you download the shards in batches or resume a partial download, use the largest file size to see how much space a full shard can take and account for the files already on disk.

The table keeps the exact byte counts from Hugging Face file metadata. The chart compares just the Q4_K_M model weights and shows the sizes in GiB. To check a different quantization, change **Variant** and read the row in the table.

<div data-article-experience></div>

## Get all the shards from one commit

The planner groups numbered files that share a folder, a filename prefix and a declared shard count. The link in the **Repository** column opens the single file or the folder of shards at the commit used for the size calculation.

Use **First file path** to locate the first shard before you download the set. For this variant, check for 12 files numbered from `00001-of-00012.gguf` through `00012-of-00012.gguf`, all with the same prefix and the same `of-00012.gguf` ending. If one is missing from your download, get it from the same folder and commit. A shard from another commit or quantization can have the same number and different contents. The mismatch may only show up when the loader tries to open the model.

Some multimodal models also need a vision projector, a separate file used to process image inputs. It has its own row in the table, apart from the numbered weight shards. If your loader needs both the projector and the weights, add the two totals. If you're working with text alone and your loader supports running without the projector, you can leave that file out.

## Check memory separately before running the model

The 40.99 GiB figure is the size of the weights on disk. At runtime, the loader can map the weights into system memory or put some or all of them in GPU memory, depending on your settings. Context length also affects memory use: as the model processes more text, the KV cache that holds intermediate results can grow. After checking disk space, check your loader's memory requirements for the context length you plan to use and the amount of the model you want to put on the GPU.
