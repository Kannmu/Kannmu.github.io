---
name: kannmu-research-publishing
description: Find journals, article processing charges, conference proceedings, DOI metadata, and retraction or correction notices.
---

# Research and publishing

Start with the exact ISSN, DOI or PMID if you have it. Check the fields listed in each tool guide to see how to match variants. Open the summary first when one is available, and load the full JSON only if you need records the summary does not show.

- [OA Journal Finder: DOAJ ISSN, topic and language filters](https://kannmu.com/tools/oa-journal-finder/llms.txt)
- [APC Compare: original fees, waivers and other charges](https://kannmu.com/tools/journal-apc-compare/llms.txt)
- [Proceedings Finder: DBLP series, year and subject](https://kannmu.com/tools/conference-proceedings/llms.txt)
- [Publication Trends: Crossref DOI counts by journal and year](https://kannmu.com/tools/journal-output-trends/llms.txt)
- [Paper Status Lookup: Retraction Watch notices](https://kannmu.com/tools/paper-status-lookup/llms.txt)
- [DOI Metadata Coverage: ORCID/ROR/license/reference shares](https://kannmu.com/tools/ai-doi-metadata/llms.txt)
- [Evaluation Dataset Audit: declared licenses and split sizes](https://kannmu.com/tools/evaluation-dataset-audit/llms.txt)
- [Web Slop Index: dated aggregate language trends](https://kannmu.com/tools/web-slop-index/llms.txt)

Report journals with no article processing charge (APC), journals with unknown APC status and any other fees separately. Check for multiple ISSNs for a journal and multiple notices for a paper. If the lookup finds nothing, say that the cited snapshot contains no match. It may leave out some notices. When giving a Crossref count, say how many DOI records Crossref indexed. Publications without an indexed DOI are outside that count.

Find the official resource links in the [tool catalog](https://kannmu.com/tools/catalog.json). If you need the static JSON snapshot, open the full file and apply the filters in the tool guide locally. Include the original source URL and the snapshot date in UTC, and say what the record count measures.
