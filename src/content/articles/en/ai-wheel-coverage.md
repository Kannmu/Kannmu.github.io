---
title: "A Linux wheel can match the CPU and still fail to install"
lang: en
date: 2026-12-31
permalink: /en/ai-wheel-coverage/
translation_key: ai-wheel-coverage-article
original_post: /zh/2026/12/31/ai-wheel-coverage/
project_page: /tools/ai-wheel-coverage/
---

Last week I tried to get a local speech-to-text model running on an ARM64 server. The first `pip install` fail was `bitsandbytes`. The box was Ubuntu 22.04, aarch64, glibc 2.35 — nothing looked missing. But in the PyPI file list for 0.51.0, the Linux ARM64 wheel is tagged `manylinux_2_24_aarch64`, and `Requires-Python` says `>=3.10`. My container ran Python 3.9. Right CPU, right architecture, wrong version.

Questions like "does this package actually ship a file for my setup" usually mean opening PyPI's file pages one by one. So I built a table that unpacks the latest stable release of a set of AI-related packages and shows, per platform, whether a ready wheel exists.

## What the table compares

Search by package name, one row each. The columns are six targets: Linux x86_64, Linux ARM64, Windows x64, Windows ARM64, macOS Apple Silicon, macOS Intel. Cell values come straight from the tags in the wheel filenames.

A few rules matter if you want to read it correctly:

- The version is the highest final or post-release on PyPI that still has a non-yanked wheel or source archive. Pre-releases are skipped. "Latest" means that, not the release date.
- macOS `universal2` counts for both Mac architectures — that one file really does install on either.
- `any` wheels (pure-Python packages) stay out of the platform bars and sit in **Universal tags** instead. Folding them in would count something like `requests` as ARM64 support and inflate every bar.
- Source archives get their own column. Listing one only means the source is obtainable, not that your machine can build it. Plenty of AI packages compile CUDA or Rust extensions and stop at a compiler version or missing system header.

The bars count packages with a platform-tagged wheel, not a coverage percentage. Everything comes from PyPI distribution files; runtime and GPU setup are out of scope.

## Walk through bitsandbytes

Search `bitsandbytes`, land on 0.51.0. The Linux ARM64 cell has a value. Follow the PyPI files link and look at one filename:

```
bitsandbytes-0.51.0-py3-none-manylinux_2_24_aarch64.whl
```

Three things in one line: `py3-none` means it only requires Python 3 and binds no ABI; `manylinux_2_24_aarch64` means aarch64 with glibc 2.24 or newer. An ARM64 musl image — Alpine, say — is the same CPU but misses that tag, so pip goes looking for a source build or finds nothing.

Then check `Requires-Python`: `>=3.10`. A Python 3.9 container is rejected during resolution, before the CPU ever enters the picture.

## Two similar-looking columns, different jobs

**Linux wheel tags** lists the Linux tags that appear anywhere in the release — maybe `manylinux_2_17_x86_64` plus `manylinux_2_28_aarch64`. It tells you the libc floor you need to clear. It's a summary, though; it doesn't promise the ARM64 file was built against the newest tag.

**Python / ABI tags** and **Requires-Python** summarize the whole release too, not one file at a time. That's the trap I fell into: seeing `py3-none` in the table and assuming Python 3.9 was fine, when that pair belonged to a different artifact. Before pinning a version, open the file page and read one filename, its Python tag, and the version requirement together.

![ai-wheel-coverage screenshot](/img/articles/ai-wheel-coverage/screenshot.webp)

## A working wheel isn't the finish line

What the table buys you is the up-front answer to "is there a prebuilt package at all": worth bumping Python for this version, swapping the base image for a glibc one, or biting the bullet on a source build. Once the wheel installs, another layer begins — GPU drivers, CUDA version, whether libcuda is visible. None of that is in the matrix.

If you're on musl, or running CI that mixes Intel and ARM Macs, check this table first. It's faster than guessing after pip has already thrown.
