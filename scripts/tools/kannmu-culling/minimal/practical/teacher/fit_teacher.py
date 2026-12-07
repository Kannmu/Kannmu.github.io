#!/usr/bin/env python3
"""Fit one group-aware ridge head to independently admitted AVT appeal, then distill."""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
import fcntl
import json
from pathlib import Path
import os
import sys

import numpy as np
from scipy.stats import spearmanr, rankdata

from common import (SEED, SIGLIP, SIGLIP_BYTES, SIGLIP_REV, SIGLIP_SHA, SOURCES, QUOTA_PER_SOURCE, load_json,
                    locked_supervised, local_file, need, private, put_json, put_rows, sha256,
                    text_sha, timestamp, unlabeled, write_atomic)

GRID = (0.03, 0.10, 0.30, 1., 3., 10., 30.)
N_FOLDS = 5
STRONGER_WITHIN = 0.015
BOOTSTRAP_ROUNDS = 2_000


def open_features(root, kind, rows, expected_meta):
    out = root / 'teacher'
    receipt_path = out / f'{kind}_features.json'
    receipt = load_json(receipt_path)
    spec = receipt['spec']
    keys = [(r['id'], r['sha256']) for r in rows]
    need(receipt['schema'] == 'culling-frozen-siglip-features/1' and spec['kind'] == kind
         and spec['weights']['sha256'] == SIGLIP_SHA and spec['weights']['model'] == SIGLIP
         and spec['weights']['revision'] == SIGLIP_REV and spec['inputs'] == expected_meta
         and spec['row_set_sha256'] == text_sha(keys) and spec['N'] == len(rows)
         and receipt['version_sha256'] == text_sha(spec), f'{kind} cached features do not match exact model and row order')
    loaded = []
    stop = 0
    for token in receipt['shards']:
        f = local_file(out / token['file'])
        need(f.is_relative_to(out) and token['start'] == stop and stop < token['stop'] <= len(rows)
             and sha256(f) == receipt['file_sha256'][token['file']], 'Bad cached feature manifest or digest')
        v = np.load(f, allow_pickle=False)
        need(v.shape == (token['stop'] - stop, 1152) and v.dtype == np.float32 and np.isfinite(v).all(), 'Bad feature tensor')
        loaded.append(v)
        stop = token['stop']
    need(stop == len(rows), 'Partial feature receipt cannot be used')
    return np.concatenate(loaded).astype(np.float64), sha256(receipt_path), spec


def components(rows):
    """Connected photographer/scene groups and exact-byte aliases are indivisible."""
    owners = {}
    parent = list(range(len(rows)))

    def find(i):
        while i != parent[i]:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for i, row in enumerate(rows):
        for field in ('group', 'sha256'):
            other = owners.setdefault((field, row[field]), i)
            parent[find(i)] = find(other)
    groups = defaultdict(list)
    for i, row in enumerate(rows):
        groups[find(i)].append(i)
    return list(groups.values())


def group_weights(rows):
    weights = np.empty(len(rows))
    for group in components(rows):
        weights[group] = 1.0 / len(group)
    return weights / weights.sum() * len(rows)


def grouped_folds(rows):
    g = components(rows)
    need(len(g) > N_FOLDS, 'Too few independent train groups for CV')
    g.sort(key=lambda idx: (-len(idx), text_sha((SEED, sorted(rows[i]['id'] for i in idx)))))
    folds = [[] for _ in range(N_FOLDS)]
    loads = [Counter() for _ in folds]
    for group in g:
        d = Counter(rows[i]['domain'] for i in group)
        j = min(range(N_FOLDS), key=lambda k: (sum(loads[k][name] * value for name, value in d.items()), len(folds[k]), k))
        loads[j].update(d)
        folds[j].extend(group)
    assignment = np.full(len(rows), -1)
    for j, indices in enumerate(folds):
        assignment[indices] = j
        held = set(indices)
        a, b = [rows[i] for i in indices], [x for i, x in enumerate(rows) if i not in held]
        for field in ('group', 'sha256'):
            need(set(x[field] for x in a).isdisjoint(x[field] for x in b), 'CV would leak aliases across folds')
    need((assignment >= 0).all(), 'Incomplete grouped split')
    return assignment


