---
title: "Reading AI service incident reports and recovery times"
lang: en
date: 2026-12-31
permalink: /en/ai-status-recovery/
translation_key: ai-status-recovery-article
original_post: /zh/2026/12/31/ai-status-recovery/
project_page: /tools/ai-status-recovery/
---

When a web session stops responding or API requests start failing, you can check whether the provider has posted a report that fits what you’re seeing. [AI Incident Recovery](/tools/ai-status-recovery/) brings public reports from OpenAI, Anthropic, Mistral AI, and Cerebras into one table. This walkthrough uses an Anthropic report to show how to find the original, work out the interval in the table, and compare the report with your own logs.

## Find the December 27 Anthropic report

Enter `Claude Cowork` in **Search table**. If you have filters left over from an earlier search, click **Reset** to clear the search and return the filters to **All**, then enter the term again. You can narrow the table by **Provider**, **Reported components**, **Reported severity**, or **Status**. For this example, choose Anthropic under **Provider**, then check the creation date and title.

The historical snapshot from December 30, 2026 UTC includes the report “Some Claude Code on the web and Claude Cowork sessions unresponsive,” created on December 27, 2026. The same search term can turn up other incidents, so match the provider, date, and full title. Then read these columns in that row:

* **Created (UTC)** shows `11:21:30.516 UTC`.
* **Reported resolution (UTC)** shows `13:14:16.690 UTC`.
* **Creation to resolution (min)** shows `112.77`.

Subtract the creation time from the reported resolution time to get 6,766.174 seconds. Divide by 60 seconds per minute to get about 112.77 minutes, which matches the table. If you can’t find the row after clearing the filters, check the update date shown on the page. A later snapshot can leave the incident outside the collection window.

Suppose your first failed request was at `11:15 UTC`. That is before the report was created, and the timestamps alone leave it unclear whether the failure was related. If your first failure was at `12:40 UTC` instead, it would fall between creation and reported resolution. That overlap still leaves you with a separate question: when did your own requests start succeeding again?

![Reporting window, median and table filters in the Chinese interface](/img/articles/ai-status-recovery/screenshot.webp)

<div data-article-experience></div>

## Compare the original report with your logs

Click the title in **Incident source** to open the provider’s original report. Read it alongside **Reported components** to see whether the report covers what you were using, such as the web app or the API. Check the region if the report names one. Then put your log timestamps in UTC and find the first failed request for the affected operation and when requests for that operation began succeeding again.

Matching the timing and components gives you a reason to check whether it was the same incident. It still leaves the cause uncertain. Your logs show when you observed failures and recovery; the 112.77 minutes in the table cover the period from when Anthropic created the report to its reported resolution.

## See which incidents count toward the median

**Median measured interval (min)** is calculated once when the snapshot is collected, using all qualifying closed incidents in that snapshot with valid start and end times. Search and filters change the table rows and count. The chart and snapshot metrics stay the same, so narrowing the table to Anthropic leaves the median for the full snapshot in place.

An incident has to appear in a provider’s public feed and be created within the collection window. The window covers 30 UTC calendar dates, from midnight 29 dates before the snapshot date through the refresh time. For the December 30 UTC snapshot, that means December 1 at `00:00 UTC` through the refresh on December 30. A report created on December 1 can be included. One created on November 30 is outside the window even if it was resolved in December.

Open incidents can appear in the table without a measured duration. A closed incident can also lack a measured duration if its reported resolution time is missing, invalid, or earlier than its creation time. These incidents stay out of the median. An unmeasured duration is different from a measured value of zero minutes.

**Method & sources** lists the collection method and the feeds. The median describes the measured intervals in this set of public reports. The provider’s service agreement (SLA) is where to look for uptime commitments. The median can’t tell you how much longer the current incident will last. If you’re deciding when to switch to a fallback, use your logs to check how long the relevant requests have been failing and whether they’ve started to succeed again. Compare that with how long your service can tolerate an interruption.
