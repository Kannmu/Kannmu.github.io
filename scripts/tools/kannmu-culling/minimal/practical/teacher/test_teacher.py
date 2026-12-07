import itertools
from pathlib import Path
import sys
import unittest

import numpy as np
from scipy.stats import rankdata

sys.path.insert(0, str(Path(__file__).parent))
from common import group_quotas
from fit_teacher import components, grouped_folds, group_weights, ridge, rho, weighted_spearman


class TeacherTest(unittest.TestCase):
    def test_equal_domain_scaled_bucket_quotas(self):
        sizes = [8185+8186, 2531+2531, 421+421, 1507+1507, 12353+12355]
        self.assertEqual(group_quotas(sizes, 4000), [1310, 405, 67, 241, 1977])
        self.assertEqual(sum(group_quotas(sizes, 200)), 200)

    def test_fold_aliases_and_normalized_weights(self):
        rows = [{'id': f'row-{i}', 'domain': 'AB'[i % 2], 'group': f'g{i}', 'sha256': f'sha{i}'} for i in range(32)]
        rows[2]['group'] = rows[0]['group']
        rows[5]['sha256'] = rows[2]['sha256']
        folds = grouped_folds(rows)
        self.assertEqual(folds[0], folds[2])
        self.assertEqual(folds[2], folds[5])
        self.assertEqual(set(folds), set(range(5)))
        groups = components(rows)
        weights = group_weights(rows)
        self.assertAlmostEqual(weights.sum(), len(rows))
        self.assertAlmostEqual(weights[0] + weights[2] + weights[5], weights[1])
        self.assertEqual(set(itertools.chain(*groups)), set(range(len(rows))))

    def test_ridge_uses_a_single_affine_projection(self):
        rng = np.random.default_rng(42)
        X = rng.uniform(-0.2, 0.2, (80, 14))
        beta = rng.normal(size=X.shape[1])
        y = X @ beta - 0.11
        importance = np.arange(1, len(X) + 1, dtype=float)
        w, b = ridge(X, y, importance, 1e-8)
        np.testing.assert_allclose(X @ w + b, y, atol=1e-7, rtol=0)
        self.assertAlmostEqual(float(b), -0.11, places=7)

    def test_bootstrap_weighted_spearman_matches_observation_expansion_with_ties(self):
        x = np.array([3, 0, 3, 1, 2, 1])
        y = np.array([3, 2, 1, 0, 2, 2])
        w = np.array([2, 1, 0, 1, 3, 2])
        weights_rho = weighted_spearman(rankdata(x, method='dense').astype(int)-1,
                                         rankdata(y, method='dense').astype(int)-1, w)
        self.assertAlmostEqual(weights_rho, rho(np.repeat(x, w), np.repeat(y, w)))


if __name__ == '__main__':
    unittest.main()
