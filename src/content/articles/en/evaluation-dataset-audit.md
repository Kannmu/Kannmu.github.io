---
title: "Which BoolQ row count belongs in an evaluation budget?"
lang: en
date: 2026-12-31
permalink: /en/evaluation-dataset-audit/
translation_key: evaluation-dataset-audit-article
original_post: /zh/2026/12/31/evaluation-dataset-audit/
project_page: /tools/evaluation-dataset-audit/
---

Before paying for an evaluation run, you need a simple number: how many examples are in the set. That number sizes your API budget, your annotation hours, and how long the run takes. I keep running into the same gap. The dataset card gives one total, the loader hands my script another, and nothing explains the difference.

Evaluation Dataset Audit is a small tool aimed at that step. It reads a public Hugging Face dataset's license, its access gate, and the row counts of each served split, then presents all three on one page. It doesn't train anything and it doesn't download the data. Treat it as a check you pass through before you budget a run.

![evaluation-dataset-audit running](/img/articles/evaluation-dataset-audit/screenshot.webp)

## BoolQ: 15,942 on the card, 12,697 in the Viewer

BoolQ makes the mismatch easy to see. The dataset card describes 15,942 examples. In the November 29, 2026 UTC snapshot, Dataset Viewer serves two splits: 9,427 rows in `train` and 3,270 in `validation`, which adds up to 12,697.

None of those numbers is wrong; they just cover different scopes. The card describes the dataset as a whole, while the Viewer reports what is currently being served in this snapshot. If your runner reads only the `validation` split of `google/boolq`, budget for 3,270 examples. Sizing the run against the card's 15,942 leaves you with a chunk of budget and attention that will never be used.

## Same-named splits add up across configurations

One column of the audit table reports rows by split name. It aggregates by name, not by configuration. BoolQ has a single configuration in this snapshot, so there's no ambiguity. On datasets with several configurations, if two of them both define a split called `validation`, that row shows the sum of the two rather than the single split your code loads.

The way out is to follow the link into the Viewer, pick the exact configuration and split, and read the count it reports. The tool's job is to put the entry point and the clues in one place; the final choice has to match your loader. I'd also hard-code the configuration and split name in the runner instead of relying on library defaults. Defaults change, and when they do, your budget and your actual run quietly stop describing the same thing.

## An access gate is not a license

Both the license and the access gate come from the Hub repository, not inferred from Viewer totals. The license states the terms the repository declares; the gate decides whether an anonymous request can read the data at all.

For a gated repository, the tool leaves the row counts blank instead of writing zero. Those two states mean very different things in an estimate: zero means there are no examples, blank means we don't know. Scripts that treat blank as zero end up with a budget that looks comfortably generous. Here I'd rather leave the cell empty than fill it from the card, because the card's scope may not be the split you actually run.

## What it leaves out

The tool answers scale questions only: how many rows a split has, whether anonymous access works, what license is declared. It doesn't check data quality, verify labels, or tell you whether a benchmark fits your model. Those are separate jobs.

The next step is to copy the split name and row count into your evaluation config, and note the snapshot date next to it. Datasets get re-split and configurations get renamed. If the numbers look different a few months later, at least you'll know which part moved.
