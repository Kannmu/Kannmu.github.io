import itertools
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).parent))
from contract import POS_COUNTS, NEG_COUNTS, PAD, zero_approximation
from plan import epoch_batches, heldout_components


class ProtocolTest(unittest.TestCase):
    def test_numeric_contract(self):
        data = zero_approximation()
        self.assertEqual(data['nearest_uint8'], PAD)
        self.assertGreater(max(map(abs, data['z_analytic'])), 0.)
        self.assertLessEqual(max(map(abs, data['z_analytic'])), .005)

    def test_balanced_epoch_plan_and_pre_exposure_holdout(self):
        rows = []
        for label, per_bucket in ((1, POS_COUNTS), (0, NEG_COUNTS)):
            for b, count in enumerate(per_bucket):
                rows += [{'group': f'{label}.{b}.{i//7}', 'sha256': f'{label}.{b}.{i}', 'label': label, 'bucket': b}
                         for i in range(count)]
        rows[1]['sha256'] = rows[10]['sha256']
        heldout = heldout_components(rows)
        self.assertEqual(1 in heldout, 10 in heldout)
        self.assertGreater(len(heldout), 0)
        for i in (0, 7):
            plan, boundary, _ = epoch_batches(rows, i, heldout)
            self.assertEqual(len(plan), 782)
            self.assertTrue(all(len(b) == 64 and sum(rows[k]['label'] for k, _ in b) == 32 for b in plan))
            self.assertEqual(len({j for j, _ in itertools.chain.from_iterable(plan)}), 49_997)
            if i == 0:
                before = {j for j, _ in itertools.chain.from_iterable(plan[:boundary])}
                self.assertFalse(before & heldout)
                self.assertFalse({rows[j]['group'] for j in before} & {rows[j]['group'] for j in heldout})


if __name__ == '__main__':
    unittest.main()
