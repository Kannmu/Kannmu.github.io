---
title: "衍生模型换了许可标签，基础模型那一栏还要看吗"
lang: zh-CN
date: 2026-12-31
permalink: /zh/2026/12/31/model-license-trail/
translation_key: model-license-trail-article
project_page: /tools/model-license-trail/zh/
---

两栏都写 `other` 时，可以再看各自的自定义名称。工具从模型卡或 Hub 标签读许可 ID，两处都有就核对是否一致；比较时把自定义名称也算进去。就算名称相同，也没核对条款正文。

2026 年 11 月 29 日的快照里，`HuggingFaceH4/zephyr-7b-beta` 声明自己是 `mistralai/Mistral-7B-v0.1` 的微调版本。衍生仓贴 `mit`，基座仓贴 `apache-2.0`；两边当时都不用申请访问。这里能看到的是一层公开声明的微调关系，不是整条训练谱系。

如果你接着要分发权重，沿页面锁定的提交打开两份模型卡。有许可文件或卡片链接的话，一起读清适用范围。仓库里的权重和其他材料可能各用一套条款。
