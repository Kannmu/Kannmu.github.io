# Private practical Kannmu Culling supervision

The data builder is read-only against all previous experiment directories. Run it only on `NiuLab-Zero`, with a `0700` private experiment root. Neither image bytes nor labels, caches, receipts, and weights belong in Git, a public preview, or an external upload.

## Admitted development inputs

- **Human appeal:** exactly the privately licensed, previously frozen AVT v1 `train` and `validation`: 254 + 79 images from 500px and Flickr AADB, with 18,439 + 5,829 actual human votes. The program binds the existing provenance/SHA pins and recomputes `(mean(1..5) - 1) / 4` from allowed vote histograms. Keep the existing group split. This is AVT human rating, **not** the underlying AADB label. The [TU Ilmenau study](https://doi.org/10.1109/ACCESS.2023.3292588) and the [author archive information](https://github.com/Telecommunication-Telemedia-Assessment/sophoappeal_images) specify the original sources. AVT175 is an untouched Pixabay-only photo-domain split from the **same rating study**, not a second assessment protocol or guaranteed new raters.
- **Natural technical quality:** the official [CERTH Image Blur Dataset](https://mklab.iti.gr/results/certh-image-blur-dataset/) names 630 `Undistorted` and 220 `Naturally-Blurred` real photographs in its `TrainingSet`. Labels are author categories (`1`/`0`), not MOS or independently measured pairwise preferences. The acquisition uses HTTPS ranges within the official version identified by its archive size and ETag, verifies ZIP CRC and per-image SHA-256, never fetches the published `EvaluationSet` image/member bodies, excludes the 150 artificial TRAIN derivatives, and does not read the nested RAR. Institute photographers retain copyright; use only the explicit scientific training data for private noncommercial research and cite Mavridaki & Mezaris (ICIP 2014). Groups conservatively connect known camera model, EXIF named author or camera serial, exact identity and dual-direction dHash hits, followed by deterministic component-level label-stratified 80/20-target partitioning. Unknown author aliases and drastically cropped versions cannot be completely ruled out.
- **Not admitted:** Commons R2 383 was previously evaluated as a sealed reference in `full-20261207/cnn/split-v1` even though later manifests renamed those same IDs to train/tune. Keeping previously used tests out therefore excludes all 383. MMP-2k and AVT-own remain separate frozen probes. The official AADB Drive training and warped-archive pages timed out from Niu; the university [CID2013 archive](https://doi.org/10.5281/zenodo.2647033) and UFRJ BID endpoint could not be reached either. No Flickr bulk crawl, Google Drive mirror, or access bypass is employed.

## Private execution

Copy only these scripts to `$R/data/code` and execute on Niu-Lab:

```sh
R="$HOME/Work/KannmuCulling/aesthetic-minimal/practical"
PY="$HOME/miniconda3/envs/livecrop/bin/python"
umask 077
install -d -m 700 "$R" "$R/data" "$R/data/code"
"$PY" -B "$R/data/code/freeze_avt.py" "$R"
"$PY" -B "$R/data/code/certh_acquire.py" "$R" --mode acquire --workers 8
"$PY" -B "$R/data/code/freeze_supervised.py" "$R"
```

The first command atomically publishes the immutable AVT-only `data/avt_supervised.jsonl` and `data/avt_supervised_audit.json` for appeal consumers without waiting on the optional quality data. The final union lives in `data/supervised.jsonl` and paired `data/supervised_audit.json`. Every row contains exactly `{id,domain,group,path,sha256,split,target,axis}`; path is absolute inside the private experiment, split is `train` or `dev`, target is in `[0,1]`, and axis is `appeal` or `quality`. No marketing or consumer claim can be based on these sources alone.

The paired audit binds its manifest with `manifest_sha256`, identifies per-source partitions, and attaches the independent pre-decode and post-assembly receipt SHA-256 values. The scanner can only hash encoded bytes and compare opaque ID namespaces against the original frozen AVT175 / Commons69 / KonIQ10073 references; it never reads blind truth fields or decodes any blind file. A missing reference, changed provenance, candidate SHA or source identity hit aborts admission. Cross-split candidate SHA, source ID, near-duplicate content and group checks are distinct from blind checks. An independent SHA-only intersection of zero is not proof of no semantic or pretraining overlap.
