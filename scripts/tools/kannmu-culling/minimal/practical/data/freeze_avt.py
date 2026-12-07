#!/usr/bin/env python3
"""Bind only frozen AVT v1 train/validation to private human-appeal supervision."""
from __future__ import annotations

import argparse
from collections import Counter
from io import BytesIO
import fcntl
import hashlib
import json
import math
import os
from pathlib import Path
import re
import subprocess
import sys

from PIL import Image, ImageFile, ImageOps

from practical_common import AVT, ZERO, digest, jsonl_from_bytes, ordinary, pin, private, root_path, save, save_json, save_jsonl, utc

LOCK = 'b9661b292d8b3bf2190c34fc9d87b42bc2770d3a4ea01585685dc85347fc3c0c'
PROVENANCE_SHA = 'd108dfab56aa525ce0df304dd0232a8af032a5b6c94bbe3c17037ab4b652dae7'
SOURCES = {'train.jsonl': '148def896620608da2ebdbeaee228af95b5e092f1e18e25e67e7fc2ffe2648f2',
           'validation.jsonl': '51b8b073350949c38ed2640030ff8a05d70111d5e2bfe0e0ee222a4d525a8619'}
CARD = {'avt-500px_cc0': {'train': 110, 'dev': 46}, 'avt-aadb': {'train': 144, 'dev': 33}}
TAGS = {'avt-500px_cc0': '500px_cc0', 'avt-aadb': 'aadb'}
RELEASE_SCHEMA = 'culling-practical-supervised-audit/1'


def as_projection(rows):
    return [{k: row[k] for k in ('id', 'domain', 'path', 'sha256')} for row in rows]


def audit(root, destination, corpus, label, predecode=False):
    projection = destination / (label + '.identity.jsonl')
    receipt = destination / (label + '.receipt.json')
    save_jsonl(projection, as_projection(corpus))
    argv = [sys.executable, '-B', str(Path(__file__).with_name('blind_overlap.py')), str(root), str(projection), str(receipt)]
    if predecode:
        argv.append('--predecode')
    if not receipt.exists():
        subprocess.run(argv, check=True)
    checked = json.loads(ordinary(receipt).read_bytes())
    if (checked['status'] != 'PASS' or checked['predecode'] != predecode or checked['projection_sha256'] != digest(projection)
            or checked['candidate_count'] != len(corpus) or not checked['candidate_bytes_rehashed']
            or checked['blind_intersections'] != ZERO or checked['opaque_source_id_intersections'] != ZERO):
        raise ValueError(f'independent result rejects or does not bind {label} candidate bytes')
    return receipt, checked


def load_avt(home):
    avt = home / AVT
    split = json.loads(pin(avt / 'v1/split-lock.json', LOCK))
    pin(avt / 'PROVENANCE.md', PROVENANCE_SHA)
    rows = []
    source_votes = Counter()
    for fname, sha in SOURCES.items():
        if split['sha256'][fname] != sha:
            raise ValueError('AVT source split lock mismatch')
        original = 'train' if fname == 'train.jsonl' else 'validation'
        partition = 'train' if original == 'train' else 'dev'
        source_rows = jsonl_from_bytes(pin(avt / 'v1' / fname, sha))
        expected = split['rows'][original]
        if len(source_rows) != expected['images'] or len({r['group'] for r in source_rows}) != expected['groups']:
            raise ValueError('AVT frozen cohort counts mismatch')
        for r in source_rows:
            domain = r['domain']
            if domain not in TAGS or r['split'] != original:
                raise ValueError('unknown domain or non-development AVT row')
            m = r['metadata']
            folds = m['votes']
            path = Path(r['path'])
            ident = r['id']
            if (not re.fullmatch(r'[1-9][0-9]*', m['source_id']) or ident != domain + ':' + m['source_id']
                    or not r['group'].startswith('avt-group:') or path.parent != avt / 'staging' / TAGS[domain]
                    or path.name != m['source_filename'] or Path(m['archive_member']).parts != (TAGS[domain], 'medium', path.name)
                    or not re.fullmatch(r'[0-9a-f]{64}', m['sha256'])
                    or len(folds) != 5 or any(type(n) is not int or n < 0 for n in folds)
                    or not sum(folds) or r['n_votes'] != sum(folds)):
                raise ValueError('AVT identity, archive route, or rating histogram invalid')
            sessions = m['session_ratings']
            if (not sessions or not set(sessions) <= {'click', 'lab', 'tuil'}
                    or any(len(s['votes']) != 5 or s['count'] != sum(s['votes']) for s in sessions.values())):
                raise ValueError('unrecognized human rating session')
            if [sum(s['votes'][i] for s in sessions.values()) for i in range(5)] != folds:
                raise ValueError('AVT session aggregate disagrees with combined votes')
            target = sum(i * count for i, count in enumerate(folds)) / (4 * sum(folds))
            if not math.isclose(target, r['mos'], abs_tol=1e-10, rel_tol=0.0):
                raise ValueError('AVT versioned MOS formula differs from frozen truth on nonblind row')
            source_votes[partition] += r['n_votes']
            rows.append({'id': ident, 'domain': domain, 'group': r['group'], 'path': str(path),
                         'sha256': m['sha256'], 'split': partition, 'target': r['mos'], 'axis': 'appeal'})
    if source_votes != {'train': 18439, 'dev': 5829}:
        raise ValueError('unexpected number of human votes')
    return rows, dict(source_votes)


