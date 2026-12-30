---
title: "A Linux wheel can match the CPU and still fail to install"
lang: en
date: 2026-12-31
permalink: /en/ai-wheel-coverage/
translation_key: ai-wheel-coverage-article
original_post: /zh/2026/12/31/ai-wheel-coverage/
project_page: /tools/ai-wheel-coverage/
---

In the December 25, 2026 UTC snapshot, `bitsandbytes` 0.51.0 has a Linux ARM64 wheel labeled `manylinux_2_24_aarch64`. It also lists `py3-none` under **Python / ABI tags** and `>=3.10` under **Requires-Python**. A Python 3.9 job fails the declared version requirement even on ARM64. An ARM64 image that uses musl rather than glibc doesn’t match that `manylinux` tag either.

## Use the file page to settle the details

The matrix groups wheels by the OS and architecture tags in their filenames. The Python and ABI summary tells you which interpreter and binary interface tags occur somewhere in the release; it doesn’t tie each pair to the Linux ARM64 wheel. Follow the PyPI link to check one filename and its requirements together.

An `any` wheel isn’t part of the platform bars. A source archive, when listed, is another way to obtain the package; it doesn’t promise that your system can build it. Neither the matrix nor a successful install checks the GPU environment.
