#!/usr/bin/env python3
"""Freeze original nonblind JPEG fixtures for Stage A, without a model or timing."""
from __future__ import annotations

import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import csv
import fcntl
import hashlib
from io import BytesIO, TextIOWrapper
import json
import os
from pathlib import Path
import random
import re
import subprocess
import sys
import tempfile
from time import sleep
from urllib.parse import urlsplit

from PIL import Image, ImageCms, ImageFile


# Keep checked data helpers adjacent in the repo or deploy them under $R/code/data.
HERE = Path(__file__).resolve().parent
DATA_CODE = HERE.parent / 'data'
sys.path.insert(0, str(DATA_CODE))
from common import (BINS, POSITIVE_BUCKETS, SEED, assert_sha, file_sha, frozen_bytes,
                    json_file, jsonl_file, local_file, private_dir, proportional,
                    require_private_root, sync_dir, train_rows)


OFFICIAL_TABLE = Path('Work/LiveCrop/Datasets/Dataset Downloader/Unsplash-Lite/'
                     'unsplash-research-dataset-lite-latest/photos.tsv000')
OFFICIAL_TABLE_SHA = 'ebba5c0c1125871bb7e86d0a6fe91c956f7028343d9114b746b358edef10faab'
ORIGINALS = 61
WARMUPS = 3
PARITY = 50
Q1_COUNT = 300
Q1_SEED = SEED + 103
RETRIES = 3
URL_HOSTS = {'images.unsplash.com', 'upload.wikimedia.org', 'webkit.org', 'raw.githubusercontent.com'}
EXIF_SOURCE = 'https://github.com/github/markup/issues/1140'
EXIF_BLOB_ROOT = ('https://raw.githubusercontent.com/r00b/physical-computing-final/'
                  '575f2121c0843b96759e982b0b15fe9d73495c97/images/')
EXTERNAL = (
    # The author documents these actual camera originals and their EXIF behavior in the source issue.
    {'id': 'qa_iphone_antenna', 'kind': 'published_actual_camera_photo', 'expect': 'exif',
     'requested_url': EXIF_BLOB_ROOT + 'antenna.jpg', 'source_page': EXIF_SOURCE,
     'attribution': 'Robert Steilberg, photo of GPS antenna (2017)',
     'expected_git_blob_sha1': '4462b3cbd8ebe25fdce5c2833c43e778d4f2c514'},
    {'id': 'qa_iphone_installation', 'kind': 'published_actual_camera_photo', 'expect': 'exif',
     'requested_url': EXIF_BLOB_ROOT + 'installation.jpg', 'source_page': EXIF_SOURCE,
     'attribution': 'Robert Steilberg, photo of hardware installation (2017)',
     'expected_git_blob_sha1': '92a9acb6869d5fc5cba4614c4adca54221e554d3'},
    {'id': 'qa_iphone_hardware', 'kind': 'published_actual_camera_photo', 'expect': 'exif',
     'requested_url': EXIF_BLOB_ROOT + 'hardware.jpg', 'source_page': EXIF_SOURCE,
     'attribution': 'Robert Steilberg, photo of project hardware (2017)',
     'expected_git_blob_sha1': 'f357acd6e0273636ff57de334f72570b4be9c79e'},
    {'id': 'qa_wikimedia_malva', 'kind': 'requested_orientation', 'expect': 'exif',
     'requested_url': 'https://upload.wikimedia.org/wikipedia/commons/6/6d/Malva_neglecta_2.JPG',
     'source_page': 'https://commons.wikimedia.org/wiki/File:Malva_neglecta_2.JPG',
     'attribution': 'Rolf Engstrand, Malva neglecta 2.JPG', 'license': 'CC BY-SA 3.0',
     'license_url': 'https://creativecommons.org/licenses/by-sa/3.0/'},
    {'id': 'qa_wikimedia_donau', 'kind': 'requested_orientation', 'expect': 'exif',
     'requested_url': 'https://upload.wikimedia.org/wikipedia/commons/9/92/Donau-Nebenarm_2.JPG',
     'source_page': 'https://commons.wikimedia.org/wiki/File:Donau-Nebenarm_2.JPG',
     'attribution': 'Alina Sprenger, Donau-Nebenarm 2.JPG', 'license': 'CC BY-SA 3.0 Austria',
     'license_url': 'https://creativecommons.org/licenses/by-sa/3.0/at/'},
    {'id': 'qa_webkit_iceland_p3', 'kind': 'published_color_fixture', 'expect': 'icc',
     'requested_url': 'https://webkit.org/blog-files/color-gamut/Iceland-P3.jpg',
     'source_page': 'https://webkit.org/blog-files/color-gamut/',
     'attribution': 'WebKit wide-gamut photography demonstration, Display P3 JPEG as published'},
    {'id': 'qa_webkit_shoes_adobergb', 'kind': 'published_color_fixture', 'expect': 'icc',
     'requested_url': 'https://webkit.org/blog-files/color-gamut/Shoes-AdobeRGB.jpg',
     'source_page': 'https://webkit.org/blog-files/color-gamut/',
     'attribution': 'WebKit wide-gamut photography demonstration, Adobe RGB JPEG as published'},
)
ID = re.compile(r'[A-Za-z0-9_-]+')


