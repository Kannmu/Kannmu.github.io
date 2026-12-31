---
title: "When does a provider’s outage clock start?"
lang: en
date: 2026-12-31
permalink: /en/ai-status-recovery/
translation_key: ai-status-recovery-article
original_post: /zh/2026/12/31/ai-status-recovery/
project_page: /tools/ai-status-recovery/
---

It is late in the evening and the session in your workbench stops answering. You reload the page, open a new session, try another model. Nothing. So you go to the provider’s status page to see whether something is down. The thing is, a status page tells you when the provider admits there is an incident. It does not tell you how long you have actually been stuck.

This tool collects those status-page incidents into one table, measures each one in minutes from creation to resolution, and shows a rolling median. The name is AI Status Recovery, and its job is to help you tell whether this particular bad session is normal or worse than normal.

## Walking through one incident

I have a snapshot taken on December 30, 2026 UTC. Search for `Claude Cowork` and one row comes up: Anthropic’s December 27 report about some web Claude Code and Claude Cowork sessions not responding.

Open the row and you get two timestamps:

- Created at 11:21:30.516 UTC
- Marked resolved at 13:14:16.690 UTC

Subtract the first from the second and divide by 60 seconds per minute, and the table reports 112.77 minutes of creation-to-resolution time. Almost two hours. Now line that against your own logs. If your requests started erroring at 11:15, those six minutes mean the outage had already hit you before the provider filed anything. If your session only broke at 12:40, most of those 112 minutes have nothing to do with you.

![ai-status-recovery running](/img/articles/ai-status-recovery/screenshot.webp)

That is why I look at the component tags and click through to the original report first. Which component was named — the web app, the API, a specific region? Then I take the timestamp of my first failed request and the last one that recovered, and compare all three. Only when the clocks line up can I say I hit the same incident.

## Where the median comes from

The number at the top of the table looks like a general health score, but its scope is narrow:

- Only public feeds are included. Private notices and other channels are not.
- The window is counted by **creation date**, covering the latest 30 UTC calendar dates up to the refresh time. That is 30 dates, not 30 × 24 hours.
- An incident created before the window that resolved inside it does not appear. Start something 29 days ago and close it today, and it still stays out of the table.
- Open incidents are listed but do not enter the median.
- Missing or reversed timestamps have no valid interval and are excluded too. A missing duration is not zero minutes.

You can filter by Provider, Reported components, or Status. The median changes with the filter, deliberately. The median across all providers and the median for Anthropic alone are different measurements, and comparing against your own experience only makes sense if you pick the provider you actually use.

## What the number is worth

What is interesting about 112.77 minutes is not that it is long, but that it is long on the provider’s clock. The report was created at 11:21, while people in chat may have been complaining half an hour earlier. On the other end, "resolved" can mean that internal metrics looked healthy again, which may still leave your session hanging.

So I do not read this page as an SLA dashboard. I read it as a calibration ruler. Once you know the typical reported incident duration for your provider over the last 30 days, the next time things freeze you can judge faster: is this a fifteen-minute blip I should sit through, or is it time to switch to a backup channel and write the email?

## Limits

The page only reads public status feeds. It does not inspect your logs and does not assign blame. Matching an incident to your own failure still requires comparing timestamps and components by hand. When they disagree, trust your logs. The next version should probably add per-component duration distributions and put the provider’s reported duration and your own observed downtime side by side.
