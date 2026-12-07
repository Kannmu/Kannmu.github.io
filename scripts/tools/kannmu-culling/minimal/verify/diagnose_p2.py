#!/usr/bin/env python3
"""Isolate the Phase A P2 score error after a measured failure; never changes it."""
from __future__ import annotations

import argparse
import base64
import json
from pathlib import Path
import os
import subprocess
import sys
import tempfile

import numpy as np

for folder in ('model', 'resize'):
    sys.path.insert(0, str(Path(__file__).parent.parent / folder))
from contract import require_niu, verified_resize_lock, sha256, put_json  # noqa: E402
from pixel_reference import decode_rgb, prepare_rgb  # noqa: E402


def load(p):
    return json.loads(p.read_text(encoding='UTF-8'))


def diagnose(root):
    qa = root / 'qa'
    if (qa / 'stage_b_once.json').exists():
        raise ValueError('This is a before-blind, failure-only investigation')
    fixture_path = qa / 'browser_fixtures.json'
    tested = load(qa / 'stage_a_browser.json')
    fixture = load(fixture_path)
    stage = load(root / 'web-stage/stage.json')
    if (tested['gates']['P2']['status'] != 'FAIL' or not tested['gates']['P2']['measured']
            or fixture['provenance'] != 'nonblind-stage-a' or tested['fixtures_sha256'] != sha256(fixture_path)
            or tested['web_fingerprint_sha256'] != stage['fingerprint_sha256'] or tested['artifact']['sha256'] != stage['artifact']['sha256']):
        raise ValueError('Require authentic Stage A P2 scores and the identical served candidate')
    kernel = verified_resize_lock(root)['python_resampling']
    manifest = {'diagnostic_only': True, 'int8_sha256': stage['artifact']['sha256'],
                'web_fingerprint_sha256': stage['fingerprint_sha256'], 'fixtures': []}
    for row in fixture['parity']:
        photo = Path(row['path']).resolve(strict=True)
        if not photo.is_relative_to(qa) or sha256(photo) != row['sha256']:
            raise ValueError('Changed non-blind P2 fixture')
        with decode_rgb(photo) as image:
            rgb = prepare_rgb(image, kernel)
        only = {k: row[k] for k in ('id', 'path', 'sha256', 'python_score', 'python_int8_score')}
        manifest['fixtures'].append(only | {'pillow_rgb_base64': base64.b64encode(rgb.tobytes()).decode('ascii')})
    node = Path.home() / '.nvm/versions/node/v22.22.0/bin/node'
    tools = root.parent / 'aesthetic-end2end/browser-tools'
    proc_env = os.environ | {'PLAYWRIGHT_ROOT': str(tools / 'node_modules/playwright'),
                            'CHROME_PATH': str(tools / 'chromium/chrome-linux64/chrome')}
    runner = root / 'preview-repo/scripts/tools/kannmu-culling/minimal/web/diagnose-tensors.mjs'
    out = qa / 'p2_tensor_attribution.json'
    with tempfile.TemporaryDirectory(dir=qa, prefix='tmp-p2-tensors-') as scratch:
        manifest_path = Path(scratch) / 'same_tensors.json'
        put_json(manifest_path, manifest)
        subprocess.run([node, runner, root, manifest_path, out], env=proc_env, check=True)
    evidence = load(out)
    pairs = {p['sha256']: p['browser_score'] for p in tested['gates']['P2']['measured']['scores']}
    rows = evidence['samples']
    if len(rows) != len(pairs) or len(pairs) != 50:
        raise ValueError('Diagnostic did not preserve the exact 50-image source cohort')
    keys = ('same_tensor_quantization_delta', 'same_tensor_runtime_delta', 'same_browser_native_preprocessing_delta',
            'rgb_pixel_mae_pillow_vs_canvas')
    evidence['p50_p95_max_abs'] = {k: np.quantile([abs(r[k]) for r in rows], [.5, .95, 1]).tolist() for k in keys}
    evidence['repeat_vs_formal_browser_max_abs'] = max(abs(pairs[r['sha256']] - r['canvas_wasm_int8']) for r in rows)
    put_json(out, evidence)
    print(json.dumps(evidence['p50_p95_max_abs']), flush=True)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('private_experiment', type=Path)
    args = cli.parse_args()
    os.umask(0o077)
    diagnose(require_niu(args.private_experiment))
