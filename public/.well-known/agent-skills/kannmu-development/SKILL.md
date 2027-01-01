---
name: kannmu-development
description: Check AI SDK releases, Python wheel coverage, open-source adoption, and local file-merging formats.
---

# Development and open source

Start by finding the release in the right registry. The dates from npm and PyPI refer to different packages. When you cite a result, give the exact version, the platform tags and the source.

- [SDK Release Gap: compare stable JavaScript/Python release dates](https://kannmu.com/tools/ai-sdk-release-gap/llms.txt)
- [Wheel Coverage: Python ABI and platform tags](https://kannmu.com/tools/ai-wheel-coverage/llms.txt)
- [AI OSS Reality Check: repository and package metrics](https://kannmu.com/tools/ai-oss/llms.txt)
- [Text File Merger: public format and option manifest](https://kannmu.com/tools/text-file-merger/llms.txt)

If the data does not link a repository to a registry entry, report its download count as unknown. Check the wheel tags against each target machine before assuming the wheel will work there. For a merge, use only the files supplied for the current task. The public manifest lists formats and options and contains no input files.

Find the official resource links in the [tool catalog](https://kannmu.com/tools/catalog.json). If you need the static JSON snapshot, open the full file and apply the filters in the tool guide locally. Include the original source URL and the snapshot date in UTC, and say what the record count measures.
