#!/usr/bin/env python3
"""Verify the cached official Unsplash Lite positives: exactly the pinned 24,997 IDs.

This adapter uses the official photo table and the positive-only archives. It
never opens prior mixed training, validation or blind manifests.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
import csv
import hashlib
import io
import json
import os
from pathlib import Path
import re

from PIL import Image, ImageCms, ImageFile, ImageOps

from common import (POSITIVE_BUCKETS, SHA256, assert_sha, bucket, counts, file_sha,
                    frozen_bytes, json_file, jsonl_file, local_file, private_dir,
                    require_private_root, train_rows)

UNSPLASH_ID = re.compile(r'[A-Za-z0-9_-]{11}')
LIVECROP = Path('Work/LiveCrop/Datasets')
WORK = Path('Work/KannmuCulling')
ARCHIVES = WORK / 'full-20261207'
REFS = {
    LIVECROP / 'Dataset Downloader/Unsplash-Lite/unsplash-research-dataset-lite-latest/photos.tsv000':
        'ebba5c0c1125871bb7e86d0a6fe91c956f7028343d9114b746b358edef10faab',
    ARCHIVES / 'cnn/lite-v1/rows.jsonl': 'f48298d02dbcb243e06e1a068db94a5d9fc378547732aecc68df90503ccb3eef',
    ARCHIVES / 'cnn/lite-repaired/rows.jsonl': '7cad29da408829faabc34f386be3b5c1ec9e3d920545e23523bd156a1d9d4143',
}
RECOVERY = WORK / 'e2e-20261207/recovery'
RECOVERY_SHA256 = {
    'NONCz9w8X3Y': 'ab3dc942e5669056ccf694942e85380e89c9f3e5b53b8fb8b5339488e52777ef',
    'v17IhTzLICs': '1c55256e23426cae1abddf13fc1b43df0f8cb5d854e154c8692ba50c9f8de7f3',
}
TEMP_RECOVERY = Path('Temp/kannmu-culling-full-20261207/corpus/recovered')
PERMANENT_RECOVERY = ARCHIVES / 'corpus/recovered'
CACHED_DIRS = (LIVECROP / 'Unsplash/proxy_640', TEMP_RECOVERY,
               Path('Temp/kannmu-culling-full-20261207/cnn/lite-repair-a/images'))


def decode_jpeg_size(data: bytes) -> tuple[int, int]:
    """Complete native Pillow JPEG decode, EXIF orientation and sRGB conversion.

    This is admissibility, not a resampling operation or a model feature.
    """
    if ImageFile.LOAD_TRUNCATED_IMAGES:
        raise RuntimeError('partial JPEG decodes must not be allowed')
    with Image.open(io.BytesIO(data), formats=['JPEG']) as source:
        source.load()
        ImageOps.exif_transpose(source, in_place=True)
        size = source.size
        if 'icc_profile' in source.info:
            profile = source.info['icc_profile']
            if not isinstance(profile, bytes) or len(profile) == 0:
                raise ImageCms.PyCMSError('empty ICC profile in fully decoded JPEG')
            with ImageCms.profileToProfile(source, io.BytesIO(profile), ImageCms.createProfile('sRGB'),
                                           outputMode='RGB', renderingIntent=ImageCms.Intent.RELATIVE_COLORIMETRIC) as rgb:
                rgb.load()
                return rgb.size
        if source.mode != 'RGB':
            with source.convert('RGB') as rgb:
                rgb.load()
        return size


def official_photographers(raw: bytes) -> dict[str, str]:
    csv.field_size_limit(2 * 1024 * 1024)
    with io.TextIOWrapper(io.BytesIO(raw), encoding='UTF-8-sig', newline='') as stream:
        result = {}
        for row in csv.DictReader(stream, delimiter='\t'):
            ident = row['photo_id']
            group = (row['photographer_username'] or '').strip().casefold()
            if not UNSPLASH_ID.fullmatch(ident) or ident in result:
                raise ValueError('invalid official Unsplash Lite photo ID')
            result[ident] = group
    if len(result) != 25_000:
        raise ValueError('official Unsplash Lite table must have exactly 25,000 records')
    return result


def discover(home: Path):
    paths, shas, groups = {}, {}, {}
    official, *archives = REFS
    photographers = official_photographers(frozen_bytes(home / official, REFS[official]))
    for reference in archives:
        for line in frozen_bytes(home / reference, REFS[reference]).decode('UTF-8-sig').splitlines():
            item = json.loads(line)
            ident = item['id']
            if item['domain'] != 'unsplash-lite' or ident not in photographers or type(item['valid']) is not bool:
                raise ValueError('unexpected nonpositive or nonofficial row in Unsplash reference')
            if not item['valid']:
                continue
            if ident in paths:
                raise ValueError(f'duplicate Unsplash archive identity: {ident}')
            raw_path = Path(item['path_used'])
            if raw_path not in {home / directory / f'{ident}.jpg' for directory in CACHED_DIRS}:
                raise ValueError(f'path outside approved Unsplash archive: {ident}')
            expected = item['bytes_sha256']
            if not SHA256.fullmatch(expected):
                raise ValueError(f'invalid archived encoded hash: {ident}')
            if raw_path.parent == home / TEMP_RECOVERY:
                permanent = home / PERMANENT_RECOVERY / raw_path.name
                if permanent.is_file() and file_sha(permanent) == expected:
                    raw_path = permanent
            paths[ident], shas[ident], groups[ident] = raw_path, expected, item['group']
    if len(paths) != 24_995:
        raise ValueError('expected exactly 24,995 verified Unsplash archive images')
    for ident, expected in RECOVERY_SHA256.items():
        if ident not in photographers or ident in paths:
            raise ValueError('pinned recovered Unsplash identity does not complement archive')
        paths[ident], shas[ident] = home / RECOVERY / f'{ident}.jpg', expected
    for ident in sorted(paths):
        photographer = photographers[ident]
        if not photographer:
            raise ValueError(f'official photo missing photographer group: {ident}')
        author_group = 'unsplash:' + hashlib.sha256(photographer.encode('UTF-8')).hexdigest()[:24]
        if ident in groups and groups[ident] != author_group:
            raise ValueError(f'archived mapping disagrees with official photographer group: {ident}')
        yield ident, paths[ident], shas[ident], 'unsplash-lite|' + author_group


def verify_one(item) -> dict:
    ident, path, expected, group = item
    raw = frozen_bytes(path, expected)
    w, h = decode_jpeg_size(raw)
    if min(w, h) < 256:
        raise ValueError(f'expected minimum image dimension 256: {path}')
    return dict(id='unsplash-lite:' + ident, path=str(path), domain='unsplash-lite', label=1,
                sha256=expected, group=group, bucket=bucket(w, h), width=w, height=h)


def positive_stats(rows: list[dict]) -> dict:
    out = dict(rows=len(rows), distinct_encoded_sha256=len({r['sha256'] for r in rows}),
               photographer_groups=len({r['group'] for r in rows}), bucket_counts=counts(rows),
               minimum_short_edge_px=min(min(r['width'], r['height']) for r in rows))
    if (out['rows'] != 24_997 or len({r['id'] for r in rows}) != 24_997 or out['distinct_encoded_sha256'] != 24_972
            or out['photographer_groups'] != 8_555 or out['bucket_counts'] != POSITIVE_BUCKETS
            or out['minimum_short_edge_px'] < 256):
        raise ValueError(f'Unsplash corpus differs from fixed cohort: {out}')
    return out


def acquire(root: Path, workers: int = 8):
    home = Path.home().resolve(strict=True)
    preflight = private_dir(root / 'preflight')
    manifest, receipt = (preflight / name for name in ('unsplash_eligible.jsonl', 'unsplash_eligibility.json'))
    source_pins = {str(path): sha for path, sha in REFS.items()}
    if receipt.is_file() and manifest.is_file():
        info = json.loads(local_file(receipt).read_text(encoding='UTF-8'))
        if info['source_pins'] != source_pins or info['recovery_sha256'] != RECOVERY_SHA256:
            raise ValueError('cached Unsplash eligibility receipt refers to a different cohort')
        assert_sha(manifest, info['manifest_sha256'])
        rows = train_rows(manifest)
        if positive_stats(rows) != info['cohort']:
            raise ValueError('invalid cached Unsplash cohort counts')
        for path, sha in REFS.items():
            assert_sha(home / path, sha)
        with ThreadPoolExecutor(max_workers=workers) as pool:
            pairs = ((Path(row['path']), row['sha256']) for row in rows)
            for _ in pool.map(lambda args: assert_sha(*args), pairs):
                pass
        print('Reused hash-checked full-decode Unsplash receipt for 24,997 photos', flush=True)
        return rows, info
    entries = list(discover(home))
    with ThreadPoolExecutor(max_workers=workers) as pool:
        rows = []
        for row in pool.map(verify_one, entries):
            rows.append(row)
            if len(rows) % 5000 == 0:
                print(f'Unsplash full decode and SHA: {len(rows)}/{len(entries)}', flush=True)
    jsonl_file(manifest, rows)
    result = dict(cohort=positive_stats(rows), manifest_sha256=file_sha(manifest),
                  source_pins=source_pins, recovery_sha256=RECOVERY_SHA256)
    json_file(receipt, result)
    print(f'Unsplash fully verified: {result["cohort"]}', flush=True)
    return rows, result


def main():
    os.umask(0o077)
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('private_experiment', type=Path)
    cli.add_argument('--workers', type=int, default=8, choices=range(1, 13))
    args = cli.parse_args()
    acquire(require_private_root(args.private_experiment), args.workers)


if __name__ == '__main__':
    main()
