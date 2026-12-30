---
title: "一次故障从哪一刻开始计时？"
lang: zh-CN
date: 2026-12-31
permalink: /zh/2026/12/31/ai-status-recovery/
translation_key: ai-status-recovery-article
project_page: /tools/ai-status-recovery/zh/
---

如果工作台卡住了，可以用状态页对照自己的请求日志。在 2026 年 12 月 30 日 UTC 的快照里，搜索 `Claude Cowork`，找到 Anthropic 在 12 月 27 日通报网页端 Claude Code 和 Claude Cowork 部分会话无响应的那一行。创建时间是当天 11:21:30.516 UTC，通报恢复是 13:14:16.690 UTC。把两者相减并换算成分钟，页面报 112.77 分钟。

## 哪些事件进中位数

窗口看创建日期：截至刷新时最近 30 个 UTC 日历日期，只认各公开列表里的记录。窗口之前创建、窗口里才恢复的事件不进表；进了表却还没结案，或起止时间无法组成有效区间，也不进用时中位数。

112.77 分钟是这条通报所记录的间隔。会话可能提前就出错，也可能只在其中一小段失去响应。点开原通报核对组件，再和自己日志里的失败时间对在一起。
