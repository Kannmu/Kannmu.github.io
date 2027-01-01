---
title: "How to read affiliation ROR coverage in Crossref"
lang: en
date: 2026-12-31
permalink: /en/ai-doi-metadata/
translation_key: ai-doi-metadata-article
original_post: /zh/2026/12/31/ai-doi-metadata/
project_page: /tools/ai-doi-metadata/
---

If you need to group a set of papers by research organization, start by checking whether their Crossref DOI records contain usable ROR identifiers. This article uses the journal *Artificial Intelligence* to show how to read the coverage figures and when to look at the source records or the papers themselves.

## Find the journal and check the publication year

Under **Metadata coverage by journal**, enter the journal’s ISSN, `0004-3702`, in **Search table**. In the November 29, 2026 UTC snapshot, the row for *Artificial Intelligence* shows 124 **Sampled DOIs** and a value of 0 under **Affiliation ROR (%)**. The table covers Crossref journal-article records for the selected journals with publication dates in 2024. The **Data updated** date tells you when the snapshot was taken. The publication year tells you which records it covers.

A ROR identifier is a string of letters and numbers that identifies a research organization. It lets you match records by ID even if the organization’s name is spelled differently or appears in another language. The tool looks for a structured ROR identifier in the authors’ `affiliation` data in each DOI record. For these 124 records, it found no affiliation ROR IDs that it could match directly. The organization’s name may still appear on the first page of the paper or as plain text in the Crossref record. Check those places separately if you need that information.

<div data-article-experience></div>

## Read each percentage against the DOI count

The denominator for each coverage column in this row is 124 DOIs. For **Author ORCID (%)**, a DOI counts if at least one author has an ORCID, which identifies the author. A paper with ten authors who have ORCIDs still counts once. **References (%)** checks whether the record’s `references-count` is greater than zero, and **License URL (%)** checks whether it has a license link. The tool reads these fields from Crossref without opening the PDFs. The same DOI can count in several columns, so the percentages do not add up to a total.

For this set of records, **License URL (%)** is 100% and **References (%)** is 89.5%. A journal can supply a license link for every DOI and still have no usable affiliation ROR identifiers in Crossref. To check the data behind a row, click the journal name in the table to open its Crossref query.

The chart at the top of the screenshot uses DOI counts across the selected journals. It adds up the number of records that qualify for each field and divides by the total number of sampled DOIs. In that calculation a journal with 2,000 records has more weight than one with 50. To check the 0% for a particular journal, use its row in the table below the chart.

![The Chinese DOI metadata page, with the pooled coverage chart above the table of individual journals](/img/articles/ai-doi-metadata/screenshot.webp)

## Look up missing ROR identifiers by name

When a journal has low ROR coverage, open its Crossref query from the table and look for organization names in the authors’ `affiliation` data. If a name is there, you can use approximate name matching to find possible ROR IDs and then check the matches by hand. Different organizations can have the same name. If the record has no affiliation text either, read the affiliation on the first page of the paper and confirm the organization before assigning an ID.

If there are no ROR identifiers in a journal’s sample, check whether its publisher deposited structured affiliation identifiers. To investigate a change in coverage from one year to another, pull the records for those years and compare the fields and formats the publisher supplied. This table covers the 2024 sample only.