def content_signatures(raw: bytes):
    # Diagnostic group/content safeguard only; never a model feature or read for blind images.
    if ImageFile.LOAD_TRUNCATED_IMAGES:
        raise RuntimeError('Pillow must reject truncated originals')
    with Image.open(BytesIO(raw), formats=['JPEG']) as opened:
        opened.load()
        corrected = ImageOps.exif_transpose(opened)
        if min(corrected.size) < 1:
            raise ValueError('decoded AVT image is empty')
        gray = corrected.convert('L')
        h = tuple(gray.resize((9, 8), Image.Resampling.LANCZOS).get_flattened_data())
        v = tuple(gray.resize((8, 9), Image.Resampling.LANCZOS).get_flattened_data())
    hs = sum((h[9*y+x] > h[9*y+x+1]) << (8*y+x) for y in range(8) for x in range(8))
    vs = sum((v[8*y+x] > v[8*(y+1)+x]) << (8*y+x) for y in range(8) for x in range(8))
    return hs, vs


def partition_check(rows):
    train, dev = ([r for r in rows if r['split'] == s] for s in ('train', 'dev'))
    for field in ('id', 'sha256', 'group'):
        if {r[field] for r in train} & {r[field] for r in dev}:
            raise ValueError(f'supervised train/dev leakage: {field}')
    counts = {d: dict(Counter(r['split'] for r in rows if r['domain'] == d)) for d in sorted({r['domain'] for r in rows})}
    return counts, dict(train=len(train), dev=len(dev))


def build(root):
    data = private(root / 'data')
    root_image = private(private(data / 'images') / 'avt')
    checks = private(data / 'avt-admission')
    output = data / 'avt_supervised.jsonl'
    attestation = data / 'avt_supervised_audit.json'
    if attestation.exists():
        old = json.loads(ordinary(attestation).read_bytes())
        if (old['manifest_sha256'] != digest(output) or old['status'] != 'ADMITTED' or old['blind_intersections'] != ZERO):
            raise ValueError('old AVT supervision receipt does not bind the existing manifest')
        print(f'Reused immutable AVT supervision: {old["manifest_sha256"]}', flush=True)
        return
    home = Path.home().resolve(strict=True)
    rows, votes = load_avt(home)
    by_domain, counts = partition_check(rows)
    if by_domain != CARD or len({r['id'] for r in rows}) != len(rows):
        raise ValueError('wrong official AVT train/dev cohort')
    before, initial = audit(root, checks, rows, 'before-pixel-decode', True)
    output_rows, signatures = [], {'train': [], 'dev': []}
    for row in rows:
        raw = pin(Path(row['path']), row['sha256'])
        signatures[row['split']].append(content_signatures(raw))
        p = root_image / (row['sha256'] + '.jpg')
        save(p, raw)  # unlinking/hard-linking source is forbidden; preserve its exact permissions/bytes.
        output_rows.append(row | {'path': str(p)})
    luma_near = sum((a ^ c).bit_count() <= 6 and (b ^ d).bit_count() <= 6
                    for a, b in signatures['train'] for c, d in signatures['dev'])
    if luma_near:
        raise ValueError('additional content screening found an AVT cross-split near-match; no manifest admitted')
    output_rows.sort(key=lambda r: (r['split'] != 'train', r['domain'], r['id']))
    after, checked = audit(root, checks, output_rows, 'after-private-copy')
    if checked['reference_membership'] != initial['reference_membership']:
        raise ValueError('blind membership changed across supervised admission')
    save_jsonl(output, output_rows)
    receipt = {'schema': RELEASE_SCHEMA, 'status': 'ADMITTED', 'created_utc': utc(), 'manifest_sha256': digest(output),
               'counts': counts, 'by_domain': by_domain, 'human_votes': votes, 'by_axis': {'appeal': counts},
               'by_group': {s: len({r['group'] for r in output_rows if r['split'] == s}) for s in ('train', 'dev')},
               'blind_intersections': checked['blind_intersections'], 'opaque_source_id_intersections': checked['opaque_source_id_intersections'],
               'independent_predecode_audit_sha256': digest(before), 'independent_postcopy_audit_sha256': digest(after),
               'independent_predecode_audit': str(before.relative_to(root)), 'independent_postcopy_audit': str(after.relative_to(root)),
               'blind_reference_membership': checked['reference_membership'],
               'input_pins': {'AVT_v1_split_lock': LOCK, 'AVT_provenance': PROVENANCE_SHA, **SOURCES},
               'train_dev': {'source': 'frozen AVT v1 train and validation preserved', 'source_id_sha_group_overlap': 0,
                             'dual_dhash64_cross_split_with_both_distances_le_6': luma_near},
               'license_and_scope': 'Private noncommercial research on NiuLab-Zero only. Parent AVT private provenance pins; nominal 500px_CC0 and AADB Flickr CC research-only (individual variants not reconfirmed). Do not distribute any image, raw vote, or weights.',
               'label_provenance': 'AVT Test-1 Clickworker, lab and TUIL human subjective appeal; (mean vote 1..5 - 1)/4; not an original AADB score or technical MOS.',
               'relationship_to_blind_avt': 'Same human experiment/protocol; disjoint image sources: 500px and Flickr AADB here, locked AVT175 exclusively Pixabay; speaker/author/crop/known pretraining independence not claimed.'}
    save_json(attestation, receipt)
    print(receipt['manifest_sha256'], counts, by_domain, flush=True)


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('private_experiment', type=Path)
    parsed = args.parse_args()
    os.umask(0o077)
    root = root_path(parsed.private_experiment)
    with (root / 'data/.avt-admission.lock').open('a') as guard:
        fcntl.flock(guard.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        build(root)


if __name__ == '__main__':
    main()