def strict_url(url):
    parts = urlsplit(url)
    if (parts.scheme != 'https' or parts.netloc not in URL_HOSTS or parts.query or parts.fragment
            or not parts.path.startswith('/') or '/thumb/' in parts.path or not parts.path.strip('/')):
        raise ValueError(f'not a direct, query-free, unscaled HTTPS source URL: {url}')
    return url


def read_json(path):
    return json.loads(local_file(path).read_text(encoding='UTF-8'))


def official_sources(root):
    eligible_path = root / 'preflight/unsplash_eligible.jsonl'
    eligible_info = read_json(root / 'preflight/unsplash_eligibility.json')
    assert_sha(eligible_path, eligible_info['manifest_sha256'])
    rows = train_rows(eligible_path)
    counts = Counter(row['bucket'] for row in rows)
    if (len(rows) != 24_997 or list(map(counts.get, range(len(BINS)))) != POSITIVE_BUCKETS
            or len({row['id'] for row in rows}) != len(rows)
            or any(row['domain'] != 'unsplash-lite' or not row['id'].startswith('unsplash-lite:') for row in rows)):
        raise ValueError('verified positive-only membership changed')
    csv.field_size_limit(2 << 20)
    with TextIOWrapper(BytesIO(frozen_bytes(Path.home().resolve() / OFFICIAL_TABLE, OFFICIAL_TABLE_SHA)),
                       encoding='UTF-8-sig', newline='') as official_tsv:
        metadata = {row['photo_id']: row for row in csv.DictReader(official_tsv, delimiter='\t')}
    if len(metadata) != 25_000:
        raise ValueError('official photo table membership changed')
    by_bin = [[] for _ in BINS]
    for row in sorted(rows, key=lambda x: x['id']):
        ident = row['id'].removeprefix('unsplash-lite:')
        if len(ident) != 11 or not ID.fullmatch(ident):
            raise ValueError('invalid official ID')
        source = metadata[ident]
        by_bin[row['bucket']].append({'id': ident, 'kind': 'official_unsplash_lite', 'bucket_verified_source': row['bucket'],
                                     'requested_url': strict_url(source['photo_image_url']), 'source_page': source['photo_url'],
                                     'declared_width': int(source['photo_width']), 'declared_height': int(source['photo_height'])})
    return by_bin, eligible_info


