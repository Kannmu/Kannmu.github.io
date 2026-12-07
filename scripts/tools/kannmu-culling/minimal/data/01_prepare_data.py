#!/usr/bin/env python3
"""Admit exactly Unsplash Lite + COCO train2017, with isolated SHA-only audit.

No ranking labels or model evaluation are loaded. The independent audit reads
only frozen reference membership and hashes encoded bytes. The deterministic
COCO sampler sees no reference records, and receives only its own previously
selected hash(es) to discard if an exact collision is reported.
"""
from __future__ import annotations

import argparse
from collections import Counter
from datetime import datetime, timezone
import fcntl
import hashlib
import io
import json
import os
from pathlib import Path
import random
import re
import subprocess
import sys
import zipfile

from PIL import Image, ImageCms
import PIL

from common import (BINS, NEGATIVE_QUOTAS, SEED, assert_sha, atomic_bytes, bucket, counts, file_sha,
                    json_file, jsonl_file, local_file, private_dir, proportional, require_private_root,
                    sync_dir, train_rows)
from download_coco import CHUNK, EXPECTED_PHOTOS, URL, ZIP_BYTES, ZIP_ETAG, verify_zip
from unsplash import acquire as acquire_positives, decode_jpeg_size

JPG = re.compile(r'train2017/[0-9]{12}\.jpg')
READ_ERRORS = (OSError, EOFError, ValueError, zipfile.BadZipFile, Image.DecompressionBombError,
               ImageCms.PyCMSError, SyntaxError)
AUDIT_DOMAINS = {'avt', 'commons_test', 'koniq10k'}


class QuotaFailure(RuntimeError):
    def __init__(self, b: int, n: int, required: int, stage: str):
        self.detail = dict(bucket=b, observed=n, required=required, stage=stage, fallback='none; fail closed')
        super().__init__(f'COCO B{b}: {n} eligible at {stage}, need exact quota {required}; no cross-bin fallback')


def official_archive(archive: Path, receipt: Path) -> dict:
    """Verify central directory, SHA-256, and the pinned official S3 multipart ETag.

    The hash in the acquisition receipt checks the resumable downloader's bytes.
    Reconstructing the official 8 MiB multipart ETag independently binds even
    reused/snapshot ranges to the S3 object, not just to local journal hashes.
    """
    verify_zip(local_file(archive))
    source = json.loads(local_file(receipt).read_text(encoding='UTF-8'))
    sha = hashlib.sha256()
    outer_md5 = hashlib.md5(usedforsecurity=False)
    n = 0
    with archive.open('rb') as stream:
        while block := stream.read(CHUNK):
            sha.update(block)
            outer_md5.update(hashlib.md5(block, usedforsecurity=False).digest())
            n += 1
    etag = f'{outer_md5.hexdigest()}-{n}'
    expected = dict(source=URL, bytes=ZIP_BYTES, etag=ZIP_ETAG, sha256=sha.hexdigest())
    if etag != ZIP_ETAG or source != expected:
        raise ValueError(f'COCO archive byte identity mismatch (computed multipart ETag {etag})')
    print(f'COCO archive central directory / SHA-256 / official multipart ETag verified: {sha.hexdigest()}', flush=True)
    return {**expected, 's3_multipart_etag_verified': True, 'central_directory_image_members': EXPECTED_PHOTOS}


def index_headers(archive: zipfile.ZipFile, cache: Path, pin: str) -> dict:
    names = {item.filename for item in archive.infolist() if JPG.fullmatch(item.filename)}
    if len(names) != EXPECTED_PHOTOS:
        raise ValueError('official COCO JPEG membership changed')
    scheme = dict(archive_sha256=pin, pillow_version=PIL.__version__, geometry='EXIF-oriented', minimum_short_edge_px=256)
    if cache.is_file():
        prior = json.loads(local_file(cache).read_text(encoding='UTF-8'))
        if any(prior.get(key) != value for key, value in scheme.items()):
            raise ValueError('cached geometry index does not match pinned archive and decoder')
        members = [name for group in prior['members'] for name in group]
        if (len(prior['members']) != len(BINS) or len(set(members)) != len(members) or set(members) - names
                or len(members) + prior['unreadable_headers'] + prior['below_minimum_edge'] != len(names)):
            raise ValueError('cached geometry index has malformed or alien members')
        return prior
    groups = [[] for _ in BINS]
    bad = small = 0
    for number, item in enumerate(archive.infolist(), 1):
        if item.filename not in names:
            continue
        try:
            with archive.open(item) as raw, Image.open(raw, formats=['JPEG']) as im:
                w, h = im.size
                if min(w, h) < 256:
                    small += 1
                    continue
                if im.getexif().get(274) in (5, 6, 7, 8):
                    w, h = h, w
        except READ_ERRORS:
            bad += 1
            continue
        groups[bucket(w, h)].append(item.filename)
        if number % 20_000 == 0:
            print(f'COCO oriented header index: {number} archive entries scanned', flush=True)
    result = dict(**scheme, members=groups, unreadable_headers=bad, below_minimum_edge=small)
    json_file(cache, result)
    return result


