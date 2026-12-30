---
title: "ONNX 计算图只有 109 KB，为什么要下 30 MB？"
lang: zh-CN
date: 2026-12-31
permalink: /zh/2026/12/31/browser-onnx-payload/
translation_key: browser-onnx-payload-article
project_page: /tools/browser-onnx-payload/zh/
---

做浏览器里的句子相似度演示，可以在表里搜 `onnx-community/all-MiniLM-L6-v2-ONNX`，对照 `q4f16` 那一行。按 2026 年 11 月 29 日 UTC 的快照，计算图是 109,149 字节，外置权重还有 29,826,048 字节。再加上配置和分词器的 536,065 字节，模型文件合计 30,471,262 字节，按十进制约 30.47 MB。

## 打包时按加载路径找文件

表按 Transformers.js v3.8.1 在 Hugging Face 固定提交上的加载路径统计。同个仓库换了数据类型或加载路径，挑中的计算图、配套权重和配置可能跟着变。只看文件列表里最显眼的 `.onnx`，就容易把权重留在打包清单外。

上线前用空缓存打开一次演示。表上的总量不含应用本身，也不含 JavaScript 和 WASM 运行库，这些请求要另计。