def ridge(X, y, groupweight, penalty):
    meanx = np.average(X, axis=0, weights=groupweight)
    meany = float(np.average(y, weights=groupweight))
    root = np.sqrt(groupweight)
    A = (X - meanx) * root[:, None]
    kernel = A @ A.T
    kernel.flat[::len(kernel) + 1] += penalty
    beta = A.T @ np.linalg.solve(kernel, root * (y - meany))
    return beta, meany - meanx @ beta


def rho(a, b):
    if len(a) < 3 or np.ptp(a) <= 1e-14 or np.ptp(b) <= 1e-14:
        return None
    cor = float(spearmanr(a, b).statistic)
    return cor if np.isfinite(cor) else None


def choose_penalty(X, y, rows):
    folds = grouped_folds(rows)
    domains = np.array([r['domain'] for r in rows])
    trials = []
    for alpha in GRID:
        predictions = np.empty(len(rows))
        for j in range(N_FOLDS):
            test = folds == j
            w, b = ridge(X[~test], y[~test], group_weights([r for r, keep in zip(rows, ~test) if keep]), alpha)
            predictions[test] = X[test] @ w + b
        by_domain = {d: rho(y[domains == d], predictions[domains == d]) for d in sorted(set(domains))}
        need(all(x is not None for x in by_domain.values()), 'Invalid grouped-CV domain correlations')
        trials.append({'alpha': alpha, 'macro_within_domain_spearman': float(np.mean(list(by_domain.values()))),
                       'per_domain_spearman': by_domain, 'overall_spearman_descriptive': rho(y, predictions)})
    best = max(item['macro_within_domain_spearman'] for item in trials)
    alpha = max(item['alpha'] for item in trials if item['macro_within_domain_spearman'] >= best - STRONGER_WITHIN)
    return alpha, {'folds': N_FOLDS, 'fold_sizes': np.bincount(folds).tolist(),
                   'group_fold_assignment_sha256': text_sha(list(zip((r['id'] for r in rows), folds.tolist()))),
                   'selection': f'largest alpha within {STRONGER_WITHIN} of maximum macro within-source OOF Spearman; only fit groups used',
                   'trials': trials, 'chosen_alpha': alpha}


def summarize(values):
    return {'min': float(np.min(values)), 'max': float(np.max(values)), 'mean': float(np.mean(values)),
            'std': float(np.std(values)), 'p02_p10_p25_p50_p75_p90_p98': np.quantile(values, [.02, .10, .25, .50, .75, .90, .98]).tolist()}


def weighted_spearman(x_code, y_code, weights):
    # Average-rank scatter supports exact ties in MOS/teacher output after repeated group draws.
    def centered_ranks(codes):
        masses = np.bincount(codes, weights=weights)
        mid = np.cumsum(masses) - masses / 2
        ranks = mid[codes]
        return ranks - np.average(ranks, weights=weights)
    xr, yr = centered_ranks(x_code), centered_ranks(y_code)
    d = (np.dot(xr * xr, weights) * np.dot(yr * yr, weights)) ** 0.5
    return float(np.dot(xr * yr, weights) / d) if d > 0 else None


