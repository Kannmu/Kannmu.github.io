---
title: "能传图的模型路由，不一定能回文字"
lang: zh-CN
date: 2026-12-31
permalink: /zh/2026/12/31/ai-modality-map/
translation_key: ai-modality-map-article
project_page: /tools/ai-modality-map/zh/
---

打开模型模态地图，搜 `black-forest-labs/flux-3-1-image`。在 2026 年 12 月 30 日 UTC 的 OpenRouter 目录快照里，这条路由接收图像和文本，只列出图像输出。「输入模态」选「图像」，「输出模态」选「图像」，还能找到它；输出改成「文本」，它就被筛掉了。如果你的应用是给截图写说明，这条路由过不了第二个条件。

## 筛完输出，再核对参数

地图取的是 OpenRouter 全输出目录，一行对应精确到名称的路由，不是整个模型家族。`tools` 对应工具调用，`structured_outputs` 对应 JSON Schema 参数。示例路由两项都没列出；需要工具调用和固定返回格式时，得分别核对。

准备接入时，看看目录里的上下文上限和到期日，再用实际请求格式试一条。地图本身不发推理请求。
