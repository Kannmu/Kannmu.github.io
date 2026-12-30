---
title: "The ONNX graph is 109 KB. Where are the other 30 MB?"
lang: en
date: 2026-12-31
permalink: /en/browser-onnx-payload/
translation_key: browser-onnx-payload-article
original_post: /zh/2026/12/31/browser-onnx-payload/
project_page: /tools/browser-onnx-payload/
---

The `q4f16` profile for `onnx-community/all-MiniLM-L6-v2-ONNX` has one graph and one external weight file. Look up that repository and data type in the November 29, 2026 UTC snapshot. The graph takes 109,149 bytes, the weights take 29,826,048, and configuration and tokenizer files add 536,065. That’s 30,471,262 bytes of model files, about 30.47 MB using decimal units.

## Check the path before you promise a download size

The inventory follows Transformers.js v3.8.1 at a pinned Hub revision. It uses the task and data type to identify the graph files, matches the external weights to them, and includes the configuration the loader needs. A different data type or loading path can select different files even in the same repository.

For a web demo, compare that total against your asset budget, then test a cold load with the browser cache empty. The page measures files in the model repository; separately budget for the application and its JavaScript and WASM runtime.