def sample_coco(archive: zipfile.ZipFile, geometry: dict, directory: Path, positives: set[str], excluded: set[str]):
    members = geometry['members']
    stats = dict(geometry_candidates=[len(group) for group in members], selected=[0]*5, inspected=[0]*5,
                 full_decode_rejects=[0]*5, training_exact_duplicates_rejected=[0]*5,
                 overlap_exclusions=[0]*5, below_minimum_edge=geometry['below_minimum_edge'],
                 unreadable_headers=geometry['unreadable_headers'], quotas=NEGATIVE_QUOTAS)
    for b, group in enumerate(members):
        if len(group) < NEGATIVE_QUOTAS[b]:
            raise QuotaFailure(b, len(group), NEGATIVE_QUOTAS[b], 'EXIF-oriented header upper bound')
    used = set(positives)
    rows = []
    for b, group in enumerate(members):
        stream = sorted(group)
        random.Random(SEED + b).shuffle(stream)
        want = NEGATIVE_QUOTAS[b]
        for name in stream:
            stats['inspected'][b] += 1
            try:
                raw = archive.read(name)  # reads the complete ZIP member and verifies its CRC
            except READ_ERRORS:
                stats['full_decode_rejects'][b] += 1
                continue
            sha = hashlib.sha256(raw).hexdigest()
            if sha in excluded:
                stats['overlap_exclusions'][b] += 1
                continue
            if sha in used:
                stats['training_exact_duplicates_rejected'][b] += 1
                continue
            try:
                w, h = decode_jpeg_size(raw)
            except READ_ERRORS:
                stats['full_decode_rejects'][b] += 1
                continue
            if min(w, h) < 256 or bucket(w, h) != b:
                raise ValueError(f'complete decode contradicts oriented header index: {name}')
            dest = directory / Path(name).name
            if dest.is_file():
                assert_sha(dest, sha)
            else:
                atomic_bytes(dest, raw)
            ident = 'coco-casual:' + Path(name).stem
            rows.append(dict(id=ident, domain='coco-casual', label=0, sha256=sha, group=ident,
                             bucket=b, path=str(dest), width=w, height=h))
            used.add(sha)
            stats['selected'][b] += 1
            if stats['selected'][b] == want:
                break
        print(f'COCO B{b}: geometry {len(group)}, inspected {stats["inspected"][b]}, accepted {stats["selected"][b]}, '
              f'quota {want}, rejected decode {stats["full_decode_rejects"][b]}, '
              f'rejected duplicates {stats["training_exact_duplicates_rejected"][b]}, '
              f'SHA-only exclusions {stats["overlap_exclusions"][b]}', flush=True)
        if stats['selected'][b] != want:
            raise QuotaFailure(b, stats['selected'][b], want, 'complete decode and exact-SHA exclusions')
    return rows, stats


def audit_candidate(root: Path, candidate: Path, receipt: Path):
    audit_script = Path(__file__).with_name('sha_overlap.py')
    subprocess.run([sys.executable, '-B', str(audit_script), str(root), str(candidate), str(receipt)], check=True)
    result = json.loads(local_file(receipt).read_text(encoding='UTF-8'))
    if set(result['intersections']) != AUDIT_DOMAINS or result['candidate_manifest_sha256'] != file_sha(candidate):
        raise ValueError('independent SHA-only overlap receipt does not bind to candidate bytes')
    return result


def ready(manifest: Path, audit: Path) -> bool:
    if not audit.is_file():
        return False
    existing = json.loads(local_file(audit).read_text(encoding='UTF-8'))
    if (existing['schema'] != 1 or existing['seed'] != SEED or existing['negative_quotas'] != NEGATIVE_QUOTAS
            or existing['blind_sha256_intersections'] != {name: 0 for name in AUDIT_DOMAINS}):
        raise ValueError('existing success receipt is not valid for the fixed training corpus')
    assert_sha(manifest, existing['manifest_train_sha256'])
    selected = train_rows(manifest)
    if Counter(row['domain'] for row in selected) != {'unsplash-lite': 24_997, 'coco-casual': 25_000}:
        raise ValueError('cached manifest does not have the full fixed membership')
    print('Reused hash-checked finalized training manifest and full SHA-only audit', flush=True)
    return True


