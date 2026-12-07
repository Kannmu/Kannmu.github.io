# Practical private once-only reference evaluation

Do not run the blind action while implementing/testing. This directory uses only synthetic inputs in [offline tests](test_offline.py). The actual reference opener is behind a persistent exclusively created and fsynced terminal attempt marker; failures or interruptions cannot be retried by this CLI. Do not copy model, receipt, reference, or report bytes into Git or the public site.

## Inputs and authorization

Run only from the NiuLab-Zero owner-only experiment snapshot. The root is `/home/kannmu/Work/KannmuCulling/aesthetic-minimal` (not its `practical` child). The exact SHA-256 of the completed release lock must be authorized separately before using the blind action; do not generate it from an arbitrary mutable lock inside that action. No option resets, changes reference memberships, consumes historical predictions, or reruns a failed/finished test. The candidate may be locked only after real browser functionality (including native MCP and nested gallery/CSV) is verified; superseded numerical limits are not release gates.

The release-lock file is `$R/practical/qa/release_lock.json`. Keys: `phase:"locked-before-blind"`, `files` mapping canonical paths relative to `$R` → lowercase SHA-256, `model_sha256`, `web_fingerprint_sha256`, `browser_proof:"practical/qa/browser.json"`, `codec_lock:"practical/qa/codec_lock.json"`, `web_stage:"practical/web-stage/stage.json"`, `browser_fixtures:"practical/qa/browser_fixtures.json"`. The evaluator checks the actual stage fingerprint (`sha256(JSON.stringify(stage_without_fingerprint))`, stage property order preserved), every served static/codec file, the staged browser model manifest, the frozen original fixtures, and that real Chromium proof refers to all the same bytes. Candidate `model.json` binds the single score graph, `student.pt` and `selection.json`. The codec lock declares the chosen implementation, side 192, RGB letterbox `[124,116,104]`, and `python_reference.faster_decode` to pass to `prepare` on the exact bytes hashed by the evaluator.

Include all of `REQUIRED_FILES` in [the lock verifier](integrity.py), including the exact five evaluation pipeline scripts, and these selected training inputs:

- `practical/artifacts/training/<direct-or-distilled>.json` for the chosen student checkpoint;
- `practical/data/supervised.jsonl` and `practical/data/supervised_audit.json`, or `avt_supervised.jsonl` and `avt_supervised_audit.json` selected explicitly by a pinned `practical/qa/train_input_selection.json`. If the selector is present, pin it even for the full supervised set;
- if distilled, also pin `practical/data/{pseudo_appeal.jsonl,teacher_report.json,avt_supervised.jsonl,avt_supervised_audit.json}`. The teacher used AVT-only approval even when the student uses additional audited technical supervision. Pseudo rows are checked against the exact earlier admitted train manifest by ID, domain, group, file locator, and encoded SHA;
- `practical/baselines/public.onnx`, `practical/baselines/public.json`, the old private EVA-02 graph, the old resize lock/Python reference, and original `manifests/dataset_audit.json` and `manifests/manifest_train.jsonl`. The historical public manifest geometry and display slope/intercept are pinned to the original production contract.

Optionally verify the sealed lock using the nonblind-only preflight; it performs synthetic graph input/output checks and never opens references. Only after explicit authorization for the SHA-identified lock, invoke the once-only mode (run **one or the other**, and do not call the authorized mode during development):

```sh
R="$HOME/Work/KannmuCulling/aesthetic-minimal"
PY="$HOME/miniconda3/envs/livecrop/bin/python"
export PYTHONPATH="$R/tools/ort-wheels:$R/tools/ort-extra"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1

# Safety check only, no blind access:
"$PY" -B "$R/practical/code/eval/evaluate_once.py" "$R" \
  --preflight --expected-lock-sha256 "$PREAUTHORIZED_LOCK_SHA256"

# One permitted real run after explicit authorization, never from a test:
"$PY" -B "$R/practical/code/eval/evaluate_once.py" "$R" \
  --authorize-blind-run --expected-lock-sha256 "$PREAUTHORIZED_LOCK_SHA256"
```

Synthetic tests with no private model/dataset/receipt involvement:

```sh
"$PY" -B "$R/practical/code/eval/test_offline.py"
```

## Terminal evidence and statistics

The owner-only outputs are `$R/practical/qa/stage_b_once.json` (permanent allocation) and `$R/practical/qa/stage_b.json` (aggregate success or failure). On failure after allocation the marker remains; an external kill may leave no final report, but still does not permit retry. Completion terminal record includes release/model/checkpoint/browser/codec/receipt/run hashes, lineage, actual CPU ORT and pixel contract, ordered prediction fingerprints (not per-image traces), and the following descriptive results:

- `metrics.E1`: AVT frozen Pixabay 175, Spearman and correct order for normalized-MOS gaps ≥0.1 and different groups; tied predictions receive half credit.
- `metrics.E2`: Commons deduplicated 69, ROC-AUC with ties receiving half credit.
- `metrics.E3`: KonIQ all 10,073, Spearman against native technical MOS. The same 3,000 paired scene-resamples use preindexed weighted midranks, avoiding repeated sorting on the large corpus.
- `metrics.Q2`: individual model population standard deviation, IQR, score quantiles, unique score count and `0–2 ∪ 98–100` saturated fraction on 244 merged AVT/Commons scores.

For E1/E2/E3 all three models share the same 3,000 group-bootstrap draws per cohort; report per-model 95% percentile intervals and paired candidate-minus-baseline intervals with finite-draw counts. Unidentifiable correlations stay `null`. The candidate uses one 192 RGB input and one graph-owned display score. Old dynamic QUInt8 runs one image per call. The public model uses the originally published side-288 ONNX and display map, ranking by unrounded logits; its Python view uses the original fit/padding geometry, not a byte claim about Canvas. For the historical full-decode comparison paths, a narrow fallback replicates grayscale to RGB only when the old Pillow transform fails on a valid embedded RGB ICC profile; it then still applies that profile. Usage counts per cohort appear in `runtime`, and any other decoder failure ends the attempt without dropping an image. Candidate batch ≥2 is admitted only after a synthetic equality check; dynamic quantization uses singleton inference. All results are paired on the same reference bytes, but candidate and comparison pixel pipelines are their own predeclared references.

AVT is an independent image source for this candidate within the same human-rating study, not a new independent study. The historical public model had exposure to some original KonIQ or study sources and cannot use its results as an independent generalization claim. Exact-file no-overlap does not exclude semantic near-matches or foundation-pretraining exposure. Commons is an editorial proxy; KonIQ is technical quality; none establishes same-burst choice accuracy. No blind results can change model selection or tune the product, and this action does not publish or commit anything.
