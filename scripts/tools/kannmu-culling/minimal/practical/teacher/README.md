# Practical private appeal teacher

Only the official SigLIP `vit_so400m_patch14_siglip_384.webli` image encoder is used (pinned revision and artifact SHA-256). Reuse the already available read-only upstream safetensors cache, not any finetuned model. CUDA inference is frozen BF16 on NiuLab-Zero and acquires the shared practical `.cuda.lock`; the small ridge fit is CPU-only.

The encoder receives the complete EXIF-oriented photo frame, white alpha composite, converted sRGB, bicubically fitted to the native 384 px view on a neutral `(128,128,128)` canvas. The 1,152-dimensional pooled vector is L2-normalized. Neither filenames, source flags, aspect metadata nor any quality labels enter the linear head. The JPEG decoder always uses a full source decode and admitted file bytes are rehashed before decode. Output feature shards are resumable only when their input projection and bytes match the existing cache receipts.

Human appeal fit is limited to the independently audited AVT development material: 110 + 144 fit images and 46 + 33 untouched development images from the 500px-CC0 and AADB subsets respectively. There is no Commons proxy or technical MOS input to this head. Alpha is chosen by five-fold grouped validation on the fit split alone; a photographer/scene or exact image-byte duplicate can never straddle two folds. The independent development report includes each source's Spearman and clustered bootstrap 95% interval, not test-set estimates. Frozen external pretrained data could have unknown historical membership; the nonblind input audit is about this task's data access only.

The unlabeled cohort uses the audited 24,997 + 25,000 Unsplash/COCO inventory. Image IDs are drawn by a fixed digest of `(seed, ID)` and each source has identical five-bin aspect quotas of 4,000. The 400 reserve embeddings allow same-bin replacement if any candidate shares an exact SHA or group with the labeled AVT data; scores and encoded metadata do not participate in selection. Pseudo labels have the raw teacher contract `[0,1]`, a direct clipped estimate of `(MOS−1)/4`, not domain membership or quality probabilities. The head has no post-fit dev calibration.

## Run on Niu-Lab

```sh
R="$HOME/Work/KannmuCulling/aesthetic-minimal/practical"
PY="$HOME/miniconda3/envs/livecrop/bin/python"
T="$R/code/teacher"
umask 077
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
"$PY" -B "$T/extract.py" "$R" unlabeled     # no ratings needed
"$PY" -B "$T/extract.py" "$R" supervised    # requires independently audited AVT development inputs
"$PY" -B "$T/fit_teacher.py" "$R"
"$PY" -B "$T/test_teacher.py"
```

All feature caches, the small learned affine fit, SHA receipts and target files are under the private run directory. `data/teacher_report.json` is written atomically **after** `data/pseudo_appeal.jsonl` and pins it by SHA-256. An integrating consumer should require both files and verify the digest. The pseudo file carries `{id,domain,group,path,sha256,split:'train',target,axis:'appeal'}` per row. Do not copy the weights, images or per-image pseudo targets into Git or the site.
