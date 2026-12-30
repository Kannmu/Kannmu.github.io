---
title: "两个文本合并后，为什么黏成了一行？"
lang: "zh-CN"
date: "2026-12-31"
permalink: "/zh/2026/12/31/text-file-merger/"
translation_key: "text-file-merger"
project_page: "/tools/text-file-merger/zh/"
---

用两个小文件试试：`a.txt` 写 `red`，`b.txt` 写 `blue`，两份都别在末尾换行。按这个顺序加到工具里，格式选 TXT，把「分隔符」和「文件名标题」都设为「不添加」。打开「合并预览」，两段会直接拼成 `redblue`。

如果只想让 `blue` 另起一行，可在 `a.txt` 末尾补一个换行。要让人看出每段来自哪个文件，就开「文件名标题」；在 TXT 里，文件名单独占一行，不带标题语法。要收在 Markdown 文档里的是源码，例如 `main.py`，则可开启「自动为代码添加围栏」，预览里会看到带语言标记的代码块。文件顺序一改，接缝也跟着变，下载前可以再看一次。