def dev_summary(target, predicted, records):
    groups = components(records)
    inverse = np.empty(len(records), dtype=int)
    for g, members in enumerate(groups):
        inverse[members] = g
    # Regroup raw ranks inside each cluster-bootstrap draw, not over fixed full-sample ranks.
    x_code, y_code = (rankdata(x, method='dense').astype(int) - 1 for x in (target, predicted))
    rng = np.random.default_rng(SEED + 223)
    weights = rng.multinomial(len(groups), np.full(len(groups), 1 / len(groups)), size=BOOTSTRAP_ROUNDS)
    values = [v for mass in weights if (v := weighted_spearman(x_code, y_code, mass[inverse])) is not None]
    return {'n': len(records), 'independent_groups': len(groups), 'spearman': rho(target, predicted),
            'cluster_bootstrap_spearman_ci95': np.quantile(values, [.025, .975]).tolist() if len(values) >= 1000 else None,
            'cluster_bootstrap_valid_resamples': len(values), 'mae_normalized_mos': float(np.mean(np.abs(target - predicted))),
            'prediction_distribution': summarize(predicted), 'target_distribution': summarize(target)}


def fit(root):
    supervised, supervised_meta = locked_supervised(root)
    raw_pool, pool_meta = unlabeled(root)
    embed, supervised_receipt, spec = open_features(root, 'supervised', supervised, supervised_meta)
    pool_feature, pool_receipt, _ = open_features(root, 'unlabeled', raw_pool, pool_meta)
    train = np.array([r['split'] == 'train' for r in supervised])
    dev = ~train
    train_rows = [r for r, chosen in zip(supervised, train) if chosen]
    dev_rows = [r for r, chosen in zip(supervised, dev) if chosen]
    labels = np.array([r['target'] for r in supervised], dtype=np.float64)
    alpha, cv = choose_penalty(embed[train], labels[train], train_rows)
    w, b = ridge(embed[train], labels[train], group_weights(train_rows), alpha)
    # Fix deployed coefficient precision before recording any scores.
    w, b = w.astype(np.float32).astype(np.float64), float(np.float32(b))
    # Official AVT MOS was linearly mapped from [1,5] to [0,1] by data admission.
    # No heldout calibration/reranking; apply only physical range clipping.
    dev_raw = embed[dev] @ w + b
    dev_pred = np.clip(dev_raw, 0., 1.)
    dv = {'all': dev_summary(labels[dev], dev_pred, dev_rows), 'per_source': {}}
    domain = np.array([r['domain'] for r in dev_rows])
    for d in sorted(set(domain)):
        take = domain == d
        dv['per_source'][d] = dev_summary(labels[dev][take], dev_pred[take], [x for x in dev_rows if x['domain'] == d])
    dv['macro_within_source_spearman'] = float(np.mean([m['spearman'] for m in dv['per_source'].values()]))
    dv['overlaps_with_fit'] = {'groups': 0, 'encoded_sha256': 0}
    quota = pool_meta['final_quotas_per_source']
    excluded_sha = {r['sha256'] for r in supervised}
    excluded_group = {r['group'] for r in supervised}
    picked = []
    buckets = {d: [0]*5 for d in SOURCES}
    rejected = Counter()
    for i, r in enumerate(raw_pool):
        d, q = r['domain'], r['bucket']
        if r['sha256'] in excluded_sha or r['group'] in excluded_group:
            rejected[d] += 1
            continue
        if buckets[d][q] < quota[q]:
            picked.append(i)
            buckets[d][q] += 1
    need(all(bucket == quota for bucket in buckets.values()) and len(picked) == 2 * QUOTA_PER_SOURCE,
         'Frozen unlabeled teacher pool did not leave 8,000 disjoint samples after exact AVT exclusions')
    raw = pool_feature[picked] @ w + b
    predictions = np.clip(raw, 0., 1.)
    need(np.isfinite(predictions).all() and np.ptp(predictions) > 0.01, 'Teacher collapsed on the unlabeled cohort')
    pseudo = [{k: raw_pool[i][k] for k in ('id', 'domain', 'group', 'path', 'sha256')} |
              {'split': 'train', 'target': float(y), 'axis': 'appeal'} for i, y in zip(picked, predictions, strict=True)]
    need(not {r['sha256'] for r in pseudo} & excluded_sha and len({r['sha256'] for r in pseudo}) == len(pseudo),
         'Pseudo targets must have unique encoded photo hashes and no AVT development overlap')
    runtime = root / 'teacher'
    data = root / 'data'
    head = runtime / 'siglip_appeal_ridge.npz'
    write_atomic(head, lambda f: np.savez(f, weight=w.astype(np.float32), bias=np.float32(b), alpha=np.float32(alpha)))
    path = data / 'pseudo_appeal.jsonl'
    put_rows(path, sorted(pseudo, key=lambda x: x['id']))
    report = {'schema': 'culling-practical-appeal-teacher/1', 'status': 'READY', 'recorded_utc': timestamp(),
              'checkpoint': {'model': SIGLIP, 'revision': SIGLIP_REV, 'sha256': SIGLIP_SHA, 'bytes': SIGLIP_BYTES,
                             'source': f'https://huggingface.co/timm/{SIGLIP}/resolve/{SIGLIP_REV}/model.safetensors'},
              'preprocessing': spec['preprocess'], 'feature_pipeline': spec['execution'],
              'head': {'file': str(head.relative_to(root)), 'sha256': sha256(head), 'type': 'group-weighted ridge with intercept',
                       'input_size': 1152, 'chosen_alpha': alpha, 'objective': 'supervised human appeal MOS regression only; one unit of weight per scene/group',
                       'input_features': 'frozen SigLIP pooled image embedding only; no domain or metadata flag, no other task targets'},
              'hashes': {'admitted_unlabeled_manifest_sha256': pool_meta['admitted_manifest_sha256'],
                         'supervised_manifest_sha256': supervised_meta['supervised_manifest_sha256'],
                         'avt_independent_admission_sha256': supervised_meta['independent_avt_admission_sha256'],
                         'supervised_feature_receipt_sha256': supervised_receipt, 'unlabeled_feature_receipt_sha256': pool_receipt,
                         'pseudo_appeal_sha256': sha256(path)},
              'train': {'images': len(train_rows), 'groups': len(components(train_rows)),
                        'by_source': dict(Counter(r['domain'] for r in train_rows)), 'supervised_scope': 'AVT development fit subset only; no protected test data or historical predictions'},
              'train_cv': cv, 'dev': dv,
              'pseudo': {'rows': len(pseudo), 'axis': 'appeal', 'split': 'train', 'seed': SEED,
                         'exact_per_source_aspect_counts': buckets, 'excluded_avt_exact_hash_or_group_in_pool': dict(rejected),
                         'target_distribution': summarize(predictions), 'strict_clipping_count': int(np.count_nonzero(predictions != raw)),
                         'target_distribution_by_source_descriptive': {d: summarize([r['target'] for r in pseudo if r['domain'] == d]) for d in SOURCES},
                         'scale': 'Direct linear estimate of human appeal MOS normalized by (MOS − 1) / 4 and clipped to [0,1]. No distribution warp or score calibration from dev. Not a probability of being curated.'},
              'blind': {'source_reads': 0, 'scoring_runs': 0, 'access': 'none; only independent cohort-admission receipts were read',
                        'admission_sha256_intersections': supervised_meta['blind_sha256_intersections']}}
    put_json(data / 'teacher_report.json', report)
    print(json.dumps({'teacher_rows': len(pseudo), 'pseudo_sha256': sha256(path), 'report_sha256': sha256(data / 'teacher_report.json'),
                      'dev_spearman': dv['all']['spearman'], 'dev_macro_within_source_spearman': dv['macro_within_source_spearman'],
                      'chosen_alpha': alpha}, ensure_ascii=False), flush=True)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('private_experiment', type=Path)
    args = cli.parse_args()
    os.umask(0o077)
    root = private(args.private_experiment)
    with (root / 'teacher/.fit.lock').open('a') as lock:
        fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        fit(root)


if __name__ == '__main__':
    main()
