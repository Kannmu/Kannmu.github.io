"""Offline regression tests using generated JPEGs, not the owner's photos."""

import hashlib
import json
import os
import random
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image


IMPORTER = Path(__file__).with_name('portfolio-thumbnails.py')


class PortfolioImportTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.upload = self.root / 'public'
        self.photos = self.upload / 'photos'
        self.manifest = self.root / 'portfolio_photos.json'
        self.state = self.root / 'state.json'
        self.review = self.root / 'review'

    def run_import(self, *options, check=True):
        return subprocess.run(
            [sys.executable, '-B', str(IMPORTER), '--output-dir', str(self.photos),
             '--manifest', str(self.manifest), '--state', str(self.state),
             '--review-dir', str(self.review), *map(str, options)],
            env={**os.environ, 'PYTHONUTF8': '1'}, check=check, capture_output=True, text=True,
            encoding='utf-8', timeout=90,
        )

    def test_dedup_orientation_and_replay(self):
        batch = self.root / 'input'
        batch.mkdir()
        jpg = batch / 'original.jpg'
        size = (960, 600)
        with Image.frombytes('RGB', size, random.Random(923).randbytes(3 * size[0] * size[1])) as image:
            exif = Image.Exif()
            exif[274] = 6
            exif[36867] = '2023:08:09 13:14:15'
            image.save(jpg, quality=96, exif=exif)
        raw = jpg.read_bytes()
        (batch / 'byte-copy.jpg').write_bytes(raw)
        (batch / 'pixel-copy.jpg').write_bytes(raw + b'unused JPEG trailing data')
        (batch / 'bad.jpg').write_bytes(b'not a JPEG')

        first = json.loads(self.run_import('--input-dir', batch).stdout)
        self.assertEqual((first['entries'], first['newly_encoded'], first['malformed']), (1, 1, 1))
        self.assertEqual({p.name for p in self.upload.iterdir()}, {'photos', '_headers', 'catalog.json'})
        self.assertIn('immutable', (self.upload / '_headers').read_text(encoding='ascii'))
        report = json.loads((self.review / 'import-report.json').read_text(encoding='utf-8'))
        self.assertEqual((report['raw_sha256_duplicate_groups'], report['decoded_pixel_duplicate_groups']), (1, 1))

        entries = json.loads(self.manifest.read_text(encoding='utf-8'))
        self.assertEqual(json.loads((self.upload / 'catalog.json').read_text(encoding='utf-8')), entries)
        entry, = entries
        self.assertEqual(set(entry), {'id', 'year', 'full', 'thumb'})
        self.assertEqual(entry['year'], 2023)
        for kind, expected in [('full', (600, 960)), ('thumb', (450, 720))]:
            fields = entry[kind]
            path = self.photos / Path(fields['path']).name
            self.assertEqual(fields['path'], f'/photos/{hashlib.sha256(path.read_bytes()).hexdigest()}.webp')
            self.assertEqual((fields['width'], fields['height']), expected)
            with Image.open(path) as encoded:
                encoded.load()
                self.assertEqual((encoded.format, encoded.size), ('WEBP', expected))
                self.assertTrue(encoded.info.keys().isdisjoint({'exif', 'xmp', 'icc_profile'}))

        entry['alt'] = {'en': 'Color noise', 'zh': '彩色噪点'}
        self.manifest.write_text(json.dumps(entries, ensure_ascii=False), encoding='utf-8')
        mtimes = {path.name: path.stat().st_mtime_ns for path in self.photos.iterdir()}
        state_bytes = self.state.read_bytes()
        second = json.loads(self.run_import('--input-dir', batch).stdout)
        self.assertEqual(second['newly_encoded'], 0)
        self.assertEqual(json.loads(self.manifest.read_text(encoding='utf-8')), entries)
        self.assertEqual(self.state.read_bytes(), state_bytes)
        self.assertEqual({path.name: path.stat().st_mtime_ns for path in self.photos.iterdir()}, mtimes)
        self.assertEqual(jpg.read_bytes(), raw)

    def test_reject_private_files_in_upload_root(self):
        self.photos.mkdir(parents=True)
        original = self.upload / 'original.jpg'
        original.write_bytes(b'unexpected')
        result = self.run_import(check=False)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('Unexpected file or directory in upload root', result.stderr)
        self.assertFalse(self.manifest.exists())
        self.assertEqual(original.read_bytes(), b'unexpected')

    def test_legacy_ids_can_be_excluded_from_the_public_catalog(self):
        batch = self.root / 'input'
        batch.mkdir()
        for name, color in (('one.jpg', 'red'), ('two.jpg', 'blue')):
            with Image.new('RGB', (20, 12), color) as image:
                image.save(batch / name, quality=95)
        self.run_import('--input-dir', batch)
        original = json.loads(self.manifest.read_text(encoding='utf-8'))
        self.assertEqual(len(original), 2)
        asset_id = original[0]['id']
        remaining_id = original[1]['id']
        legacy_id = 'bg-0'
        state = json.loads(self.state.read_text(encoding='utf-8'))
        state['legacy'] = [{'id': legacy_id, 'alt': None, 'asset_id': asset_id}]
        state['review'] = {'replace_legacy': {}, 'exclude': [legacy_id]}
        self.state.write_text(json.dumps(state), encoding='utf-8')

        self.run_import('--input-dir', batch)

        remaining, = json.loads(self.manifest.read_text(encoding='utf-8'))
        self.assertEqual(remaining['id'], remaining_id)


if __name__ == '__main__':
    unittest.main()
