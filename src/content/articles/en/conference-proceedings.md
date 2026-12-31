---
title: "conference-proceedings"
lang: "en"
date: "2026-12-31"
permalink: "/en/conference-proceedings/"
translation_key: "conference-proceedings"
project_page: "/tools/conference-proceedings/"
original_post: "/zh/2026/12/31/conference-proceedings/"
---

Which CHI 2025 volume are you looking at?

A citation lands on your desk with a tail like *CHI '25: Proceedings of the 2025 CHI Conference on Human Factors in Computing Systems*. You want the DBLP record for that paper, and you want to be sure it's the one everyone cites as the main proceedings rather than a companion. You could just type the title into DBLP, and it would work. But there's a fact that trips people up first: one CHI is not one volume.

## A conference year is several books

CHI publishes its full papers as the Proceedings volume, and its short papers, posters and late-breaking work as Extended Abstracts, which is a separate volume with its own title and its own page numbering. Then there are workshops and other companion volumes on top. If the citation in front of you says Extended Abstracts, you can page through the main Proceedings contents all afternoon and never find it.

So the order of operations is: pin down the volume first, then find the paper inside it. This tool exists to make that first step a lookup instead of a hunt.

## Pick the series, then the year

Type the conference abbreviation — CHI — into the search box. If the result list is noisy, narrow it with **Series** set to CHI and **Publication year** set to 2025. What's left is the handful of volumes DBLP files under CHI with a 2025 publication date.

One row is one volume, not one edition of the conference. The main proceedings row carries the title *Proceedings of the 2025 CHI Conference on Human Factors in Computing Systems*. Compare that title against the volume name at the end of your citation. If they match, the paper lives here, assuming it belongs to the main proceedings at all. If they don't, it's probably sitting in a companion volume — check another row.

Know the conference but not which year the volume came out? **Series index** jumps to DBLP's list of CHI volumes across years, so you can scan the names in one place instead of trying years one by one.

## Open the contents

Once you've settled on the main volume, open **Contents** for the list of entries in it — titles, authors, page ranges, the same table DBLP keeps. Find your paper by title and confirm it's the one you meant.

If you want to see what a single record looks like, the page also keeps an example-paper link that opens one DBLP entry directly. It's faster for checking author order, DOI or page numbers than scanning a long contents list.

![conference-proceedings 运行画面](/img/articles/conference-proceedings/screenshot.webp)

## Why 1,249 is not an acceptance count

The CHI 2025 main proceedings row shows 1,249 indexed records in the snapshot.

Two boundaries on that number. First, it counts catalog entries DBLP attaches to that volume, one entry per count. It is not the number of research papers the conference accepted, and it does not include entries from the other CHI 2025 volumes — Extended Abstracts, workshops — because those are counted on their own rows. Second, DBLP's table of contents also lists panels, keynotes and doctoral consortium entries alongside full papers, and all of them are counted here. So 1,249 is neither a denominator for an acceptance rate nor something to set beside the official paper count.

Its job is a rough sense of how thick the volume is and confirmation that the snapshot covers it. For anything statistical, go back to the conference's own materials.

## What it does, and what it leaves out

The data comes from a DBLP snapshot; volume titles, years and entry mappings are copied as-is. Snapshots refresh on a schedule, so a conference that ended last week may not appear yet. If the year you need is missing, DBLP itself is the more current place to look.

The tool doesn't rate papers, doesn't serve abstracts or PDFs, and doesn't try to. It answers one question — which volume does this paper live in — and then confirms the entry is actually there. Reading and citing still happen through the ACM Digital Library or the links DBLP keeps. What it does buy you is catching a wrong citation volume before you start searching: if the reference says Proceedings where it should say Companion, you find out at the row, not after a dead end.
