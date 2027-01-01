---
title: "Journal Output Trends: Annual Crossref counts by ISSN"
lang: "en"
date: "2026-12-31"
permalink: "/en/journal-output-trends/"
translation_key: "journal-output-trends"
project_page: "/tools/journal-output-trends/"
original_post: "/zh/2026/12/31/journal-output-trends/"
---

Journal Output Trends counts Crossref DOI records by publication year for a set of selected journals. You can compare the counts in one chart and table. This example uses the print ISSN to find Nature, then checks the ISSN and two annual counts in its table column.

## Find Nature by its print ISSN

Enter `0028-0836` in **Journal name or ISSN**. This is Nature's print ISSN. The search narrows the choices in the drop-down lists. In **Journal 1**, choose `Nature (1476-4687)`, or leave it selected if it is already there. In the screenshot below, the three lists are set to Nature, Science, and Proceedings of the National Academy of Sciences. The interface shown is in Chinese.

![Journal Output Trends in Chinese, with Nature (1476-4687) selected in Journal 1 above the chart](/img/articles/journal-output-trends/screenshot.webp)

In the table below the chart, `1476-4687` also appears in Nature's column heading. This is the electronic ISSN the tool uses to query Crossref. A journal can have several ISSNs you can search for, and each column counts results for the one shown in its heading. Queries for the print and electronic ISSNs can find the same records, so adding the results can count records twice.

Set **Time range** to the option that covers all six years. The snapshot shown here runs from 2020 to 2025. In Nature's column, 2020 has 3,622 records and 2025 has 4,550, a difference of 928. Those figures count Crossref records that match the query in each publication year. To find out how many manuscripts the editors accepted, you would need a separate source.

<div data-article-experience></div>

## How records are counted by year

The tool uses the publication date in the Crossref record and counts years in UTC. If an article was published on 31 December 2025 (UTC) and its DOI record was deposited in March 2026, it still counts towards 2025 as long as that is its recorded publication year. Late deposits and corrections to publication dates can change the counts for earlier years.

The tool counts only DOI records with the Crossref type `journal-article`. Editorials, corrections, comments, and news pieces are left out when they are filed under other types. Whether an individual item counts depends on its type in Crossref. Each refresh uses the six most recent complete calendar years, so the journals are compared over the same period.

## Compare two or three journals in one table

Search by name or ISSN again and choose another journal in **Journal 2** or **Journal 3**. The chart and table update together. To compare only two, set **Journal 3** to **No third journal**. Use **Time range** if you only want the latest three or five years.

Check that the ISSNs in the column headings match the journals you want to compare. Then look for **Unknown** in the years you need. **Unknown** means there is no verified count. **0** means the query succeeded and found no matching records for that year. If you are calculating a year-over-year change, leave it blank when either count is unknown. If the previous count is zero, you can report how many more records the current year has. A percentage increase from zero is undefined.

For counts by section, sub-journal, or special issue, check the journal's own archive. The table gives counts of Crossref records. Citations, downloads, review times, and judgments about journal quality or influence need other sources.
