---
title: "A captured change date is not a shutdown date"
lang: en
date: 2026-12-31
permalink: /en/ai-policy-diff/
translation_key: ai-policy-diff-article
original_post: /zh/2026/12/31/ai-policy-diff/
project_page: /tools/ai-policy-diff/
---

A colleague pinged me last week asking whether OpenAI had just updated its deprecations list. What he was looking at was a timeline entry: observed at 02:38:19 UTC on December 21, 2026, six lines added, none removed. My answer was to slow down. That timestamp is when this site noticed the text had changed, not when OpenAI switched anything off. To know whether it matters, open the original text diff, check whether one of those six lines names an endpoint you call, and then look up the shutdown date on the official page.

## Two dates live in the same record

API providers edit their documentation constantly — deprecations, model retirements, system prompt tweaks, all on public pages. ai-policy-diff periodically fetches a selected set of those pages, normalizes the text, and compares each successful snapshot against the previous one. A plus marks an added line, a minus marks a removed line.

There are two kinds of dates here. The observed date is the UTC moment when the tracker saw the text change. The version date is what the publisher wrote down, such as historical prompt entries that carry the provider's own dated version. The first answers "when did I find out"; the second answers "when does the provider say this took effect." Mixing them up is an easy way to misread a record, so I keep them separate and point readers back to the official source for what applies now.

## Finding the lines that concern you

Whole-page diffs are noisy, so the tool gives you two ways in: search changes for an endpoint or model name, or filter by provider and scroll the timeline. Once you find a relevant entry, open the original text diff to see exactly which lines were added or removed between two captures.

Take that deprecations capture: six added lines, zero removed. That means the page gained content and lost nothing; it is not a rewrite of the existing table. If your endpoint shows up in those six lines, follow through to the official page and read its shutdown date. If it doesn't, the entry has nothing to do with you and no action is needed.

Prompt comparisons deserve extra care. Historical entries use the publisher's version date and compare only the same prompt variant for the same model. Otherwise you would see differences between two variants sitting side by side and mistake them for a change to one prompt — an apparent edit that never happened.

## Deliberate trade-offs

**The first capture is a baseline, not a change.** When a new document is added, the initial fetch only sets the starting point. Otherwise every new source would announce itself with a useless "everything added" entry.

**Failed fetches are not deletions.** If a timeout or a page redesign leaves nothing parseable, that capture is skipped rather than compared against the last good one. An empty response presented as "the whole page was removed" would be the loudest and least useful false alarm in the system.

**Selected texts only.** The tracker knows what changed on the pages it watches. Announcements elsewhere, emails to account holders, and anything behind a login are outside its view.

**Text, not request behavior.** The tool never calls an API and has no idea what a given endpoint returns right now. It can tell you what the documentation said and when that wording changed. It cannot tell you whether your key still works.

## Where it stops

If what you want is "remind me N days before the shutdown," you'll have to schedule that yourself once you have the official date; the tool's job is to put the change and the official date in front of you. If you want to confirm your account is affected, send a real request or check the provider's status page — this is not a liveness probe.

In practice I use it two ways: a periodic skim, and a quick search when something looks off. When a new line appears, ask first which kind of date you're looking at, then open the source to find the rows that affect you.

![ai-policy-diff running view](/img/articles/ai-policy-diff/screenshot.webp)
