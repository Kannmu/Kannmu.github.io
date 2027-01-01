---
title: "在 PyPI 上核对 Linux ARM64 Wheel 的安装条件"
lang: zh-CN
date: 2026-12-31
permalink: /zh/2026/12/31/ai-wheel-coverage/
translation_key: ai-wheel-coverage-article
project_page: /tools/ai-wheel-coverage/zh/
---

给 ARM64 容器选 Python 包版本时，可以先查 PyPI 有没有为这个平台发布 Wheel。Wheel 是 `pip` 可以直接安装的软件包文件。找到文件后，再核对容器的环境是否符合这份文件的要求。这里用 [AI Python Wheel 平台覆盖](/tools/ai-wheel-coverage/zh/) 查 `bitsandbytes` 的 `0.51.0`，然后拿文件名和 Python 版本要求，与 Ubuntu 22.04、aarch64、glibc 2.35、Python 3.9 的示例环境逐项对照。

## 先找对应的平台列

表里一个包占一行，有六个平台列：Linux x86_64、Linux ARM64、Windows x64、Windows ARM64、macOS Apple 芯片、macOS Intel。每个包只列一个版本：从 PyPI 上至少还有一份未撤回 Wheel 或源码包的正式版和后续修订版中，选版本号最高的一个。预发布版跳过，所以要先读「版本」这一列，确认表里列的是你准备安装的版本。

平台列根据 Wheel 文件名里的系统和架构标签来填。macOS 的 `universal2` 同时计入「macOS Apple 芯片」和「macOS Intel」。在两种 Mac 混用的 CI 里，可以先看这两列，再分别核对文件要求的最低 macOS 版本和 Python 条件。

标为 `any` 的通用 Wheel 会单独记在「通用标签」。某个平台没有专用 Wheel、但有通用 Wheel 时，平台格可以显示「仅有通用 Wheel」。例如，`requests` 是常见的纯 Python 包，可以用通用 Wheel；它不在这张表的跟踪范围内。柱图统计每个平台有多少软件包提供了对应的 Wheel。一个包有好几份同平台的文件也只算一个，通用 Wheel 不计入平台的包数。

<div data-article-experience></div>

## 核对 bitsandbytes 的 ARM64 文件

在「搜索表格」里输入 `bitsandbytes`。如果之前用过筛选，先点「重置」清空搜索并恢复到「全部」，再搜索。搜索和筛选只影响表格的行和条数，图表和快照指标保持原样。找到这一行后，先确认「版本」是 `0.51.0`，再看「Linux ARM64」，这一格显示「有平台 Wheel」。更新后的快照可能选中另一个版本；复查时可以看页面显示的更新日期。

点击第一列「PyPI 包名」里的 `bitsandbytes`，打开这个版本的文件列表，找到下面这份文件：

```
bitsandbytes-0.51.0-py3-none-manylinux_2_24_aarch64.whl
```

末尾的 `manylinux_2_24_aarch64` 要求架构为 aarch64，并且 glibc 版本至少是 2.24。示例的 Ubuntu 22.04 环境正好是 aarch64，glibc 2.35 也高于 2.24，所以能通过这项平台检查。如果换成同样是 aarch64 的 Alpine，镜像用的是 musl，和这个 `manylinux` 标签对不上。pip 会查有没有别的兼容文件；要走源码安装，还得有源码包。本例的「源码包」显示「无源码包」，因此这个版本没有可从 PyPI 选用的源码包。

再看同一个文件名里的 `py3-none`。`py3` 是 Python 3 标签，`none` 表示没有 Python ABI 要求，也就是这份 Wheel 没有在这一项上绑定某种 Python 二进制接口。最低 Python 版本还要看文件声明的 `Requires-Python`。这份文件要求 `>=3.10`，所以示例里的 Python 3.9 即使通过了平台检查，也会在 pip 选择安装文件时被排除。

## 锁定版本前看单个文件

「Linux Wheel 标签」「Python / ABI 标签」和「要求的 Python 版本」都汇总整个发行版里的文件。比如，某个发行版可能同时列出 `manylinux_2_17_x86_64` 和 `manylinux_2_28_aarch64`。这是通用的标签示例；前一个是 x86_64 文件的要求，后一个才是 aarch64 文件的要求。读同一行里的几列时，别把不同文件的条件拼到一起。锁定版本前，从 PyPI 文件列表里选中要装的那一份，把文件名里的系统、架构、Python 和 ABI 标签，与它声明的 Python 版本要求放在一起核对。

![Wheel 平台覆盖页上的各平台包数和表格筛选项](/img/articles/ai-wheel-coverage/screenshot.webp)

## 按没通过的条件调整环境

这次 Ubuntu 容器通过了 ARM64 和 glibc 检查，卡在 Python 版本。如果项目允许升级 Python，可以先把容器里的 Python 调到满足 `>=3.10` 的版本，再核对其余依赖。如果必须用 Alpine 一类的 musl 镜像，先找有没有兼容文件；找不到且项目允许换镜像时，再考虑用带 glibc 的基础镜像，并重新检查架构和版本要求。

其他发行版如果确实列有源码包，可以到「源码包」列确认，再看构建说明。源码包表示有源码可供下载。能不能编译，还要看本机的编译器和系统头文件是否符合要求；有 CUDA 或 Rust 扩展时，还要备齐对应的工具。页面的「方法与出处」说明了表格按哪些 PyPI 文件统计。Wheel 装好之后，如果程序要用 GPU，还需要在运行环境里核对 GPU 驱动、CUDA 版本和程序能否找到 `libcuda`。
