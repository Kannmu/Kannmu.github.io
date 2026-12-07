"""Synthetic integrity tests; never read real blind assets or labels."""
from collections import Counter
from pathlib import Path
from types import SimpleNamespace
import unittest
import zipfile

from blind_overlap import admissible_path, candidate_alias, reference_aliases
from certh_acquire import LENGTH, plan
from freeze_supervised import split_certh


class PracticalTests(unittest.TestCase):
    def test_exact_author_development_range_exclusions(self):
        rows = [zipfile.ZipInfo('CERTH_ImageBlurDataset/README.txt')]
        bad = zipfile.ZipInfo('CERTH_ImageBlurDataset/EvaluationSet/NaturalBlurSet.xlsx')
        rows.append(bad)
        for label, n in [('Naturally-Blurred',220),('Artificially-Blurred',4),('Undistorted',630)]:
            rows += [zipfile.ZipInfo(f'CERTH_ImageBlurDataset/TrainingSet/{label}/{i}.jpg') for i in range(n)]
        for i,row in enumerate(rows):
            row.header_offset = 100*i
        archive = SimpleNamespace(infolist=lambda: rows, start_dir=100*len(rows), getinfo=lambda _:rows[0])
        good, _, spans = plan(archive)
        self.assertEqual(Counter(y for _,y in good), {0:220,1:630})
        self.assertFalse(any(a<=bad.header_offset<b for a,b in spans))
        self.assertEqual(spans[-1], (archive.start_dir,LENGTH))
        self.assertNotIn('Artificially', ''.join(Z.filename for Z,_ in good))

    def test_candidate_opaque_namespace_and_path(self):
        home = Path('/home/test')
        demo = {'id':'avt-aadb:123', 'domain':'avt-aadb', 'path':'/home/test/Temp/kannmu-culling-aesthetic-20261207/data/avt/staging/aadb/a.jpg'}
        self.assertEqual(candidate_alias(demo),'flickr:123')
        self.assertEqual(reference_aliases('koniq10k',[('123','hash')]),{'flickr:123'})
        self.assertEqual(admissible_path(home,home/'Work/practical',demo),Path(demo['path']))
        with self.assertRaises(ValueError):
            admissible_path(home,home/'Work/practical',demo|{'path':demo['path'].replace('/aadb/','/pixabay_first50k/')})
        with self.assertRaises(ValueError):
            candidate_alias(demo|{'domain':'avt-pixabay_first50k'})

    def test_stable_component_split_and_disjoint_sources(self):
        import random
        rng = random.Random(12)
        raw=[]; facts={}
        for i in range(160):
            ident=f'certh-natural:{i:064x}'
            raw.append(dict(id=ident,domain='certh-natural',path=f'/tmp/{i}.jpg',sha256=f'{12*i:064x}',target=i%2))
            facts[ident]={'size':(200,100),'hash':(rng.getrandbits(64),rng.getrandbits(64)),
                          'camera_owners':{f'camera-model:fictional:{i//8}'}}
        a, audit = split_certh(raw,facts,[],{})
        b, _ = split_certh(list(reversed(raw)),facts,[],{})
        self.assertEqual({x['id']:x['split'] for x in a},{x['id']:x['split'] for x in b})
        self.assertTrue(audit['group_counts']['train'] and audit['group_counts']['dev'])
        self.assertEqual(len({x['group'] for x in a if x['split']=='dev'}&{x['group'] for x in a if x['split']=='train'}),0)


if __name__ == '__main__':
    unittest.main()
