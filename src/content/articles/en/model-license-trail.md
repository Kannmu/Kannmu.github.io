---
title: "Model License Trail: Checking the license declarations for Zephyr and its base model"
lang: en
date: 2026-12-31
permalink: /en/model-license-trail/
translation_key: model-license-trail-article
original_post: /zh/2026/12/31/model-license-trail/
project_page: /tools/model-license-trail/
---

Model License Trail puts selected Hugging Face models next to their declared base models. The base is the upstream model that a derived model says it used directly. The example below uses Zephyr to show where to read the license and download access for both repositories, and where to find the terms if you plan to redistribute the weights.

![Model License Trail in Chinese, with the search box and the row for Zephyr](/img/articles/model-license-trail/screenshot.webp)

## Read both repositories on the same row

Enter `HuggingFaceH4/zephyr-7b-beta` in **Search table** above the table. In the November 29, 2026 snapshot, **Hub relationship** shows **Fine-tune** for this row. Compare these columns on the same row:

* **Derived repository** shows `HuggingFaceH4/zephyr-7b-beta`, and **Derived license ID** shows `mit`.
* **Base repository** shows `mistralai/Mistral-7B-v0.1`, and **Base license ID** shows `apache-2.0`.
* **Derived access** and **Base access** both show **Ungated**. At the time of the snapshot, neither repository required an access request to download its weights.

The license IDs differ, so the **Declaration change** column shows **Changed declaration**. Scroll across the table if the columns on the right are out of view. Even when both sets of weights are available without applying for access, check each repository’s terms for redistribution.

<div data-article-experience></div>

## How the tool compares license IDs and custom names

The tool reads license IDs from model card metadata and from repository tags on the Hugging Face Hub. When both places supply an ID for the same repository, the collector checks that they agree. If the ID on the model card changes and the Hub tag still carries the old one, the collector reports the mismatch.

When comparing the derived and base repositories, the tool checks both the license ID and the custom name. A difference in either counts as a changed declaration. For example, when both IDs read `other`, look at **Derived custom name** and **Base custom name**. Different names still give a result of **Changed declaration**. Two entries of `apache-2.0` can also point to different texts or apply to different files, so read the terms each repository refers to.

## Each row covers one direct link

The table follows the direct relationship declared in the model card or Hub tags. A model can go through several rounds of fine-tuning, alignment, or distillation, and the public declaration often names only the immediate base. The Zephyr row records the claim that it was fine-tuned from `mistralai/Mistral-7B-v0.1`. To check the full training history or the data used, trace each step through model cards, training documentation, or papers.

## Check the terms at the recorded commits

Click the name under **Derived repository** to open the Zephyr model card at the revision used in the snapshot. **Derived commit** and **Base commit** on the right give the revisions of both repositories. Under **Method & sources**, expand **Data sources** to find Hub records pinned to those commits and any listed license files or license links supplied by the cards. The cards and Hub tags can change later. Using the recorded commits lets you check the versions behind the table.

Before redistributing the weights, read the model cards and license files at those revisions and check everything else you plan to ship. Weights, tokenizers, dataset notes, and sample code can each carry their own terms. After finding the repository’s license badge, check which files the license actually covers.
