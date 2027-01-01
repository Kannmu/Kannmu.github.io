---
title: "Browser ONNX downloads: MiniLM L6 file sizes"
lang: en
date: 2026-12-31
permalink: /en/browser-onnx-payload/
translation_key: browser-onnx-payload-article
original_post: /zh/2026/12/31/browser-onnx-payload/
project_page: /tools/browser-onnx-payload/
---

If you plan to run a sentence similarity model in a browser, you can look up which model files the browser will need. This article uses the `q4f16` version of `onnx-community/all-MiniLM-L6-v2-ONNX`. Its ONNX graph is about 109 KB. With the separate weights and the other files it needs, the model download is about 30.47 MB.

## Look up the `q4f16` file sizes

Open Browser ONNX Payload and find the filters below the bar chart. Set **Hub task** to **Sentence similarity**, choose `onnx-community/all-MiniLM-L6-v2-ONNX` under **Repository**, and set **Data type** to `q4f16`. The screenshot shows where to find the filters in the Chinese interface before any are applied.

![The Chinese Browser ONNX Payload page, with the table filters below the bar chart](/img/articles/browser-onnx-payload/screenshot.webp)

The matching row shows these sizes:

* **Graph bytes**: 109,149 bytes.
* **External weight bytes**: 29,826,048 bytes.
* **Config and tokenizer bytes**: 536,065 bytes.
* **Payload bytes**: 30,471,262 bytes, or about 30.47 MB in decimal units.

The graph describes how the model turns inputs into outputs. The weights are numbers learned during training that the model uses in those calculations. In this version the graph refers to a separate file for the weights. Transformers.js loads that file along with the graph. The external weights alone take up nearly 30 MB, and the total is about 279 times the size of the graph. The bar chart shows 29.06 MiB for the same entry because it uses binary units: 1 MiB is 1,048,576 bytes.

<div data-article-experience></div>

## Change the data type in the same repository

The table follows the way Transformers.js v3.8.1 loads models. For each row, the task, data type and repository configuration determine which `.onnx` files are used. The total also includes their matching external weights and the configuration and tokenizer files needed for that load. The tokenizer, for example, turns the input sentences into IDs the model can use. The file sizes come from a pinned Hugging Face revision, shown in the **Commit** column, so later changes to the repository do not affect that row.

Keep **Hub task** and **Repository** as they are and change **Data type** from `q4f16` to `fp16`. At the same commit, the `fp16` graph is 96,443 bytes, its external weights take up 45,087,744 bytes, and the model files total 45,720,252 bytes. In other repositories or loading paths, weight filenames, the use of external weights, and the configuration files needed can all vary. When budgeting a download, check the revision and use the **Payload bytes** column.

## Check the requests from your application

The 30.47 MB covers the model repository files used in this example. Count the application's JavaScript and the WASM runtime separately in your first load budget. The table does not measure load time or memory use. Load time depends on the network and cache, and memory use also depends on how the browser loads the weights.

Before deploying, clear the browser cache and open the Network panel in the developer tools. Then load the application and run a sentence similarity calculation. Check the requests for the graph, external weights, configuration and tokenizer, then look at the application scripts and WASM separately. When comparing with the table, first check that the application uses the same repository revision and data type. The transfer sizes in the Network panel and the file sizes in the table are different measurements.
