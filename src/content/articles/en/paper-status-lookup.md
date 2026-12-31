---
title: "A correction has its own DOI"
lang: "en"
date: "2026-12-31"
permalink: "/en/paper-status-lookup/"
translation_key: "paper-status-lookup"
project_page: "/tools/paper-status-lookup/"
original_post: "/zh/2026/12/31/paper-status-lookup/"
---

A colleague asked me last week whether the Science paper on reducing conspiracy beliefs through conversations with AI had ever been corrected. All I had was one DOI: `10.1126/science.adq1814`. The old routine was to open the journal page and scroll, or hope somebody had flagged it on PubPeer. There is a faster door now.

## Paste an identifier, see whether the table has it

Open [Paper Status Lookup](/tools/paper-status-lookup/) and put `10.1126/science.adq1814` into **Paper DOI, PMID, or title**. Against the December 28, 2026 snapshot, that paper returns one row: type Correction, dated October 22, 2026.

No DOI on hand? The original paper's PubMed ID, `39264999`, lands on the same row. Title-only searches work too, but search a few words and check the journal name before opening a result — plenty of papers share similar titles.

![paper-status-lookup running](/img/articles/paper-status-lookup/screenshot.webp)

## Two DOIs, two jobs

This is where people trip. A result row shows two DOIs that look almost interchangeable.

The one you typed is the **paper's DOI**; it identifies the article you intend to cite. The [DOI on the correction](https://doi.org/10.1126/science.aem1178) is a separate record: the editorial notice itself. If you paste the correction's DOI back into the box, you will not necessarily find the original paper, because the snapshot registers them as two distinct entries.

So what you do next depends on which question you are asking. To check whether a paper you are citing has been flagged, search with the paper's DOI or PMID. To learn what actually changed — a sentence, a figure caption, a table — follow the correction's DOI (or its PubMed link, which reaches the same notice) and read the notice.

## Where the data comes from, and what it misses

The underlying source is Crossref's Retraction Watch register, a public record of retractions and corrections; the tool just takes a local snapshot of it for lookup. The advantage of that source is structure: type, date, and external identifiers for the notice all sit in fields, so they can be laid out as a table and multiple notices for one paper can be grouped under it. The cost is that it only contains things that have been registered. An erratum only listed on the journal's own page, a revision the authors uploaded themselves, a complaint circulating on social media — none of that shows up here. Treat it as a first filter, not as the final word on a paper's standing.

## A row only says so much

A row labeled Correction means an error was fixed. It does not mean retraction, and it does not mean the paper's conclusions were overturned. Whether your sentence is affected is something you have to check by reading the notice; often the fix is one affiliation, one axis label, one reported statistic. When a paper has several notices, do not stop at the top row. Compare them by date — the date shown is the notice's date, not the publication date — and see which one lands inside the passage you rely on.

One more boundary. No match means the Crossref Retraction Watch snapshot has nothing for that query, not that the paper is clean. Snapshots lag; a freshly posted notice may not be included yet. When certainty matters, the journal's own page is still the place to confirm. The tool saves the first pass through the journals, nothing more.

My habit now is simple: before I cite a paper, run its DOI through the lookup. If something comes back, read the notice and decide. If nothing does, keep writing, and glance at the journal page for version info while I am there. Thirty seconds up front beats hearing from a reviewer that the sentence you quoted was corrected last October.
