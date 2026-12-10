---
name: kannmu-research-publishing
description: Find journals, article processing charges, conference proceedings, DOI metadata, and retraction or correction notices.
---

# Research and publishing

Start with the exact ISSN, DOI or PMID when available. Resolve variants through the data fields described in each context. Use the compact summaries before opening the large complete JSON files.

- [OA Journal Finder: DOAJ ISSN, topic and language filters](https://kannmu.com/tools/oa-journal-finder/llms.txt)
- [APC Compare: original fees, waivers and other charges](https://kannmu.com/tools/journal-apc-compare/llms.txt)
- [Proceedings Finder: DBLP series, year and subject](https://kannmu.com/tools/conference-proceedings/llms.txt)
- [Publication Trends: Crossref DOI counts by journal and year](https://kannmu.com/tools/journal-output-trends/llms.txt)
- [Paper Status Lookup: Retraction Watch notices](https://kannmu.com/tools/paper-status-lookup/llms.txt)
- [DOI Metadata Coverage: ORCID/ROR/license/reference shares](https://kannmu.com/tools/ai-doi-metadata/llms.txt)
- [Evaluation Dataset Audit: declared licenses and split sizes](https://kannmu.com/tools/evaluation-dataset-audit/llms.txt)
- [Web Slop Index: dated aggregate language trends](https://kannmu.com/tools/web-slop-index/llms.txt)

Report APC-free, unknown and other-fee status separately. A title can have several ISSNs and a paper can have several notices. A lookup miss means not found in the cited snapshot, not proof of no notice. Crossref counts are indexed DOI records, not all publications.

Read [the tool catalog](https://kannmu.com/tools/catalog.json) for canonical resource URLs. If a static JSON snapshot is needed, follow the context and filter the full JSON locally. Return the original source URL, snapshot UTC date, and what the record count represents.
