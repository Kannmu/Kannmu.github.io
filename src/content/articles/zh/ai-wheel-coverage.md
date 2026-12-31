---
title: "Linux ARM64 有 Wheel，为什么 pip 还说装不了？"
lang: zh-CN
date: 2026-12-31
permalink: /zh/2026/12/31/ai-wheel-coverage/
translation_key: ai-wheel-coverage-article
project_page: /tools/ai-wheel-coverage/zh/
---

上周我想在一台 ARM64 服务器上跑本地语音转写，`pip install` 卡在第一步：`bitsandbytes`。这台机器是 Ubuntu 22.04、aarch64、glibc 2.35，看上去什么都不缺。但装上 PyPI 页面的文件列表里，0.51.0 的 Linux ARM64 Wheel 标着 `manylinux_2_24_aarch64`，而 `Requires-Python` 写着 `>=3.10`——我的容器是 Python 3.9。CPU 对得上，架构对得上，版本要求过不去。

手头这种「到底有没有我这一份包」的问题，每次都得翻 PyPI 的文件页一条条对。所以我做了一个表：把常见 AI 相关包的最新稳定版拆开，看每个平台到底有没有现成的 Wheel。

## 这张表在比什么

按包名查，一行一个包，列是六种平台：Linux x86_64、Linux ARM64、Windows x64、Windows ARM64、macOS Apple Silicon、macOS Intel。格子里的值直接来自 Wheel 文件名的标签。

有几条规则先说清楚，否则会看错：

- 取的是 PyPI 上还有未撤回 Wheel 或源码包的最高正式版或后续修订版，预发布不算。「最新」只看这一条，不看发布日期。
- macOS 的 `universal2` 标签同时计入两种 Mac 架构——那一份文件确实两种都能装。
- `any` 通用 Wheel（纯 Python 包）不进平台柱图，单独列在「通用标签」。混在一起算，等于把 `requests` 这种包也算成 ARM64 有支持，柱图会虚高。
- 源码包另有一列。有源码包只说明你能拿到源码，不代表本机能编译——很多 AI 包带 CUDA 或 Rust 扩展，`pip install` 走到编译就停在编译器版本或系统头文件上。

柱图统计的是「有平台标签 Wheel 的包数」，不是覆盖率百分比。数据来自 PyPI，表本身只反映发行文件，不反映运行时或 GPU 环境。

## 拿 bitsandbytes 走一遍

在表里搜 `bitsandbytes`，查到 0.51.0。Linux ARM64 那一格有值，说明确实有文件。点进 PyPI 的 files 链接，对照文件名：

```
bitsandbytes-0.51.0-py3-none-manylinux_2_24_aarch64.whl
```

三个信息在一行里：`py3-none` 表示这个 Wheel 只要求 Python 3、不绑定 ABI；`manylinux_2_24_aarch64` 表示 aarch64 + glibc 2.24 及以上。ARM64 的 musl 镜像（比如 Alpine）即便同样是 aarch64，也对不上这个标签，pip 会去找源码包或直接报空。

再核对 `Requires-Python`：`>=3.10`。所以 Python 3.9 的容器在解析阶段就被拒，跟 CPU 没关系。

## 两个列长得像，但作用不同

「Linux wheel tags」列给的是发行版里出现过的 Linux 标签，可能有好几个（`manylinux_2_17_x86_64`、`manylinux_2_28_aarch64` 之类）。它告诉你兼容的 libc 底线，帮你判断这台机器够不够。但它是汇总，不代表 ARM64 那一份就用了最新的标签。

「Python / ABI 标签」和「Requires-Python」也是汇总整个发行版的，不是逐文件绑定。之前就是踩在这里：表里看到 `py3-none`，就以为 Python 3.9 能装，结果那一行混的是别的文件。真正要锁版本前，还是要点进文件页，把一个文件名、它的 Python 标签、它的版本声明放在一起看。

![ai-wheel-coverage 运行画面](/img/articles/ai-wheel-coverage/screenshot.webp)

## 装好了 Wheel，也还没结束

这一步表能帮你省掉的是「有没有现成安装包」的前置判断：值不值得往这个版本升 Python、要不要换 glibc 基础镜像、是不是干脆走源码编译。装得上 Wheel 之后还有另一层——GPU 驱动、CUDA 版本、libcuda 是否可见，这些表里一概不碰。

如果你的环境是 musl、或者 macOS 上又跑在 Intel 和 ARM 混用的 CI 里，先在这个表里对一遍，比在 pip 报错后回头猜要省事。
