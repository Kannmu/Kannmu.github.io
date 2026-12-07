# Private minimal culling data pipeline

Run this directory on `NiuLab-Zero`, using the project’s private experiment root. These scripts do not import historical rankers, inspect blind truth, decode blind images, or run inference. **Never copy the image caches or the generated manifests into the site or Git.**

```bash
R="$HOME/Work/KannmuCulling/aesthetic-minimal"
PY="$HOME/miniconda3/envs/livecrop/bin/python"
D="$R/code/data"  # Copy only this directory's code here before running.
python3 -B "$D/00_acquire_coco.py" "$R" --workers 12
"$PY" -B "$D/01_prepare_data.py" "$R"
```

- Acquisition pins the official COCO `train2017` URL, object size, and S3 multipart ETag. If the sibling cache exists, acquisition snapshots its complete archive or sparse ZIP plus range ledger under a read lock; it does not modify the sibling. Locally rehashes existing chunks before resuming missing ranges. A failed transfer preserves `.partial` and its range ledger.
- Preparation verifies the complete central directory, SHA-256, and reconstructed official multipart ETag before drawing any COCO rows. Fully decodes all selected JPEGs with EXIF-oriented geometry; strict bins, seed `43537`, fixed quotas `[8186,2531,421,1507,12355]`, and no cross-bin fallback. An existing complete manifest is reused only with its matching audit SHA.
- The complete training candidate goes through a separate SHA-only process. It will report at most the hashes already present in training candidates that intersect a blind reference, never per-image blind values. Mandatory Unsplash hits fail closed; an exact COCO hit is replaced from the same bucket and the entire candidate is audited again. The sampler never reads a blind manifest.
- Success means **both** `manifests/manifest_train.jsonl` and `manifests/dataset_audit.json` exist; the latter includes `manifest_train_sha256`, the complete cohort counts and archive SHA, and `blind_sha256_intersections` with all three values equal to zero. JSONL rows have `id`, `domain`, `label`, `sha256`, `group`, `bucket`, `width`, `height`, `path`. Keep all 24,997 positive IDs even if encoded bytes repeat across IDs; use `group` plus duplicate SHA components for any internal grouping.

Optional metadata-only capacity probe (no effect on admission): `python3 -B "$D/probe_coco_geometry.py"`. QA candidates can be independently SHA-audited with `python3 -B "$D/sha_overlap.py" "$R" "$R/preflight/qa.jsonl" "$R/preflight/qa_sha_overlap.json" --qa`; each row requires `domain: "qa-nonblind"`, absolute approved local `path`, and the declared SHA-256, which the checker rehashes. It does not interpret any reference labels or pixels. The isolated synthetic unit suite is `TMPDIR="$R/preflight" "$PY" -B "$D/test_data.py" -v`.
