"""Synthetic regression tests for fixed quotas, EXIF decode, and SHA-only projection."""
from __future__ import annotations

from hashlib import sha256
from importlib.util import module_from_spec, spec_from_file_location
from io import BytesIO
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

from PIL import Image

from common import NEGATIVE_QUOTAS, POSITIVE_BUCKETS, bucket, proportional
from sha_overlap import project
from unsplash import decode_jpeg_size

spec = spec_from_file_location('prepare_data', Path(__file__).with_name('01_prepare_data.py'))
prepare = module_from_spec(spec)
spec.loader.exec_module(prepare)


def encoded(color, size=(280, 420), orientation=1):
    with Image.new('RGB', size, color) as image, BytesIO() as raw:
        exif = Image.Exif()
        exif[274] = orientation
        image.save(raw, 'JPEG', exif=exif)
        return raw.getvalue()


class DataTests(unittest.TestCase):
    def test_exact_bucket_bounds_and_quotas(self):
        ratios = ((74, 100), (75, 100), (91, 100), (92, 100), (108, 100), (109, 100), (138, 100), (139, 100))
        self.assertEqual([bucket(w, h) for w, h in ratios], [0, 1, 1, 2, 2, 3, 3, 4])
        self.assertEqual(proportional(POSITIVE_BUCKETS, 25_000), NEGATIVE_QUOTAS)
        self.assertEqual(proportional([1, 1, 1, 1, 1], 2), [1, 1, 0, 0, 0])

    def test_full_jpeg_decode_and_exif_orientation(self):
        jpeg = encoded((46, 22, 98), (420, 280), 6)
        self.assertEqual(decode_jpeg_size(jpeg), (280, 420))
        with self.assertRaises((ValueError, OSError)):
            decode_jpeg_size(jpeg[:-16])

    def test_independent_membership_projection_does_not_decode_labels(self):
        legacy = '{"label":"do not parse: { \\"id\\": -123 }", "id":"top", "path":"/image.jpg", "nested":{"id":"ignore"}}'
        keys, fields = project(legacy, frozenset({'id', 'path'}))
        self.assertEqual(keys, {'label', 'id', 'path', 'nested'})
        self.assertEqual(fields, {'id': 'top', 'path': '/image.jpg'})
        self.assertEqual(project(legacy, frozenset())[1], {})
        with self.assertRaises(ValueError):
            project(legacy, frozenset({'score'}))

    def test_same_bucket_refill_then_fail_closed_if_exhausted(self):
        with tempfile.TemporaryDirectory() as work:
            work = Path(work)
            sources = [encoded((n, 22, 93)) for n in (17, 128, 230)]
            names = [f'train2017/{i:012d}.jpg' for i in range(len(sources))]
            with zipfile.ZipFile(work / 'synthetic.zip', 'w') as archive:
                for name, raw in zip(names, sources, strict=True):
                    archive.writestr(name, raw)
            geometry = dict(members=[names, [], [], [], []], below_minimum_edge=0, unreadable_headers=0)
            with zipfile.ZipFile(work / 'synthetic.zip') as archive, patch.object(prepare, 'NEGATIVE_QUOTAS', [1, 0, 0, 0, 0]):
                first, _ = prepare.sample_coco(archive, geometry, work, set(), set())
                after, stats = prepare.sample_coco(archive, geometry, work, set(), {first[0]['sha256']})
                self.assertEqual(after[0]['bucket'], 0)
                self.assertNotEqual(first[0]['id'], after[0]['id'])
                self.assertEqual(stats['overlap_exclusions'], [1, 0, 0, 0, 0])
                with self.assertRaises(prepare.QuotaFailure) as fail:
                    prepare.sample_coco(archive, geometry, work, set(), {sha256(raw).hexdigest() for raw in sources})
                self.assertEqual(fail.exception.detail['fallback'], 'none; fail closed')


if __name__ == '__main__':
    unittest.main()
