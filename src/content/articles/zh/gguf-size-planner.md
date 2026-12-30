---
title: "GGUF 有 12 个分片，磁盘要留多少空间？"
lang: zh-CN
date: 2026-12-31
permalink: /zh/2026/12/31/gguf-size-planner/
translation_key: gguf-size-planner-article
project_page: /tools/gguf-size-planner/zh/
---

硬盘还剩 5 GiB，Qwen2.5-72B-Instruct 的 Q4_K_M 最大单片约 3.72 GiB，放得下吗？只放一片可以，整套不行。查 2026 年 11 月 29 日 UTC 的快照，这一行的 12 个分片合计 44,010,465,472 字节。除以 1,073,741,824，约是 40.99 GiB。

## 进下载目录怎么找齐

在表里搜 `Qwen2.5-72B-Instruct`，打开 Q4_K_M 那一行指向的 Hugging Face 提交。首片文件名以 `00001-of-00012.gguf` 结尾，后面还有 11 片。检查同一目录里文件名前缀和 `of-00012` 是不是一致，缺片别从别的提交凑。碰到多模态模型时，单列的视觉投影器也不算在这套编号文件里。

清出下载空间之后，还要看加载器把权重放在哪、要跑多长的上下文。40.99 GiB 是这组文件占多少磁盘空间，不是显存门槛。
