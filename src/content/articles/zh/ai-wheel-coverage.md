---
title: "Linux ARM64 有 Wheel，为什么 pip 还说装不了？"
lang: zh-CN
date: 2026-12-31
permalink: /zh/2026/12/31/ai-wheel-coverage/
translation_key: ai-wheel-coverage-article
project_page: /tools/ai-wheel-coverage/zh/
---

拿容器里的 Python 3.9 试着装 `bitsandbytes` 0.51.0，就算 CPU 是 ARM64，也过不了 `>=3.10` 这项版本要求。在 2026 年 12 月 25 日 UTC 的快照里，这一行的 Linux ARM64 文件带 `manylinux_2_24_aarch64` 标签。它面向 glibc；如果你的 ARM64 容器用的是 musl，平台标签也对不上。

## 别把一整行当作一个文件

表里的 `py3-none` 来自发行版的 Python 和 ABI 标签汇总，不能靠它断定你要的那份文件兼容。点包名打开 PyPI 的文件列表，把架构、libc 和 Python 要求对到同一份文件上。

平台柱图不计 `any` 通用 Wheel。如果查到有源码包，那只是多了一个取得源码的入口，能否构建还得看本机环境。就算 Wheel 装好了，GPU 能不能跑也得单独验。
