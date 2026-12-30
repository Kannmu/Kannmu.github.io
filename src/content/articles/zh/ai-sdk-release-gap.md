---
title: "两个 SDK 相差 174 天，能看出哪个先加功能吗？"
lang: zh-CN
date: 2026-12-31
permalink: /zh/2026/12/31/ai-sdk-release-gap/
translation_key: ai-sdk-release-gap-article
project_page: /tools/ai-sdk-release-gap/zh/
---

在 2026 年 12 月 23 日 UTC 的快照里选 Replicate。npm 的 `replicate` 1.4.0 发布于 2025 年 11 月 17 日；PyPI 的 `replicate` 1.0.7 最早一份未撤回文件在 5 月 27 日上传。按 UTC 时间戳相减，每 24 小时算一天，结果是 173.9819 天，JavaScript 较晚发布。

PyPI 用所选版本现存未撤回文件里最早的合格上传时间。比如后来补传一个 Wheel，只要之前的源码包还在且没撤回，起算时间就不变。npm 则有版本本身的发布时间。两端都是先选符合条件的最高稳定版本，再从各自的登记里取时间，不挑最近上传的那份文件来比。

给 Node 应用和 Python 作业排升级计划时，直接查两边的更新日志，看你要的功能分别从哪个版本开始有。表里比的是两次发布，不会替你把同一项功能的上线日期配成一对。
