---
title: "journal-output-trends"
lang: "en"
date: "2026-12-31"
permalink: "/en/journal-output-trends/"
translation_key: "journal-output-trends"
project_page: "/tools/journal-output-trends/"
original_post: "/zh/2026/12/31/journal-output-trends/"
---

I wanted a quick way to ask how many papers a journal puts out each year. The obvious route is to find its ISSN and count DOI records. The first snag shows up before any counting starts: a journal usually carries two ISSNs, one for print and one for the electronic edition. Which do you type into the search box?

## A print ISSN gets you there, but the heading shows another

I tried Nature. I entered `0028-0836`, the number on the print cover, and picked Nature from the list. The table heading that came back was `1476-4687`.

The print ISSN only did the finding. The electronic one is what the actual Crossref query uses. The two are not counted separately and then added together — do that and the totals silently double, which looks plausible enough to slip past.

In this snapshot Nature goes from 3,622 records in 2020 to 4,550 in 2025, a difference of 928. All that gap says is that Crossref holds 928 more `journal-article` records under Nature's name. It does not mean the editors accepted 928 extra manuscripts.

![journal-output-trends screenshot](/img/articles/journal-output-trends/screenshot.webp)

## What year does a record land in

Each record is filed by the Crossref publication year, in UTC. When the DOI metadata was deposited to Crossref doesn't matter: a paper published on 31 December 2025 (UTC) stays in 2025 even if its record was only added in March 2026.

The record type is filtered too. Only `journal-article` counts; editorials, corrections, comments and news pieces are left out. So the number is "items the journal labels as articles," not everything that ever appeared in the magazine.

The window is fixed at the six most recent complete calendar years, so every journal is held to the same stretch of time and nobody has to worry about one journal updating a few days slower than another.

## Reading two journals side by side

You can put up to three journals in one comparison. Questions like "which one is growing faster" are easier to answer when the columns sit next to each other, but check three things first: that the ISSNs in the headings measure the same thing, that the years are complete, and that none of them shows **Unknown** where you need a number — that means the count was never verified and cannot be read as zero.

**0** is a different case entirely. It means the query ran and matched nothing. The two look similar in a table and mean very different things.

## Where it stops being useful

If you want the output of one section, one sub-journal, or one special issue for a given year, this table won't give it to you; check the journal's own archive instead. It also says nothing about citations, downloads, or review times. It counts DOI records and stops there.

So treat it as a ruler. Used the same way on several journals, it shows trends and rough scale well. Bring it into an argument about journal quality or influence and you're asking for more than it has.
