#!/usr/bin/env python3
"""Check whether opt-in cuDNN TF32 changed any actual preflight P1/P2 reference value."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import os
import sys

import numpy as np
import torch

for folder in ('model', 'resize'):
    sys.path.insert(0, str(Path(__file__).parent.parent / folder))
from contract import require_niu, verified_resize_lock, sha256, train_rows, put_json  # noqa: E402
from stage_a import checked_models, frame, score_metrics  # noqa: E402
from pixel_reference import prepare_rgb  # noqa: E402


def load(p):
    return json.loads(p.read_text(encoding='UTF-8'))


def audit(root):
    qa = root / 'qa'
    kernel = verified_resize_lock(root)['python_resampling']
    if (qa / 'stage_b_once.json').exists():
        raise ValueError('This diagnostic must run before any blind access')
    model, _, exp, _ = checked_models(root)
    torch.set_num_threads(2)
    torch.set_float32_matmul_precision('highest')
    model.cuda()
    train, _ = train_rows(root)
    by_id = {r['id']: r for r in train}
    p1_path = qa / 'P1_pairs.json'
    p2_path = qa / 'browser_fixtures.json'
    p1 = load(p1_path)
    fixtures = load(p2_path)
    chromium = load(qa / 'stage_a_browser.json')
    if (exp['ema_sha256'] != fixtures['fp32_ema_sha256'] or exp['int8']['sha256'] != chromium['artifact']['sha256']
            or sha256(p2_path) != chromium['fixtures_sha256']):
        raise ValueError('Different model, input or browser QA report')
    by_sha = {r['sha256']: r['browser_score'] for r in chromium['gates']['P2']['measured']['scores']}
    n = {'P1': ([by_id[x['id']] for x in p1], [x['fp32'] for x in p1], [x['int8'] for x in p1]),
         'P2': (fixtures['parity'], [x['python_score'] for x in fixtures['parity']],
                [by_sha[x['sha256']] for x in fixtures['parity']])}
    out = {'diagnostic_only': True, 'candidate_sha256': exp['int8']['sha256'], 'ema_sha256': exp['ema_sha256'],
           'old_p1_pairs_sha256': sha256(p1_path), 'old_p2_fixtures_sha256': sha256(p2_path), 'reference_check': {}}
    with torch.inference_mode():
        for k, (rows, recorded, int8) in n.items():
            values = {'tf32_allowed_conv': [], 'ieee_conv': []}
            for i in range(0, len(rows), 8):
                rgbs = []
                for r in rows[i:i+8]:
                    with frame(r) as photo:
                        rgbs.append(prepare_rgb(photo, kernel))
                x = torch.from_numpy(np.stack(rgbs)).cuda()
                for token, precision in [('tf32_allowed_conv', 'tf32'), ('ieee_conv', 'ieee')]:
                    torch.backends.cudnn.conv.fp32_precision = precision
                    values[token].extend(model(x).cpu().tolist())
            ieee = values['ieee_conv']
            old = values['tf32_allowed_conv']
            diff = np.abs(np.asarray(recorded) - ieee)
            result = score_metrics(ieee, int8)
            rho_min, delta_max = (.992, 2.) if k == 'P1' else (.990, 2.5)
            out['reference_check'][k] = {'n': len(rows), 'ieee_reference_matches_original_exactly': bool(not diff.any()),
                    'recorded_vs_ieee_abs_max': float(diff.max()), 'recorded_vs_tf32_permitted_abs_max': float(np.abs(np.asarray(recorded) - old).max()),
                    'same_threshold_ieee_result': result, 'same_threshold_pass': result['spearman'] is not None and result['spearman'] >= rho_min and result['max_abs_delta'] <= delta_max,
                    'ieee_values': [{'id': row['id'], 'sha256': row['sha256'], 'score': v} for row, v in zip(rows, ieee)]}
    put_json(qa / 'fp32_reference_audit.json', out)
    print(json.dumps({k: {a: b for a, b in v.items() if a != 'ieee_values'} for k, v in out['reference_check'].items()}), flush=True)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('private_experiment', type=Path)
    args = cli.parse_args()
    os.umask(0o077)
    audit(require_niu(args.private_experiment))
