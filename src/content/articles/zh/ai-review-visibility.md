---
title: "DBLP 指向 OpenReview，能找到公开评审吗？"
lang: zh-CN
date: 2026-12-31
permalink: /zh/2026/12/31/ai-review-visibility/
translation_key: ai-review-visibility-article
project_page: /tools/ai-review-visibility/zh/
---

在工具里筛 ICLR、2024 年。2026 年 11 月 29 日 UTC 的快照显示，100 篇样本都收录了 `openreview.net` 入口，DBLP 明确填写 DOI 的记录却是 0 条。前一个数字只说链接指向哪里；后一个数字也不能用来断定这些论文没有 DOI。

点表里的链接能打开原 DBLP 查询。工具只看搜索返回的前 100 条，核对会议、年份、`conf/iclr/` 路径和论文类型。这个样本按搜索返回顺序选，不是随机抽取。每篇论文在同一电子版链接域名下计一次，如果收录了两个域名，就会出现在两行各自的篇数里。样本量和明确 DOI 数仍按会议年份统计，不要把各行的数字累加。

想收集公开评审意见，得进论文页确认评论是否能打开。表不读取目标站点的评论和权限。
