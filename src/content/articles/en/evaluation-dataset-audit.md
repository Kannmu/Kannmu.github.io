---
title: "Which BoolQ row count belongs in an evaluation budget?"
lang: en
date: 2026-12-31
permalink: /en/evaluation-dataset-audit/
translation_key: evaluation-dataset-audit-article
original_post: /zh/2026/12/31/evaluation-dataset-audit/
project_page: /tools/evaluation-dataset-audit/
---

If your runner reads only the `validation` split of `google/boolq`, budget for 3,270 examples. That’s the count in Hugging Face Dataset Viewer in the November 29, 2026 UTC snapshot. The table also includes 9,427 `train` rows, bringing the Viewer total to 12,697. The dataset card describes 15,942 examples. The card’s number covers a different scope from the Viewer splits you can select here.

## Follow the configuration your runner loads

BoolQ has one configuration in the snapshot. On datasets with several, the table combines all served splits with the same name. Two `validation` splits can therefore show up as one number in the breakdown. In the linked Viewer, select your configuration and split before using the count to estimate a run.

Access gates and license labels come from the Hub, not from the Viewer’s row totals. For repositories with an access gate, the anonymous audit leaves the counts empty rather than guessing from the card.
