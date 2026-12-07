#!/usr/bin/env python3
"""Summarize measured failure mechanisms, using only private Phase A evidence."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import os
import sys

import numpy as np
from scipy.stats import spearmanr

sys.path.insert(0, str(Path(__file__).parent.parent / 'model'))
from contract import require_niu, put_json, sha256, utc  # noqa: E402


def load(p):
    return json.loads(p.read_text(encoding='UTF-8'))


def quantiles(l):
    return np.quantile(l, [0.50, 0.95, 1]).tolist()


def rho(x, y):
    return float(spearmanr(x, y).statistic) if len(x) > 1 and np.ptp(x) and np.ptp(y) else None


def analyze(root):
    report_path = root / 'verification_report.json'
    data = load(report_path)
    gates = data['gates']
    out = {'report_source_sha256': sha256(report_path), 'recorded_utc': utc(), 'uses_blind_scores_or_labels': False,
           'failed_gates': data['failure_ids'], 'findings': {}}
    result = out['findings']
    if gates['S1']['measured']:
        m = gates['S1']['measured']
        result['S1'] = {'observed': {'rho': m['spearman'], 'mae': m['mae'], 'largest_change': m['max_abs_delta']},
                        'rank_stability_by_area_retained': m['error_segments'], 'examples': m['largest_score_changes'][:3],
                        'interpretation': 'Strict center-crop changes image content, scale and letterbox together. Area segments are descriptive, not isolated causal effects.'}
    q1_path = root / 'qa/Q1_pairs.json'
    if gates['Q1']['measured'] and q1_path.is_file():
        m = gates['Q1']['measured']
        pairs = load(q1_path)
        resized_blur_sigma = [1.8 * 252 / max(x['oriented_width'], x['oriented_height']) for x in pairs]
        impossible_count = sum(x['pixel_mae_rgb_uint8'] == 0 for x in pairs)
        result['Q1'] = {'strictly_decreased_fraction': m['strict_drop_fraction'], 'mean_score_drop': m['mean_drop'],
                         'pixel_mae_p50_p95_max': m['pixel_mae_p50_p95_max'], 'identical_tensors': impossible_count,
                         'max_possible_strict_drop_fraction_given_identical_tensors': 1 - impossible_count / len(pairs),
                         'resized_sigma_px_by_geometry_p50_p95_max': quantiles(resized_blur_sigma),
                         'score_drop_by_original_megapixels': m['error_segments'],
                         'pixel_mae_vs_score_delta_spearman': rho([x['pixel_mae_rgb_uint8'] for x in pairs], [x['delta'] for x in pairs]),
                         'examples': m['largest_score_changes'][:3],
                         'interpretation': 'Original-file blur scale is attenuated by fixed downsampling; this is a measured signal-size comparison, not a proof that a different model cannot meet the threshold.'}
    p1_path = root / 'qa/P1_pairs.json'
    if gates['P1']['measured'] and p1_path.is_file():
        items = load(p1_path)
        result['P1'] = {'n_abs_delta_over_2': sum(abs(x['delta']) > 2. for x in items),
                         'largest': sorted(items, key=lambda x: -abs(x['delta']))[:5],
                         'spearman_by_domain': {k: rho([x['fp32'] for x in items if x['id'].startswith(k + ':')],
                                                       [x['int8'] for x in items if x['id'].startswith(k + ':')])
                                                for k in ('unsplash-lite', 'coco-casual')}}
    fixtures = root / 'qa/browser_fixtures.json'
    if gates['P2']['measured'] and fixtures.is_file():
        chromium = {r['sha256']: r for r in gates['P2']['measured']['scores']}
        p2 = load(fixtures)['parity']
        paired = []
        for p in p2:
            if p['sha256'] not in chromium or 'python_int8_score' not in p:
                continue
            c = chromium[p['sha256']]
            paired.append({'id': p['id'], 'total_delta': c['browser_score'] - p['python_score'],
                           'quantization_delta_same_tensor': p['python_int8_score'] - p['python_score'],
                           'browser_delta_at_same_quantization': c['browser_score'] - p['python_int8_score'],
                           'width': c['width'], 'height': c['height'], 'icc': c['wide_gamut_icc'], 'orientation': c['exif_orientation']})
        if paired:
            result['P2'] = {'n': len(paired), 'absolute_error_p50_p95_max': {k: quantiles([abs(x[k]) for x in paired])
                            for k in ('total_delta', 'quantization_delta_same_tensor', 'browser_delta_at_same_quantization')},
                            'examples': sorted(paired, key=lambda x: -abs(x['total_delta']))[:5],
                            'interpretation': 'Python CPU INT8 on the same Pillow tensor isolates quantization; the remaining difference includes native decoding/resampling and WASM kernel numerics.'}
    l1 = gates['L1']['measured']
    l2 = gates['L2']['measured']
    if l1 and l2:
        infer = {r['sha256']: r['milliseconds'] for r in l2['raw'] if 'milliseconds' in r}
        cost = []
        for r in l1['raw']:
            if r['sha256'] not in infer or 'milliseconds' not in r:
                continue
            other = infer[r['sha256']]
            cost.append({'id': r['id'], 'mp': r['width'] * r['height'] / 1e6, 'width': r['width'], 'height': r['height'],
                         'encoded_bytes': r['file_bytes'], 'e2e_ms': r['milliseconds'], 'model_ms': other,
                         'approx_other_ms': r['milliseconds'] - other})
        if cost:
            result['L1'] = {'n': len(cost), 'other_cost_ms_p50_p95_max': quantiles([r['approx_other_ms'] for r in cost]),
                            'size_vs_other_latency_spearman': rho([r['mp'] for r in cost], [r['approx_other_ms'] for r in cost]),
                            'number_e2e_over_300ms': sum(r['e2e_ms'] > 300 for r in cost),
                            'number_estimated_nonmodel_over_300ms': sum(r['approx_other_ms'] > 300 for r in cost),
                            'slowest_originals': sorted(cost, key=lambda r: -r['e2e_ms'])[:8],
                            'interpretation': 'Paired subtraction across the two warmed timing passes estimates decode, resize and worker overhead; not an instrumented breakdown within a single timing pass.'}
    put_json(root / 'qa/failure_attribution.json', out)
    print(json.dumps({k: list(v) for k, v in result.items()}), flush=True)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('private_experiment', type=Path)
    args = cli.parse_args()
    os.umask(0o077)
    analyze(require_niu(args.private_experiment))
