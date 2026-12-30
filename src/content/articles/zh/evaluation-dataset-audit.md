---
title: "BoolQ 跑验证集，该按多少题准备？"
lang: zh-CN
date: 2026-12-31
permalink: /zh/2026/12/31/evaluation-dataset-audit/
translation_key: evaluation-dataset-audit-article
project_page: /tools/evaluation-dataset-audit/zh/
---

Hugging Face 卡片介绍了 15,942 条样本，核查表为什么只显示 12,697 行？以 2026 年 11 月 29 日 UTC 的快照为例，查看器实际提供 `train` 和 `validation` 两个拆分：9,427 加 3,270，正好是 12,697。评测代码若只读 `google/boolq` 的 `validation`，预算就按 3,270 条做，不用整个仓库的总数。

BoolQ 在这份快照里只有一个配置。别的数据集如果有两份都叫 `validation` 的拆分，核查表会把它们加在一起。点开查看器选定配置和拆分，才能核对代码加载的那一份。

许可证声明和访问门槛从 Hub 读，不从查看器推断。遇到有门槛的仓库，匿名核查不取行数，也不拿卡片里的数字填空。
