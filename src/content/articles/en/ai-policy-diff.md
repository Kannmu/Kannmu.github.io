---
title: "Checking API deprecation records"
lang: en
date: 2026-12-31
permalink: /en/ai-policy-diff/
translation_key: ai-policy-diff-article
original_post: /zh/2026/12/31/ai-policy-diff/
project_page: /tools/ai-policy-diff/
---

AI Policy & Prompt Diff includes an observed change to OpenAI’s **API Deprecations** page. The record gives `2026-12-21T02:38:19Z`, which the page displays to the minute as 02:38 UTC on December 21, 2026. That is when the tool observed a change in the text. Look at the second entry in the Chinese screenshot below. The counts next to **Original text diff** show 6 lines added and 0 removed.

## Find the entry and check the official date

Choose OpenAI under **Provider** and enter `/v1/audio/speech` in **Search changes**. You can also choose **Observed change** under **Record type** and find the **API Deprecations** entry by its date and line counts.

Open **Original text diff** and look for `/v1/audio/speech` in the 6 added lines. The line explains how to use the replacement model listed for speech: call it through the Realtime API. The nearby table row for `tts-1` gives the shutdown date for that model. The mention of `/v1/audio/speech` does not tell you when the endpoint itself will shut down.

Open **Official source** and find the endpoint or model you use. Read the current wording and check any date that applies to it. Once you confirm the official date, you can set your own calendar reminder.

<div data-article-experience></div>

## Where the dates come from

An **Observed change** records when the tool saw the text change, in UTC. An **Official history** entry uses the date the provider gives for the newer version. For public system prompts, the history compares versions of the same prompt variant for the same model. This keeps differences between separate variants from being counted as edits to one prompt.

## What the tool compares

The tool checks selected public texts every 6 hours, including privacy policies, terms, API deprecation schedules, and public system prompts. It puts the text into a consistent format and compares consecutive successful captures line by line. It saves the first successful capture for comparison next time and creates no change entry for it. If fetching or parsing fails, the tool skips the result so that an empty result never counts as a page deletion.

The tool covers only the selected texts. It excludes announcements elsewhere, emails, and changes inside accounts. It sends no alerts and does not call the monitored APIs to check availability or account access. Check the provider’s status page for current incidents, and make an actual API call with your account to verify access.

![OpenAI API Deprecations entry in the Chinese interface](/img/articles/ai-policy-diff/screenshot.webp)
