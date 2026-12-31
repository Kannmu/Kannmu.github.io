---
title: "A newer npm release doesn’t tell you when Python gets a feature"
lang: en
date: 2026-12-31
permalink: /en/ai-sdk-release-gap/
translation_key: ai-sdk-release-gap-article
original_post: /zh/2026/12/31/ai-sdk-release-gap/
project_page: /tools/ai-sdk-release-gap/
---

You keep a Node service and a Python batch job that both call Replicate. When you upgrade one of them, the first thing you notice is that the npm package looks much fresher than the PyPI one, and the natural reaction is to assume the Python side is falling behind. AI SDK Release Gap exists to answer that impression — and it stops short of the question people actually want answered, which is which side shipped a given feature first.

![ai-sdk-release-gap screenshot](/img/articles/ai-sdk-release-gap/screenshot.webp)

## One concrete comparison

Open the tool, pick Replicate, and look at the snapshot dated December 23, 2026 UTC. The table shows one version per registry:

- npm `replicate` 1.4.0, published November 17, 2025;
- PyPI `replicate` 1.0.7, whose earliest non-yanked file was uploaded May 27, 2025.

Subtract the two UTC timestamps and divide by 24 hours. The gap comes out at 173.9819 days, with the JavaScript release arriving later.

Nothing here compares version numbers. The two schemes were never aligned, so 1.4.0 against 1.0.7 means nothing on its own. Time is the only field the two sides share.

## Where the two dates come from

Both registries pick a version first, then read a timestamp out of their own metadata — but the rules are not symmetrical.

For npm, the tool takes the highest stable SemVer that is still listed and not deprecated, and uses the publish time recorded for that version. For PyPI, it takes the highest final or post-release that still has a non-yanked wheel or source archive, and uses the **earliest** surviving upload of that version.

That asymmetry is deliberate. A PyPI release can be spread over several uploads: a source archive first, a wheel a few days later. If the tool compared the newest file's timestamp, a late re-upload that changed nothing would stretch the gap for no reason. As long as the original source archive is still listed and not yanked, the start date stays put. npm records one publish time per version, so there is nothing to choose between.

## What the number is good for

Use it to check whether the two ecosystems are moving at roughly the same pace, or whether one has gone quiet. A gap of a hundred-plus days is worth a look at what changed on the other side during that window; a gap of a few days is not worth worrying about.

What it won't do is tell you when a specific feature landed. The table compares two releases, not two changelogs. If you need to know which version first supported an endpoint or a parameter, read both release notes, find the first version that mentions it, and line those dates up yourself. The tool gives you the distance between releases; matching features to dates is still manual.

## Limits

A snapshot is fixed at one UTC moment, so later releases never appear in an older snapshot, and yanked files or deprecated versions drop out according to the rules above. Numbers for a provider can therefore shift between snapshots. Treat the table as an entry point for planning an upgrade, not as the answer itself.
