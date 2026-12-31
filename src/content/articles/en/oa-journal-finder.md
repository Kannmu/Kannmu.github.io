---
title: "oa-journal-finder"
lang: "en"
date: "2026-12-31"
permalink: "/en/oa-journal-finder/"
translation_key: "oa-journal-finder"
project_page: "/tools/oa-journal-finder/"
original_post: "/zh/2026/12/31/oa-journal-finder/"
---

The shortlist came secondhand: a single line reading PLOS ONE, no journal number, and a lab meeting where nobody agreed on how the initials were pronounced. What everyone did agree on was the abbreviation, which is exactly the kind of thing two different journals can share. So I opened the journal's own site, copied the ISSN off the footer, and held onto that string instead of the name.

## Check the number before the name

Open **Search all journals** and paste the print or online ISSN into **Title or ISSN**. Both formats work; the site usually lists both, one for the paper edition and one for the web edition. For `1932-6203` the DOAJ snapshot returns PLoS ONE, records English as the manuscript language, and lists an article processing charge (APC). Capitalization differences between your notes and the directory don't matter here, because you're matching digits, not spelling.

The tables on the landing page are only samples from the snapshot, shown so you can see how fields are laid out. Anything you actually need to look up goes through the search box.

If you don't have an ISSN yet, you can narrow by **Subject** and **Manuscript language**. Subject is DOAJ's broad bucket, and manuscript language is what the directory recorded. I tried the reverse order once — Medicine plus English, with no number — and ended up scrolling through dozens of results without any way to tell which one my advisor meant. Better to pin the identity first, then browse.

![oa-journal-finder screenshot](/img/articles/oa-journal-finder/screenshot.webp)

## What the fee field actually says

APC means article processing charge, the money the author pays after acceptance. Two statuses in the tool get misread constantly:

- **No APC** is a status reported in the directory — the journal states it doesn't charge one.
- **APC price unknown** means the snapshot holds no figure. It does not mean free.

Both are directory records, not our verification. For a real budget, follow the **Journal site** link and read the current fee page. The label Medicine or Science is even coarser: it tells you nothing about whether the journal takes your particular manuscript type. Case reports, replication studies, and negative results get very different welcome from one title to the next, and a subject tag can't speak to that. Same for manuscript language — whether the directory means abstract or full text is worth confirming with the journal itself.

## Where to go after the match

Each result carries a **Journal site** link. I read the author instructions first for scope and accepted article types, then the fee section. If you want to compare costs across several titles, take the same ISSN into the [APC comparison tool](/tools/journal-apc-compare/) and line up the fee statuses side by side. That tool reads the same snapshot, so treat both as pointers and confirm the figure on the publisher's page before you commit.

My three-step habit: an ISSN to rule out duplicates, subject and language to narrow, author instructions and the fee page to decide. This tool settles whether two mentions refer to the same journal. It won't tell you whether that journal is worth submitting to.
