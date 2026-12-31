---
title: "The ONNX graph is 109 KB. Where are the other 30 MB?"
lang: en
date: 2026-12-31
permalink: /en/browser-onnx-payload/
translation_key: browser-onnx-payload-article
original_post: /zh/2026/12/31/browser-onnx-payload/
project_page: /tools/browser-onnx-payload/
---

The first time I opened the file list for `onnx-community/all-MiniLM-L6-v2-ONNX`, I read the `.onnx` entry and relaxed. For the `q4f16` profile the graph is 109,149 bytes. A hundred kilobyte model is nothing; it can go on any page without a second thought.

Then I ran it through Transformers.js, opened the network tab, and saw a number from a different universe.

## Walking through the lookup

In the tool I set three fields: Hugging Face task to sentence similarity, repository to `onnx-community/all-MiniLM-L6-v2-ONNX`, data type to `q4f16`. The row comes back with four numbers:

- graph: 109,149 bytes
- matching external weights: 29,826,048 bytes
- configuration and tokenizer: 536,065 bytes
- total model files: 30,471,262 bytes, roughly 30.47 MB in decimal units

![browser-onnx-payload in action](/img/articles/browser-onnx-payload/screenshot.webp)

That is nearly three hundred times more. The gap is the loading path. A `q4f16` graph is small because it isn't self-contained: the actual parameters live in a separate external weights file, and the runtime picks it up through a reference inside the graph. If you budget from the `.onnx` row alone, you leave the biggest file out of the manifest.

## Why a directory listing is not enough

The tool doesn't count files in a repository and sum their sizes. It follows the Transformers.js v3.8.1 loader: task and data type determine which graph will be selected, that graph points to its matching external weights, and the path also pulls in the config and tokenizer it needs. Every file size comes from a pinned Hugging Face commit, so rows stay comparable even after the upstream repository moves.

That matters most when you compare data types inside one repository. Weight filenames, whether weights are stored externally at all, and which config file gets used can all change with the data type or loading path. Two entries from the same repo can mean very different first downloads. A manifest that only lists `.onnx` files will mislead you on both.

## What the 30.47 MB leaves out

The total covers only files in the model repository. To make the page work, the browser also downloads your own application code and a WASM runtime, and those requests are not in the number. The table also says nothing about load time or memory use, which depend on the network, cache state, and how the browser maps the weights into memory.

So I treat it as a pre-ship checklist, not a performance forecast. Pick the task, repository, and data type, then check whether the total fits your first-load asset budget. Before shipping, clear the browser cache and do one cold load, and compare what the network panel actually requests with the table. That cold run is the experience a first-time visitor gets.
