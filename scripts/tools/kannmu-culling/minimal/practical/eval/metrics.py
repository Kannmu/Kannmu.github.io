"""Pre-declared paired scene/group-bootstrap statistics for locked evaluation."""
from __future__ import annotations

from collections.abc import Mapping, Sequence

import numpy as np

MODELS = ('candidate', 'eva02', 'published')
BOOT_DRAWS = 3000
BOOT_SEED = 43537
MOS_GAP = 0.1  # AVT MOS is on the frozen [0, 1] scale.


def _encoded(values):
    return np.unique(values, return_inverse=True)[1]


def _midrank(rank_keys, weights):
    mass = np.bincount(rank_keys, weights=weights)
    return (np.cumsum(mass) - mass * 0.5)[rank_keys]


def _spearman(rank_target, model_ranks, weights):
    total = weights.sum()
    y = _midrank(rank_target, weights) - total * 0.5
    xy = []
    yvar = np.sum(weights * y * y)
    for key in model_ranks:
        x = _midrank(key, weights) - total * 0.5
        xvar = np.sum(weights * x * x)
        cov = np.sum(weights * x * y)
        xy.append(float(np.clip(cov / np.sqrt(xvar * yvar), -1, 1)) if xvar and yvar else np.nan)
    return xy


def _agreement(scores, high, low):
    gain = scores[:, high] - scores[:, low]
    return (np.sign(gain) + 1.) * 0.5


def _pair_stat(agreement, high, low, weights):
    pair_weight = weights[high] * weights[low]
    total = pair_weight.sum()
    if not total:
        return np.full(len(agreement), np.nan)
    return np.sum(agreement * pair_weight, axis=1) / total


def _finite_estimate(x):
    return float(x) if np.isfinite(x) else None


def _interval(point, cloud):
    good = cloud[np.isfinite(cloud)]
    return {
        'estimate': _finite_estimate(point),
        'ci95_percentile': np.quantile(good, [0.025, 0.975]).tolist() if len(good) >= 2 else None,
        'finite_draws': int(len(good)),
    }


def evaluate(cohort: str, targets: Sequence, groups: Sequence[str], ranks: Mapping[str, Sequence],
             *, draws: int = BOOT_DRAWS):
    """Use identical scene/group draws for all models and difference intervals.

    Weighted midranks exactly reproduce the tie handling of expanding a group
    resample with replacement, without sorting any of the 10,073 rows again.
    Undefined statistics remain null and are counted, not converted to zero.
    """
    target = np.asarray(targets, dtype=np.float64)
    if set(ranks) != set(MODELS) or target.ndim != 1 or len(target) < 2 or not np.isfinite(target).all():
        raise ValueError('Invalid target or model arrays')
    if type(draws) is not int or draws < 2:
        raise ValueError('Need at least two bootstrap draws')
    if len(groups) != len(target) or any(not isinstance(g, str) or not g for g in groups):
        raise ValueError('Expected every image to have its frozen scene/group')
    scores = np.asarray([ranks[k] for k in MODELS], dtype=np.float64)
    if scores.shape != (len(MODELS), len(target)) or not np.isfinite(scores).all():
        raise ValueError('Model predictions differ in membership or contain non-finite values')
    groups_index = _encoded(groups)
    n_groups = int(groups_index.max()) + 1
    if n_groups < 2:
        raise ValueError('At least two independent groups are required for scene/group resampling')
    if cohort == 'avt':
        if np.any((target < 0.) | (target > 1.)):
            raise ValueError('AVT target is not normalized MOS in [0, 1]')
        # One orientation per qualifying unlike-rated cross-group pair.
        hi, lo = np.where((target[:, None] - target[None, :] >= MOS_GAP - 1e-12) &
                          (groups_index[:, None] != groups_index[None, :]))
    elif cohort == 'commons_test':
        if set(target.tolist()) != {0., 1.}:
            raise ValueError('Commons test requires genuine binary truth with both classes')
        positive, negative = np.flatnonzero(target == 1), np.flatnonzero(target == 0)
        hi, lo = np.repeat(positive, len(negative)), np.tile(negative, len(positive))
    elif cohort == 'koniq10k':
        if np.any((target < 1.) | (target > 5.)):
            raise ValueError('KonIQ target is not native MOS in [1, 5]')
        hi = lo = None
    else:
        raise ValueError('Unknown cohort')
    target_bins = _encoded(target)
    score_bins = [_encoded(s) for s in scores]
    agreement = None if hi is None else _agreement(scores, hi, lo)
    names = {'avt': ('spearman', 'strong_pair_agreement'),
             'commons_test': ('roc_auc',), 'koniq10k': ('spearman',)}[cohort]

    def statistic(weights):
        if cohort == 'commons_test':
            return [_pair_stat(agreement, hi, lo, weights)]
        spearman = _spearman(target_bins, score_bins, weights)
        return [spearman, _pair_stat(agreement, hi, lo, weights)] if cohort == 'avt' else [spearman]

    point = np.asarray(statistic(np.ones(len(target))))
    cloud = np.empty((draws, len(names), len(MODELS)), dtype=np.float64)
    # Separate deterministic random stream per cohort; same draws for each paired contrast.
    rng = np.random.default_rng(BOOT_SEED + ('avt', 'commons_test', 'koniq10k').index(cohort))
    uniform = np.full(n_groups, 1.0 / n_groups)
    for i in range(draws):
        weight = rng.multinomial(n_groups, uniform)[groups_index].astype(np.float64)
        cloud[i] = statistic(weight)
    report = {'n': len(target), 'groups': n_groups, 'bootstrap_draws': draws, 'metrics': {}}
    if hi is not None:
        report['comparable_pairs'] = len(hi)
    if cohort == 'avt':
        report['mos_gap_minimum'] = MOS_GAP
        report['within_group_pairs_excluded'] = True
        report['pair_prediction_tie_credit'] = 0.5
    if cohort == 'commons_test':
        report['positive_count'] = int(np.sum(target == 1))
        report['negative_count'] = int(np.sum(target == 0))
    for i, name in enumerate(names):
        report['metrics'][name] = {
            'models': {model: _interval(point[i, j], cloud[:, i, j]) for j, model in enumerate(MODELS)},
            'paired_candidate_minus_reference': {
                model: _interval(point[i, 0] - point[i, j], cloud[:, i, 0] - cloud[:, i, j])
                for j, model in enumerate(MODELS) if j != 0
            },
        }
    return report


def discrimination(values):
    score = np.asarray(values, dtype=np.float64)
    if score.ndim != 1 or not score.size or not np.isfinite(score).all() or np.any((score < 0) | (score > 100)):
        raise ValueError('Expected finite unrounded display scores in [0, 100]')
    cuts = np.quantile(score, [0., .05, .25, .50, .75, .95, 1.])
    count_sat = int(np.count_nonzero((score <= 2.) | (score >= 98.)))
    return {
        'n': int(len(score)), 'score_std_population': float(np.std(score)),
        'score_iqr': float(cuts[4] - cuts[2]), 'min_p05_p25_p50_p75_p95_max': cuts.tolist(),
        'saturated_count_0_to_2_or_98_to_100_inclusive': count_sat,
        'saturated_fraction': count_sat / len(score), 'distinct_unrounded_scores': int(np.unique(score).size),
    }