def plan(root, qa):
    by_bin, eligible_info = official_sources(root)
    rng = random.Random(SEED)
    for group in by_bin:
        rng.shuffle(group)
    quotas = proportional(POSITIVE_BUCKETS, ORIGINALS)
    slots = [{'bucket': b, 'rank': i, 'id': by_bin[b][i]['id']} for b, count in enumerate(quotas) for i in range(count)]
    warmup_ids = set(random.Random(f'{SEED}:qa-warmup-slots').sample([s['id'] for s in slots], WARMUPS))
    selection = {'seed': SEED, 'role_selection': 'SHA-independent seeded warm-up draw of 3 preassigned slots',
                 'unsplash_eligible_manifest_sha256': eligible_info['manifest_sha256'], 'official_tsv_sha256': OFFICIAL_TABLE_SHA,
                 'bucket_definitions': BINS, 'quotas': quotas,
                 'replacement': 'Only after three recorded 404, 410 or non-JPEG responses; next untried seeded ID in the same bucket; never for dimensions or latency.',
                 'slots': [{**slot, 'role': 'warmup' if slot['id'] in warmup_ids else 'latency',
                            'metadata': by_bin[slot['bucket']][slot['rank']]} for slot in slots]}
    plan_path = qa / 'original_selection_plan.json'
    if plan_path.is_file():
        if read_json(plan_path) != selection:
            raise ValueError('existing pre-download original selection plan differs')
    else:
        json_file(plan_path, selection)
    return by_bin, selection, plan_path


def area_xy(profile):
    p = profile.profile
    coordinates = []
    for channel in ('red', 'green', 'blue'):
        color = getattr(p, channel + '_colorant', None)
        if not color or sum(color[0]) <= 0:
            return None
        X, Y, Z = color[0]
        factor = X + Y + Z
        coordinates.append((X / factor, Y / factor))
    (a, b), (c, d), (e, f) = coordinates
    return abs((c-a)*(f-b)-(d-b)*(e-a))/2