def prepare(root: Path):
    manifests = private_dir(root / 'manifests')
    work = private_dir(manifests / '.admission')
    data = private_dir(root / 'data')
    public_manifest = manifests / 'manifest_train.jsonl'  # within private experiment, never a site artifact
    report = manifests / 'dataset_audit.json'
    with (manifests / '.prepare.lock').open('a') as lock:
        fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        if ready(public_manifest, report):
            return
        positive, positive_info = acquire_positives(root)
        if proportional(counts(positive), 25_000) != NEGATIVE_QUOTAS:
            raise ValueError('positive geometry and fixed COCO quotas disagree')
        positive_sha = {item['sha256'] for item in positive}
        # If the separate acquisition is currently running, block on its lock,
        # not wall-clock polling. An incomplete/failed download can never admit data.
        acquisition_lock = data / '.minimal-acquisition.lock'
        with acquisition_lock.open('a') as lock_download:
            fcntl.flock(lock_download.fileno(), fcntl.LOCK_SH)
            archive_path = data / 'train2017.zip'
            if not archive_path.is_file():
                raise FileNotFoundError('complete COCO ZIP absent after acquisition; retain sparse resume files, inspect coco_acquisition.log')
            source = official_archive(archive_path, data / 'train2017.source.json')
        candidate, receipt = work / 'candidate_train.jsonl', work / 'sha_overlap.json'
        negatives_dir = private_dir(private_dir(data / 'coco') / 'train2017')
        removed = set()
        rounds = []
        with zipfile.ZipFile(archive_path) as archive:
            geometry = index_headers(archive, data / 'coco_geometry.json', source['sha256'])
            try:
                while True:
                    negatives, coco = sample_coco(archive, geometry, negatives_dir, positive_sha, removed)
                    selected = sorted(positive + negatives, key=lambda row: row['id'])
                    if len(selected) != 49_997 or len({row['id'] for row in selected}) != 49_997 or counts(negatives) != NEGATIVE_QUOTAS:
                        raise ValueError('selected training membership does not meet the exact cohort and quotas')
                    jsonl_file(candidate, selected)
                    check = audit_candidate(root, candidate, receipt)
                    rounds.append(check['intersections'])
                    if not any(check['intersections'].values()):
                        break
                    hits = set(check['rejected_candidate_sha256'])
                    if hits & positive_sha:
                        raise ValueError('a mandatory Unsplash positive intersects a blind hash; cannot adjust the cohort')
                    if not hits or not hits <= {row['sha256'] for row in negatives} or hits & removed:
                        raise ValueError('overlap process may reject only previously selected COCO hashes')
                    removed.update(hits)
                    print(f'Same-bin refill required for {len(hits)} exact COCO overlaps; no blind labels used', flush=True)
            except QuotaFailure as exc:
                json_file(work / 'quota_failure.json', dict(status='FAILED_CLOSED', detail=exc.detail,
                                                           source=source, oriented_header_candidates=[len(x) for x in geometry['members']]))
                raise
        manifest_sha = file_sha(candidate)
        audit = dict(schema=1, seed=SEED, phase='admitted', prepared_utc=datetime.now(timezone.utc).isoformat(),
                     aspect_ratio_buckets=BINS, negative_quotas=NEGATIVE_QUOTAS,
                     manifest_train_sha256=manifest_sha, manifest_sha256={public_manifest.name: manifest_sha},
                     unique_train_ids=len(selected), unique_train_encoded_sha256=len({row['sha256'] for row in selected}),
                     unsplash=positive_info, coco=dict(**coco, source=source),
                     blind_sha256_intersections=check['intersections'], blind_sha_only_receipt=check['references'],
                     blind_source_pins=check['source_pins'], blind_sha_only_audit_rounds=rounds,
                     blind_coco_refill_unique_hashes=len(removed), blind_evaluation_runs=0)
        candidate.replace(public_manifest)
        sync_dir(manifests)
        assert_sha(public_manifest, manifest_sha)
        json_file(report, audit)  # completion sentinel only after verified manifest rename
        print(f'Admitted 49,997 images; manifest Train SHA-256 {manifest_sha}; all blind SHA intersections zero.', flush=True)


def main():
    os.umask(0o077)
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('private_experiment', type=Path)
    args = cli.parse_args()
    prepare(require_private_root(args.private_experiment))


if __name__ == '__main__':
    main()
