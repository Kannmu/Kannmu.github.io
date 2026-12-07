# Private Kannmu Culling preview and Chromium Stage A

This opt-in experiment does not edit the released site, recipes, assets, model or WebMCP contract in `docs/`. It stages the existing site shell, UI, ranking worker, CSV and native tool into the owner-only Niu-Lab run directory. The private overlay replaces the scorer and resize path; takes a raw score directly from the one-output ONNX graph; and retains unrounded values through sorting and native tool output. The visible gallery and CSV keep their normal rounding. The private decoder allows a 160-megapixel image (up to 16,384 px per edge and 128 MiB compressed; the sole input view is still 252×252). The header guard normally reads only a 16 KiB prefix and retains its 1 MiB fallback for long metadata segments. JPEGs still decode completely with one in-flight native bitmap; neither the private caps nor the shorter header read exclude any benchmark original or use reduced-resolution decode. WebMCP inherits the same strict explicit-byte schema and the original smaller limits.

## Build and preview

Create a lean rendered base using the existing Jekyll site shell and bilingual routes (no ads or auxiliary discovery tools are needed). From a Windows checkout with Jekyll and `jekyll-seo-tag` installed, run:

```powershell
pwsh -File scripts/tools/kannmu-culling/minimal/web/build-base.ps1 `
  -Repo (Get-Location) -Destination (Join-Path $env:TEMP 'culling-preview-base')
```

Copy that rendered base and a source snapshot with the required site `docs/` files and these scripts to Niu-Lab's private experiment (do not build into or sync the public tree; the staging command never reads public weights). The run directory and the actual final EMA, ONNX and export audit must already be on Niu-Lab. Set:

```sh
R="$HOME/Work/KannmuCulling/aesthetic-minimal"
B="$HOME/Work/KannmuCulling/aesthetic-end2end/browser-tools"
NODE="$HOME/.nvm/versions/node/v22.22.0/bin/node"
W="$R/preview-repo/scripts/tools/kannmu-culling/minimal/web"
"$NODE" "$W/stage.mjs" --repo "$R/preview-repo" --base "$R/preview-base" --run-root "$R" \
  --gpu-runtime "$B/node_modules/onnxruntime-web/dist"
"$NODE" "$W/preview.mjs" --run-root "$R" --port 7419
```

Preview at `http://127.0.0.1:7419/tools/kannmu-culling/` (or its `/zh/` route) on Niu-Lab, or via a caller-configured SSH local port forward using the same port for its loopback `Host` check. Only allowlisted same-origin static `GET`/`HEAD` responses are served. No picture upload route exists; fixtures and logs are not served. The model comes directly from its private artifact on Niu-Lab, not from the staged site directory or any production fallback. The staging inventory is `$R/web-stage/stage.json`; `files` are the SHA-256 digests of the exact default-CPU server bytes relative to `$R/web-stage/site`, `artifact` pins the direct ONNX/EMA/audit identities, and `fingerprint_sha256` hashes the remaining JSON fields in their serialized key order. All fingerprints are checked on preview startup. Review or lock the caller scripts and the Stage A report independently before any blind run.

The default is WASM-only, one thread, no proxy. Optional `--webgpu` on the preview command requests the GPU provider from a browser with an available WebGPU adapter; ONNX Runtime can fall back to WASM for unsupported operators, and session initialization also falls back to CPU if unavailable. The explicitly pinned official 1.31.1 GPU distribution must be provided via `--gpu-runtime` when staging; it is not downloaded by the page. GPU mode is for optional interactive exploration, never formal measurement. For native WebMCP use a compatible Chromium (tested with `--enable-features=WebMCP,WebMCPTesting,DevToolsWebMCPSupport --enable-blink-features=WebMCP`); photos can be ranked without browser-native tool support.

## Formal Chromium Stage A only

Build/stage the real final EMA export first. Supply a private, inference-independent locked fixture manifest, with P2 PyTorch FP32 scores from that same EMA and locked Python resize recipe. This runner never reads truth labels or any Stage B manifest. Input shape:

```text
{
  provenance: "nonblind-stage-a",
  fp32_ema_sha256: "<same SHA-256 as export_audit.json>",
  parity: [{id,path,sha256,python_score,wide_gamut_icc?,icc_sha256?}, …]  # 50, real original JPEG, actual landscape/portrait/EXIF/ICC coverage
  latency: [{id,path,sha256}, …]                             # 58 different original JPEGs; no drops
  warmup: [{id,path,sha256}, …]                              # 3 original JPEGs disjoint from timed 58
  webmcp: [{id,path,sha256}, …]                              # dedicated original JPEGs; last is page-only sentinel
  folder: {root,files:[{path,sha256}, …]}                    # exactly 1001 distinct original JPEG bytes in actual nested paths
}
```

Photo paths outside the folder are absolute, opaque IDs use letters, digits, dot, underscore and hyphen, and each eligible file retains its exact SHA-256. Folder paths are relative to its owner-only directory under the private experiment and are checked against its complete recursive filesystem inventory. No folder symlinks are accepted; a preselected album can be populated with byte-identical copies or hard links. JPEG orientation and ICC are read from headers to verify P2 coverage, never passed to the scoring model. The wide-gamut matrix primaries are verified relative to sRGB; for a genuine LUT-only wide-gamut profile, include `wide_gamut_icc: true` and its ICC payload hash to bind the attestation to the original. The P3 request still enforces the released 256 KiB/photo and 1,048,576 combined base64 characters. Use a dedicated SHA-audited P3 list with all explicit originals within those caps and a separate original at the end. If omitted, P3 tests eligible originals in input order without re-encoding and needs at least three.

```sh
export PLAYWRIGHT_ROOT="$B/node_modules/playwright"
export CHROME_PATH="$B/chromium/chrome-linux64/chrome"
"$NODE" "$W/chromium.mjs" --run-root "$R" --fixtures "$R/reports/browser_fixtures.json" \
  --out "$R/reports/stage_a_chromium.json"
```

The runner is fixed to NiuLab-Zero and real Chromium with GPU disabled. It starts an ephemeral loopback server and records `gates.P2/P3/L1/L2/L3`, raw timings and errors, and artifact, stage, resize and fixture fingerprints. A failed gate returns exit 1 and never touches Stage B. P3 uses native Chromium CDP (`WebMCP.enable/invokeTool`); it compares exact unrounded results and order, rejects URL/path/autoselect, and neither sends the page-only original nor changes the selected gallery. L1 measures the complete real UI worker call per photo; L2 times the same model inside the same worker on each photo's fully prepared tensor, outside transfer and preprocessing. Both use the same timed 58; disjoint warmup calls are not counted. L3 repeats the full nested batch, checks every raw gallery score/rank and actual local CSV, and counts live workers and object URLs. It records sampled renderer proportional-set size and post-GC page heap/backing storage after clearing each batch. This is bounded mid-batch and retained-memory evidence from a finite repeat test, not a proof of leak absence for arbitrary sessions.

## Diagnostic-only smoke

To check the prototype, stage with `--diagnostic` against `preflight/export_probe/export_audit.json` and use `smoke.mjs`. It serves from separate `preflight/browser-diagnostic/web-stage`, exercises synthetic JPEGs only, and reports warmed single-thread inference on one deterministic standard tensor. Even if diagnostic measurements are favorable they are not any of the release gates. The actual Chromium harness cannot use the diagnostic stage or export.