SRGB_AREA = area_xy(ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')))


def jpeg_metadata(path):
    if ImageFile.LOAD_TRUNCATED_IMAGES:
        raise RuntimeError('truncated JPEG decoding must remain disabled')
    with Image.open(path, formats=['JPEG']) as image:
        if image.format != 'JPEG' or image.size[0] < 1 or image.size[1] < 1:
            raise ValueError('not a complete JPEG image')
        image.load()
        encoded_w, encoded_h = image.size
        exif = image.getexif()
        orientation = int(exif.get(274, 1))
        if not 1 <= orientation <= 8:
            raise ValueError(f'invalid EXIF orientation {orientation}')
        w, h = (encoded_h, encoded_w) if orientation > 4 else (encoded_w, encoded_h)
        embedded = image.info.get('icc_profile')
        icc = ImageCms.getOpenProfile(BytesIO(embedded)) if embedded else None
        gamut = area_xy(icc) if icc else None
        ratio = (gamut / SRGB_AREA) if gamut is not None else None
        return {'encoded_width': encoded_w, 'encoded_height': encoded_h, 'oriented_width': w, 'oriented_height': h,
                'exif_orientation': orientation, 'exif_orientation_tag_present': 274 in exif,
                'camera_make': str(exif.get(271, '')).strip('\x00 '), 'camera_model': str(exif.get(272, '')).strip('\x00 '),
                'icc_profile_description': ImageCms.getProfileDescription(icc).strip('\x00\n ') if icc else None,
                'icc_profile_sha256': hashlib.sha256(embedded).hexdigest() if embedded else None,
                'icc_primaries_xy_area_ratio_to_srgb': ratio,
                'wide_gamut_icc': ratio is not None and ratio >= 1.05}


def require_git_blob(path, expected):
    if expected is None:
        return
    digest = hashlib.sha1(f'blob {path.stat().st_size}\0'.encode(), usedforsecurity=False)
    with path.open('rb') as binary:
        for chunk in iter(lambda: binary.read(1 << 20), b''):
            digest.update(chunk)
    if digest.hexdigest() != expected:
        raise ValueError('published camera JPEG bytes differ from the pinned Git object')


def obtain(spec, originals, receipts):
    ident = spec['id']
    if not ID.fullmatch(ident):
        raise ValueError('invalid original file name')
    url = strict_url(spec['requested_url'])
    path, entry = originals / f'{ident}.jpg', receipts / f'{ident}.json'
    if entry.is_file():
        old = read_json(entry)
        if old['spec'] != spec:
            raise ValueError('download receipt source differs from the frozen source')
        if old['status'] == 'READY':
            assert_sha(path, old['record']['sha256'])
            return old
        if old['status'] == 'PERMANENTLY_NOT_JPEG':
            return old
        previous = old['attempts']
    else:
        previous = []
    if path.exists():
        # Never overwrite unaudited bytes left by a crash or the user.
        raise ValueError(f'original bytes without a successful recorded source: {path}')
    attempts = []
    for number in range(RETRIES):
        fd, scratch = tempfile.mkstemp(prefix=f'.{ident}.', suffix='.part', dir=originals)
        os.close(fd)
        part = Path(scratch)
        try:
            proc = subprocess.run(['curl', '--silent', '--show-error', '--proto', '=https', '--ipv4', '--http1.1',
                                   '--connect-timeout', '12', '--max-time', '100', '--speed-time', '20', '--speed-limit', '2048',
                                   '--header', 'Accept: image/jpeg', '--header', 'Accept-Encoding: identity',
                                   '--user-agent', 'KannmuCulling-QA/1.0 (private research JPEG fixture downloader)',
                                   '--output', scratch, '--write-out', '%{json}', url], capture_output=True, text=True, timeout=110)
            event = json.loads(proc.stdout or '{}')
            status = event.get('http_code')
            attempt = {'attempt': len(previous) + number + 1, 'status': status, 'curl_exit': proc.returncode,
                       'http_version': event.get('http_version'), 'requested_transport': 'IPv4 HTTP/1.1 over HTTPS',
                       'received_content_type': event.get('content_type'), 'effective_url': event.get('url_effective'),
                       'received_bytes': part.stat().st_size, 'error': proc.stderr.strip() or None}
            attempts.append(attempt)
            if proc.returncode == 0 and status == 200 and event.get('url_effective') == url:
                with part.open('rb') as body:
                    jpeg_signature = body.read(3) == b'\xff\xd8\xff'
                if jpeg_signature and str(event.get('content_type', '')).split(';')[0].strip().lower() in ('image/jpeg', 'image/jpg', 'application/octet-stream'):
                    try:
                        require_git_blob(part, spec.get('expected_git_blob_sha1'))
                        details = jpeg_metadata(part)
                    except (ValueError, OSError, ImageCms.PyCMSError, Image.DecompressionBombError) as exc:
                        attempt['error'] = f'JPEG decode or metadata failure: {exc}'
                    else:
                        received = part.stat().st_size
                        actual_sha = file_sha(part)
                        raw_size = (details['encoded_width'], details['encoded_height'])
                        oriented = (details['oriented_width'], details['oriented_height'])
                        declared = (spec.get('declared_width'), spec.get('declared_height'))
                        os.replace(part, path)
                        sync_dir(originals)
                        record = {**spec, **details, 'domain': 'qa-nonblind', 'path': str(path), 'bytes': received,
                                  'sha256': actual_sha, 'source_returns_declared_dimensions': declared in (raw_size, oriented) if None not in declared else None}
                        success = {'status': 'READY', 'spec': spec, 'attempts': previous + attempts, 'record': record}
                        json_file(entry, success)
                        return success
                else:
                    attempt['error'] = 'upstream response not JPEG by media type and magic'
                    attempt['permanent_evidence'] = True
            elif status in (404, 410) and proc.returncode == 0:
                attempt['permanent_evidence'] = True
        except subprocess.TimeoutExpired as exc:
            attempts.append({'attempt': len(previous) + number + 1, 'error': str(exc), 'received_bytes': part.stat().st_size})
        finally:
            part.unlink(missing_ok=True)
        if number + 1 < RETRIES:
            sleep(1 << number)
    status = 'PERMANENTLY_NOT_JPEG' if all(a.get('permanent_evidence') for a in attempts) else 'ACQUISITION_BLOCKED'
    failure = {'status': status, 'spec': spec, 'attempts': previous + attempts}
    json_file(entry, failure)
    return failure


def audit(root, candidates, receipt):
    subprocess.run([sys.executable, '-B', str(DATA_CODE / 'sha_overlap.py'), str(root), str(candidates), str(receipt), '--qa'], check=True)
    result = read_json(receipt)
    if (not result['candidate_encoded_bytes_rehashed'] or result['candidate_manifest_sha256'] != file_sha(candidates)
            or result['intersections'] != {'avt': 0, 'commons_test': 0, 'koniq10k': 0}
            or result['rejected_candidate_sha256']
            or {key: value['files'] for key, value in result['references'].items()}
            != {'avt': 175, 'commons_test': 69, 'koniq10k': 10073}):
        raise ValueError('QA originals are not bound to a successful zero-intersection receipt')
    return result


def group_statistics(records):
    sizes = [r['encoded_width'] * r['encoded_height'] for r in records]
    return {'images': len(records), 'min_pixels': min(sizes), 'max_pixels': max(sizes),
            'at_least_12mp': sum(n >= 12_000_000 for n in sizes), 'at_least_24mp': sum(n >= 24_000_000 for n in sizes),
            'above_50mp': sum(n > 50_000_000 for n in sizes), 'above_32mib': sum(r['bytes'] > 32*1024*1024 for r in records),
            'total_encoded_bytes': sum(r['bytes'] for r in records), 'min_bytes': min(r['bytes'] for r in records),
            'max_bytes': max(r['bytes'] for r in records),
            'oriented_portrait': sum(r['oriented_width'] < r['oriented_height'] for r in records),
            'oriented_landscape': sum(r['oriented_width'] > r['oriented_height'] for r in records),
            'oriented_square': sum(r['oriented_width'] == r['oriented_height'] for r in records),
            'observed_exif_orientations': dict(Counter(r['exif_orientation'] for r in records)),
            'wide_gamut_icc': sum(r['wide_gamut_icc'] for r in records)}


def minimal(row, parity=False):
    keys = ('id', 'path', 'sha256', 'wide_gamut_icc') if parity else ('id', 'path', 'sha256')
    return {key: row[key] for key in keys}


def validate_inventory(qa, inventory_path):
    out = read_json(inventory_path)
    assert_sha(qa / 'original_selection_plan.json', out['selection_plan_sha256'])
    assert_sha(qa / 'original_candidates.jsonl', out['candidate_manifest_sha256'])
    assert_sha(qa / 'original_sha_overlap.json', out['sha_gate']['receipt_sha256'])
    for row in out['provenance']:
        assert_sha(Path(row['path']), row['sha256'])
    return out


def acquire(root, qa, workers):
    inventory_path = qa / 'original_inventory.json'
    if inventory_path.is_file():
        return validate_inventory(qa, inventory_path)
    originals = private_dir(qa / 'originals')
    receipts = private_dir(qa / 'original_download_receipts')
    by_bin, selection, plan_path = plan(root, qa)
    slots = selection['slots']
    with ThreadPoolExecutor(max_workers=workers) as pool:
        first = []
        for item in pool.map(lambda slot: obtain(slot['metadata'], originals, receipts), slots):
            first.append(item)
            if len(first) % 10 == 0:
                print(f'Inspected {len(first)}/{len(slots)} seeded original slots', flush=True)
    failures = []
    next_rank = list(selection['quotas'])
    paired = []
    for slot, result in zip(slots, first, strict=True):
        bucket = slot['bucket']
        while result['status'] == 'PERMANENTLY_NOT_JPEG':
            failures.append(result)
            result = obtain(by_bin[bucket][next_rank[bucket]], originals, receipts)
            next_rank[bucket] += 1
        if result['status'] != 'READY':
            failures.append(result)
        else:
            paired.append({**result['record'], 'role': slot['role'], 'seeded_slot_id': slot['id']})
    json_file(qa / 'original_download_failures.json', failures)
    if len(paired) != ORIGINALS:
        raise RuntimeError('Could not fetch all original JPEGs; recorded failures are not bypassed')
    latency = [r for r in paired if r['role'] == 'latency']
    warmup = [r for r in paired if r['role'] == 'warmup']
    extra_dir = private_dir(qa / 'original_supplements')
    metadata_cases = [r for r in latency if r['exif_orientation'] != 1 or r['wide_gamut_icc']]
    supplements = []
    for spec in EXTERNAL:
        have = metadata_cases + supplements
        if spec['expect'] == 'exif' and sum(r['exif_orientation'] != 1 for r in have) >= 2:
            continue
        if spec['expect'] == 'icc' and sum(r['wide_gamut_icc'] for r in have) >= 2:
            continue
        result = obtain(spec, extra_dir, receipts)
        if result['status'] != 'READY':
            failures.append(result)
            continue
        row = result['record']
        if (spec['expect'] == 'exif' and row['exif_orientation'] == 1) or (spec['expect'] == 'icc' and not row['wide_gamut_icc']):
            failures.append({**result, 'status': 'MISSING_PUBLISHED_METADATA'})
            continue
        supplements.append(row)
    logged_failure_ids = {row['spec']['id'] for row in failures}
    for spec in EXTERNAL:
        log = receipts / f'{spec["id"]}.json'
        if log.is_file() and spec['id'] not in logged_failure_ids:
            record = read_json(log)
            if record['status'] != 'READY':
                failures.append(record)
    json_file(qa / 'original_download_failures.json', failures)
    all_rows = paired + supplements
    if len({r['id'] for r in all_rows}) != len(all_rows) or len({r['sha256'] for r in all_rows}) != len(all_rows):
        raise ValueError('originals must be unique by identity and encoded SHA-256')
    # Pre-score metadata coverage; after these selected cases, seeded fill from timed originals.
    candidates = metadata_cases + supplements
    exif = [r for r in candidates if r['exif_orientation'] != 1][:2]
    wide = [r for r in candidates if r['wide_gamut_icc']][:2]
    required = {r['id']: r for r in exif+wide+supplements}
    rest = [r for r in latency if r['id'] not in required]
    random.Random(f'{SEED}:qa-parity-fill').shuffle(rest)
    parity = list(required.values()) + rest[:PARITY-len(required)]
    if (len(parity) != PARITY or len(latency) != 58 or len(warmup) != WARMUPS or not exif or not wide
            or not any(r['oriented_width'] < r['oriented_height'] for r in parity)
            or not any(r['oriented_width'] > r['oriented_height'] for r in parity)):
        raise ValueError('fixed P2 geometry/EXIF/ICC and 58+3 latency cohorts are not complete')
    manifest_path, receipt_path = qa / 'original_candidates.jsonl', qa / 'original_sha_overlap.json'
    jsonl_file(manifest_path, ({**minimal(r), 'domain': 'qa-nonblind'} for r in all_rows))
    receipt_data = audit(root, manifest_path, receipt_path)
    output = {'status': 'FROZEN_NONBLIND_FIXTURES', 'seed': SEED,
              'latency': [minimal(r) for r in latency], 'warmup': [minimal(r) for r in warmup],
              'parity': [minimal(r, True) for r in parity], 'provenance': all_rows,
              'downloads_not_substituted_for_size_or_latency': True,
              'source_dimension_mismatches': [r['id'] for r in paired if not r['source_returns_declared_dimensions']],
              'selection_plan_sha256': file_sha(plan_path), 'candidate_manifest_sha256': file_sha(manifest_path),
              'sha_gate': {'path': str(receipt_path), 'receipt_sha256': file_sha(receipt_path), **receipt_data},
              'statistics': {'originals': group_statistics(paired), 'latency': group_statistics(latency),
                             'warmup': group_statistics(warmup), 'parity': group_statistics(parity)},
              'attempt_log': str(receipts), 'failures': str(qa / 'original_download_failures.json'),
              'meta_coverage_selection': 'up to two natural EXIF rotations and two wide gamut ICC, plus needed supplements, then seeded fill from timed originals; no scoring or latency used to select',
              'limitations': 'Original published file bytes from direct URL, not a RAW camera file. WebKit color-demo JPEGs are upstream-published JPEGs and are P2-only.'}
    if output['source_dimension_mismatches']:
        json_file(qa / 'original_geometry_discrepancies.json', output)
        raise RuntimeError('Declared source geometry differs from both encoded and EXIF-oriented source JPEG; retained/reporting, never substituting')
    json_file(inventory_path, output)
    return output


def source_geometry(record):
    """The intentional no-transform GET can be larger than Lite's declared derivative."""
    declared = (record['declared_width'], record['declared_height'])
    for observed in ((record['encoded_width'], record['encoded_height']),
                     (record['oriented_width'], record['oriented_height'])):
        if observed == declared:
            return 'EXACT_DECLARED_GEOMETRY'
        long = max(observed)
        # Permit only added source pixels with exactly the same aspect up to ordinary
        # half-up integer fitting to the specific 8192px declaration found in Lite.
        if max(declared) == 8192 < long and declared == tuple((8192 * d + long // 2) // long for d in observed):
            return 'FULL_SOURCE_IS_LARGER_THAN_PROPORTIONAL_TSV_8192_DERIVATIVE'
    return 'UNEXPLAINED_SOURCE_GEOMETRY_MISMATCH'


def acquire_q1(root, qa, workers):
    frozen_base = qa / 'original_inventory.json'
    base = validate_inventory(qa, frozen_base)
    q1_path, q1_manifest, receipt = (qa / name for name in (
        'q1_original_inventory.json', 'q1_original_candidates.jsonl', 'q1_original_sha_overlap.json'))
    expected_base_sha = file_sha(frozen_base)
    if q1_path.is_file():
        q1 = read_json(q1_path)
        if q1['original_inventory_sha256'] != expected_base_sha or q1['seed'] != Q1_SEED or len(q1['photos']) != Q1_COUNT:
            raise ValueError('Q1 reuse does not match the fixed seed, size, or exclusion set')
        assert_sha(q1_manifest, q1['candidate_manifest_sha256'])
        assert_sha(receipt, q1['sha_gate']['receipt_sha256'])
        for row in q1['photos']:
            assert_sha(Path(row['path']), row['sha256'])
        return q1
    by_bin, eligible_info = official_sources(root)
    excluded_ids = {row['id'] for row in base['provenance']}
    excluded_sha = {row['sha256'] for row in base['provenance']}
    order = sorted((source for tier in by_bin for source in tier if source['id'] not in excluded_ids),
                   key=lambda row: row['id'])
    random.Random(Q1_SEED).shuffle(order)
    q1_plan_path = qa / 'q1_original_selection_plan.json'
    q1_plan = {'seed': Q1_SEED, 'selection': 'seeded permutation of sorted verified official IDs after the original QA exclusion; no size, style, score, sharpness or timing filters',
               'unsplash_eligible_manifest_sha256': eligible_info['manifest_sha256'],
               'original_inventory_sha256': expected_base_sha, 'official_tsv_sha256': OFFICIAL_TABLE_SHA,
               'initial_q1_ids': [r['id'] for r in order[:Q1_COUNT]],
               'complete_seeded_order_sha256': hashlib.sha256('\n'.join(r['id'] for r in order).encode()).hexdigest()}
    if q1_plan_path.is_file() and read_json(q1_plan_path) != q1_plan:
        raise ValueError('previous Q1 sampling plan changed')
    if not q1_plan_path.is_file():
        json_file(q1_plan_path, q1_plan)
    originals = private_dir(qa / 'q1_originals')
    receipts = private_dir(qa / 'q1_original_download_receipts')
    failures_path = qa / 'q1_original_download_failures.json'
    done, failures = [], []
    seen_hashes = set(excluded_sha)
    cursor = 0
    unresolved = False
    with ThreadPoolExecutor(max_workers=workers) as pool:
        while len(done) < Q1_COUNT and cursor < len(order):
            count = min(20, Q1_COUNT - len(done))
            for result in pool.map(lambda spec: obtain(spec, originals, receipts), order[cursor:cursor+count]):
                if result['status'] != 'READY':
                    failures.append(result)
                    unresolved |= result['status'] != 'PERMANENTLY_NOT_JPEG'
                    continue
                row = {**result['record'], 'source_geometry_alignment': source_geometry(result['record'])}
                if row['sha256'] in seen_hashes:
                    failures.append({'status': 'PRE_SCORE_DUPLICATE_ENCODED_SHA256', 'id': row['id'], 'requested_url': row['requested_url'],
                                     'sha256': row['sha256']})
                    continue
                seen_hashes.add(row['sha256'])
                done.append(row)
            cursor += count
            json_file(failures_path, failures)
            print(f'Q1 verified {len(done)}/{Q1_COUNT} unchanged originals', flush=True)
            if unresolved:
                raise RuntimeError('Q1 original acquisition not complete; unresolved transport or JPEG failure is not skipped')
    if len(done) != Q1_COUNT or len({r['id'] for r in done}) != Q1_COUNT:
        raise ValueError('Could not construct 300 independently selected original photo identities')
    jsonl_file(q1_manifest, ({**minimal(r), 'domain': 'qa-nonblind'} for r in done))
    proof = audit(root, q1_manifest, receipt)
    differences = [row['id'] for row in done if not row['source_returns_declared_dimensions']]
    unexplained = [row['id'] for row in done if row['source_geometry_alignment'] == 'UNEXPLAINED_SOURCE_GEOMETRY_MISMATCH']
    result = {'status': 'FROZEN_Q1_NONBLIND_FIXTURES', 'seed': Q1_SEED, 'photos': done,
              'statistics': group_statistics(done), 'candidate_manifest_sha256': file_sha(q1_manifest),
              'selection_plan_sha256': file_sha(q1_plan_path), 'original_inventory_sha256': expected_base_sha,
              'intersections_with_original_qa': {'ids': len(excluded_ids & {row['id'] for row in done}),
                                                 'encoded_sha256': len(excluded_sha & {row['sha256'] for row in done})},
              'sha_gate': {'path': str(receipt), 'receipt_sha256': file_sha(receipt), **proof},
              'source_dimension_mismatches': differences, 'unexplained_source_geometry': unexplained,
              'failures': str(failures_path), 'attempt_log': str(receipts),
              'no_model_scores_or_manual_sharpness_selection': True, 'not_used_to_train': True}
    if unexplained:
        json_file(qa / 'q1_original_geometry_discrepancies.json', {**result, 'status': 'BLOCKED_UNEXPLAINED_SOURCE_GEOMETRY'})
        raise RuntimeError('Q1 source JPEG geometry differs unexpectedly from the declaration; no size-based substitute')
    if differences:
        json_file(qa / 'q1_original_geometry_discrepancies.json',
                  {'status': 'EXPLAINED_FULL_RESOLUTION_SOURCE', 'candidate_manifest_sha256': result['candidate_manifest_sha256'],
                   'records': [row for row in done if row['id'] in differences]})
    json_file(q1_path, result)
    return result


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('private_experiment', type=Path)
    parser.add_argument('--workers', type=int, choices=range(1, 9))
    parser.add_argument('--q1', action='store_true', help='after main lock, freeze 300 independent pre-resize blur source originals')
    args = parser.parse_args()
    root = require_private_root(args.private_experiment)
    qa = private_dir(root / 'qa')
    workers = args.workers if args.workers is not None else (2 if args.q1 else 5)
    if args.q1 and workers > 6:
        parser.error('the Q1 original download must use at most six workers')
    with (qa / ('.q1_originals.lock' if args.q1 else '.originals.lock')).open('a') as lock:
        fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        if args.q1:
            result = acquire_q1(root, qa, workers)
            print(f'Locked {len(result["photos"])} independent Q1 originals: {qa / "q1_original_inventory.json"}', flush=True)
        else:
            result = acquire(root, qa, workers)
            print('QA original lists:', {key: len(result[key]) for key in ('latency', 'warmup', 'parity')}, flush=True)
            print('Locked:', qa / 'original_inventory.json', flush=True)


if __name__ == '__main__':
    main()
