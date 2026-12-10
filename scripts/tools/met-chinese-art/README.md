# Chinese Artifacts: A Met Selection

From the repository root, use Python 3.10+ (standard library only) and Node 22+ for the filter tests:

```sh
python -B scripts/tools/met-chinese-art/refresh.py --discover
python -B scripts/tools/met-chinese-art/refresh.py
python -B scripts/tools/met-chinese-art/refresh.py --check
python -B -m unittest discover -s scripts/tools/met-chinese-art -p 'test_*.py'
node --test scripts/tools/met-chinese-art/gallery.test.mjs
```

`--discover` lists the first eight results of each small topic query against The Met’s `v1.1/search`. It uses Asian Art (`departmentId=6`), `geoLocation=China`, and image/date filters. Review candidates before changing [selection.json](selection.json). Each approved ID carries translations paired with the exact source strings; when a source string changes, the current official wording is used for that field and the collector prints a translation review message.

Weekly or manual refreshes check the approved IDs via `v1/objects/{id}`. They require explicit public-domain status, The Met's Asia department attribution to China, and a valid, budgeted `primaryImageSmall` JPEG from the museum’s CDN. The source JPEGs are already compressed; each must fit 150,000 bytes and the entire selection must fit 6,000,000 bytes. The gallery never requests images from the CDN. The date tracks published data changes, not checks. Three workers share a rate limiter; transient failures are retried and end the run without replacing the existing snapshot. Confirmed losses from the official record or CDN are logged and pruned, subject to a minimum of 30 objects and a significant-loss guard; a guard failure needs human review before publishing.

The [snapshot](../../../src/data/site/met_chinese_art.json) is the commit point. New immutable JPEGs are written first, then the verified JSON is atomically replaced, then obsolete paths previously owned by the snapshot are pruned. `--check` validates the schema, ordering, file type, dimensions, SHA-256, and budgets without network access.

Use one weekly job (or a manual trigger), with a shared workflow concurrency group and an offline check after refresh. Stage the snapshot only after both steps succeed. Stage only the same-run union of referenced `thumbnail.path` values from before and after the refresh, rooted at [thumbs](../../../public/tools/met-chinese-art/thumbs/). Paths must be `thumbs/<object_id>-<sha256>.jpg` where the SHA-256 is all 64 lowercase hex digits, and files must be regular; deletions are limited to verified prior references. Do not recursively stage the thumbnail directory.
