---
title: "Checking Linux ARM64 wheel requirements on PyPI"
lang: en
date: 2026-12-31
permalink: /en/ai-wheel-coverage/
translation_key: ai-wheel-coverage-article
original_post: /zh/2026/12/31/ai-wheel-coverage/
project_page: /tools/ai-wheel-coverage/
---

When choosing a Python package version for an ARM64 container, start by checking whether PyPI has a wheel for that platform. A wheel is a package file that `pip` can install directly. Once you find one, check the requirements of the file you would install. This walkthrough uses [AI Python Wheel Coverage](/tools/ai-wheel-coverage/) to find `bitsandbytes` `0.51.0` and check its ARM64 wheel against an example environment: Ubuntu 22.04, aarch64, glibc 2.35, and Python 3.9.

## Find the platform column for your machine

The table has one row per package and six platform columns: **Linux x86_64**, **Linux ARM64**, **Windows x64**, **Windows ARM64**, **macOS Apple Silicon**, and **macOS Intel**. Each row shows the highest PyPI final or post-release that still has a non-yanked wheel or source archive. Pre-releases are skipped. Read **Version** first so you know whether the row covers the release you plan to install.

The platform columns come from the operating system and architecture tags in wheel filenames. A macOS `universal2` wheel counts under both **macOS Apple Silicon** and **macOS Intel**. If your CI jobs run on both kinds of Mac, check those two columns first, then check the file’s minimum macOS version and Python requirements for each environment.

A wheel tagged `any` is marked separately under **Universal tags**. A platform cell can show **Any-platform only** when a universal wheel is available and there’s no wheel specific to that platform. For example, `requests` is a pure-Python package that can use a universal wheel, and it’s outside the set of packages tracked here. Each bar counts packages that have a wheel tagged for that platform. A package with several files for the same platform counts once in that bar. Wheels tagged `any` stay out of the platform bars.

<div data-article-experience></div>

## Check the bitsandbytes ARM64 file

Enter `bitsandbytes` in **Search table**. If you have filters set from an earlier search, click **Reset** to clear the search and restore the filters to **All**, then search again. Search and filters change the table rows and count; the chart and snapshot metrics stay the same. In the matching row, check that **Version** is `0.51.0` and that **Linux ARM64** reads **Platform wheel**. An updated snapshot may show a different version. You can check the update date shown on the page if your row differs from the example.

Click `bitsandbytes` in the first column, **PyPI package**, to open the files for that version. Find this filename:

```
bitsandbytes-0.51.0-py3-none-manylinux_2_24_aarch64.whl
```

The tag `manylinux_2_24_aarch64` requires aarch64 and glibc 2.24 or newer. The Ubuntu 22.04 environment in the example is aarch64 and has glibc 2.35, so it passes that platform check. An aarch64 Alpine image uses musl and would fail the same check. Pip can look for another compatible file and can only try a source archive if one is available. Here, **Source archive** says **Not listed**, so pip has no source archive to pick from PyPI for this release.

Now read `py3-none` in the same filename. The `py3` part tags the wheel for Python 3. The `none` part means it has no Python ABI requirement, so it doesn’t specify a particular binary interface to Python. The file’s declared **Requires-Python** value still applies. It says `>=3.10`, which rules out Python 3.9 when pip selects an installable file, even though the Ubuntu environment passes the platform check.

## Check one file before pinning the release

**Linux wheel tags**, **Python / ABI tags**, and **Requires-Python** summarize files across the release. For example, a release could list both `manylinux_2_17_x86_64` and `manylinux_2_28_aarch64`. Those are general examples: the first sets a glibc floor for an x86_64 file, and the second sets one for an aarch64 file. Reading across the summary columns can mix requirements from different files. Before pinning the release, open the files page and check the operating system, architecture, Python and ABI tags in the filename you intend to use, alongside that file’s declared Python version requirement.

![Wheel package counts by platform and table filters in the Chinese interface](/img/articles/ai-wheel-coverage/screenshot.webp)

## Change the part of the environment that failed the check

The example Ubuntu container clears the architecture and glibc checks and fails on its Python version. If the project can move to a Python version that meets `>=3.10`, check the rest of its dependencies before making that change. If you need to use a musl image such as Alpine, look for a compatible file first. If there’s none and you can change the base image, you can consider one that uses glibc and check the architecture and version requirements again.

For another release that does list a source archive, check **Source archive** and then read the package’s build instructions. The archive gives you the source files. Building them can still require a suitable compiler and system headers, as well as the tools for any CUDA or Rust extensions. **Method & sources** explains which PyPI files go into the table. If the program uses a GPU, check the GPU driver, CUDA version, and whether the program can find `libcuda` in the environment where it will run after installation.
