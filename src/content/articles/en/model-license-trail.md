---
title: "What a changed model license label actually tells you"
lang: en
date: 2026-12-31
permalink: /en/model-license-trail/
translation_key: model-license-trail-article
original_post: /zh/2026/12/31/model-license-trail/
project_page: /tools/model-license-trail/
---

Start with the Zephyr 7B Beta row in the November 29, 2026 snapshot. Hugging Face lists `HuggingFaceH4/zephyr-7b-beta` as a fine-tune of `mistralai/Mistral-7B-v0.1`. The two declarations are `mit` and `apache-2.0`, respectively. Both repositories were ungated in that snapshot. You could have seen the label change without hitting a download gate.

## Read the two declarations as separate evidence

The comparison takes the license ID from the card or the Hub tags and checks that they agree when both are present. It also compares the custom name, which matters when the ID is `other`. It doesn't compare legal text. Follow the pinned revision on each side before relying on the label for redistribution. When the source list includes a license file or a card link, check what it covers: a repository can contain weight files and other material under different terms.

The confirmed link here is one declared fine-tune step. The table does not walk the whole training history or decide what was used to train either model.
