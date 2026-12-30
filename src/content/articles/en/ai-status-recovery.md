---
title: "When does a provider’s outage clock start?"
lang: en
date: 2026-12-31
permalink: /en/ai-status-recovery/
translation_key: ai-status-recovery-article
original_post: /zh/2026/12/31/ai-status-recovery/
project_page: /tools/ai-status-recovery/
---

On December 27, 2026, Anthropic logged an incident for unresponsive Claude Code on the web and Claude Cowork sessions. In the December 30 UTC snapshot, the report was created at 11:21:30.516 UTC and marked resolved at 13:14:16.690 UTC on the 27th. Subtract the first timestamp from the second and divide by 60 seconds per minute: the table reports 112.77 minutes.

## Why your own downtime can differ

You might have had a failing session before that first timestamp, or only during a fraction of the interval. Use the incident link to check which components the provider named, then compare the timeline with your own request logs. The row measures the report’s lifetime, not the downtime of every session.

The page takes incidents created during the latest 30 UTC calendar dates from the public feeds, through the refresh time. Only closed incidents with a valid creation-to-resolution interval contribute to the median. An incident that began before the window can be absent even if it was resolved inside it.
