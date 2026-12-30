---
title: "A newer npm release doesn’t tell you when Python gets a feature"
lang: en
date: 2026-12-31
permalink: /en/ai-sdk-release-gap/
translation_key: ai-sdk-release-gap-article
original_post: /zh/2026/12/31/ai-sdk-release-gap/
project_page: /tools/ai-sdk-release-gap/
---

Say you’re maintaining both a Node app and a Python job that call Replicate. The December 23, 2026 UTC snapshot compares npm `replicate` 1.4.0, published November 17, 2025, and PyPI `replicate` 1.0.7, first uploaded May 27, 2025 among files not yanked. Subtract the upload timestamp from the publish timestamp and divide by 24 hours. The gap is 173.9819 days, with JavaScript published later.

## Which date wins when a release has several files?

On PyPI, the earliest surviving eligible upload supplies the timestamp. A wheel uploaded after the source archive doesn’t move that date if the archive is still listed and not yanked. On npm, the registry records a publish time for the version itself. The tool selects the highest eligible stable version per registry, not whichever upload happened most recently.

That calculation works even when the SDKs have different version numbers. To decide whether to update your two projects, look up the change you need in each package’s release notes. The table doesn’t pair releases by feature.
