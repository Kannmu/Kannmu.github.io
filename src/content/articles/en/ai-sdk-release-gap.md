---
title: "Comparing JavaScript and Python SDK release dates"
lang: en
date: 2026-12-31
permalink: /en/ai-sdk-release-gap/
translation_key: ai-sdk-release-gap-article
original_post: /zh/2026/12/31/ai-sdk-release-gap/
project_page: /tools/ai-sdk-release-gap/
---

If a Node service and a Python job both call Replicate’s API, start by checking the stable releases of the packages they use to call it. Those packages are the SDKs. This walkthrough uses [AI SDK Release Gap](/tools/ai-sdk-release-gap/) to find the Replicate row and work out the gap from the two UTC timestamps in the table.

![Release gaps by provider and table filters in the Chinese interface](/img/articles/ai-sdk-release-gap/screenshot.webp)

## Find the two Replicate release times

Open the page and choose Replicate under **Provider**. If the row is missing, click **Reset** to clear **Search table** and return the filters to **All**, then choose Replicate again. Search and filters change the rows and the count in the table. The chart and the snapshot metrics keep their original values.

This example uses the historical snapshot from December 23, 2026 UTC. Read across the Replicate row:

* **JS version** shows `1.4.0` for `replicate` on npm. **JS published (UTC)** shows `2025-11-17 11:03:01.182 UTC`.
* **Python version** shows `1.0.7` for `replicate` on PyPI. **Python published (UTC)** shows `2025-05-27 11:29:06.801619 UTC`.
* **Published later** shows JavaScript, and **Gap (days)** shows `173.9819`.

Both timestamps are in UTC. Subtract the May timestamp from the November timestamp and divide the difference in seconds by 86,400, the number of seconds in a 24-hour day. Rounded to four decimal places, the result is `173.9819` days. **Gap (days)** gives the absolute difference; **Published later** tells you which timestamp came after the other.

Replicate in the first column links to the npm package page. For the two sets of release records, look under **Method & sources**, where npm and PyPI are linked separately. Rows and values can change when the snapshot is updated. If you’re checking the example against a newer snapshot, note the update date shown on the page.

<div data-article-experience></div>

## How each registry supplies a date

The tool selects a version separately in each registry. On npm, it takes the highest stable SemVer still listed and not marked deprecated. SemVer is the version numbering scheme used for that selection. Once the tool has picked a version, it reads the publish time npm records for it.

On PyPI, the tool skips pre-releases and picks the highest final or post-release that still has a non-yanked wheel or source archive. It then takes the earliest upload time among the eligible files for that version that have not been yanked, meaning withdrawn on PyPI. The version numbers `1.4.0` and `1.0.7` identify releases within their own registries. The timestamps are what the table compares.

A PyPI release might start with a source archive and get a wheel, a file ready for installation, a few days later. As long as the earliest eligible file is still listed and hasn’t been yanked, adding that wheel leaves the date in the table unchanged. Taking the newest file instead could change the gap without a new release. The gap could get smaller or larger, depending on whether the later upload moves the Python timestamp closer to or farther from the npm timestamp.

## Check which version first supported an endpoint or parameter

A gap of about 174 days gives you a reason to look at the releases before upgrading. The interval describes the timing of the two selected versions. On its own, it gives no evidence about whether either SDK is still being maintained or whether the two versions support the same calls.

If you’re upgrading for a specific endpoint or parameter, look up its name in each SDK’s changelog. Find the first version that supports it on each side, then compare those versions with what the Node service and the Python job actually have installed. Use that comparison to decide which package to update for the call you want to make.
