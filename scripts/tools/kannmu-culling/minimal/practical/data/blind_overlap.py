#!/usr/bin/env python3
"""Independent quarantine boundary: encoded SHA-256 and opaque IDs only. No image or label decoder."""
from __future__ import annotations

import argparse
import collections
import json
import os
from pathlib import Path
import re
import sys

from practical_common import AVT, BLIND_COUNTS, OLD, ZERO, digest, jsonl, pin, root_path, save_json

SHA = re.compile(r'[0-9a-f]{64}')
SCANNER_COMMON = '8c7c9617244e41b22b9e453fb0dad7e5f3931ccfeab0c032245f425a25dbbfc6'
SCANNER = '62f42f89794ae02323ed4ae754a90eb82bfa637bd2266c9622b3026bf13c556c'
PRIOR_AUDIT = '85599a666736994afbe1e6db8ce0b3a6b8b2f4a01c2b92838f5bb31ace91dc34'
DOMAINS = {'avt-500px_cc0', 'avt-aadb', 'certh-natural'}


def bind_blind(home: Path):
    previous_code = home / OLD / 'code/data'
    pin(previous_code / 'common.py', SCANNER_COMMON)
    pin(previous_code / 'sha_overlap.py', SCANNER)
    sys.path.insert(0, str(previous_code))
    from sha_overlap import freeze_references, cohort_sha

    refs = freeze_references(home)
    baseline = json.loads(pin(home / OLD / 'manifests/dataset_audit.json', PRIOR_AUDIT))
    receipts = {name: {'files': len(rows), 'image_membership_sha256': cohort_sha(rows)} for name, rows in refs.items()}
    if receipts != baseline['blind_sha_only_receipt'] or {k: v['files'] for k, v in receipts.items()} != BLIND_COUNTS:
        raise ValueError('blind cohort hash membership changed; refuse all supervision')
    return refs, receipts


def reference_aliases(key, members):
    if key == 'avt':
        if any(not re.fullmatch(r'avt-pixabay_first50k:[1-9][0-9]*', iid) for iid, _ in members):
            raise ValueError('unexpected opaque AVT identity namespace')
        return {'pixabay:' + iid.split(':', 1)[1] for iid, _ in members}
    if key == 'koniq10k':
        if any(not re.fullmatch(r'[1-9][0-9]*', iid) for iid, _ in members):
            raise ValueError('unexpected opaque KonIQ identity namespace')
        return {'flickr:' + iid for iid, _ in members}
    if key != 'commons_test' or any(not re.fullmatch(r'commons:[1-9][0-9]*', iid) for iid, _ in members):
        raise ValueError('unexpected opaque Commons identity namespace')
    return {iid for iid, _ in members}


def candidate_alias(row):
    ident, domain = row['id'], row['domain']
    if domain not in DOMAINS or not isinstance(ident, str) or not ident.startswith(domain + ':'):
        raise ValueError('candidate source domain must be admitted explicitly')
    ident = ident.split(':', 1)[1]
    if domain.startswith('avt-'):
        if not re.fullmatch(r'[1-9][0-9]*', ident):
            raise ValueError('bad AVT opaque id')
        return ('flickr' if domain == 'avt-aadb' else '500px') + ':' + ident
    if not SHA.fullmatch(ident):
        raise ValueError('bad CERTH member-key fingerprint')
    return 'certh-member:' + ident


def admissible_path(home: Path, root: Path, row):
    path = Path(row['path'])
    if not path.is_absolute():
        raise ValueError('candidate path is not absolute')
    source = {'avt-500px_cc0': home / AVT / 'staging/500px_cc0', 'avt-aadb': home / AVT / 'staging/aadb',
              'certh-natural': root / 'data/sources/certh-natural/train-encoded'}[row['domain']]
    store = root / 'data/images' / ('avt' if row['domain'].startswith('avt-') else 'certh-natural')
    if path.parent not in (source, store) or path.suffix.casefold() not in ('.jpg', '.jpeg', '.png', '.tif', '.tiff', '.bmp'):
        raise ValueError('candidate is not under an explicit nonblind image membership')
    return path


def audit(root: Path, projection: Path, out: Path, *, predecode: bool):
    if not projection.resolve(strict=True).is_relative_to(root / 'data') or not out.resolve().is_relative_to(root / 'data'):
        raise ValueError('overlap receipt and projection must remain under practical/data')
    source_pin = digest(projection)
    rows = jsonl(projection)
    home = Path.home().resolve(strict=True)
    seen = set()
    hashes, aliases = set(), set()
    for r in rows:
        if set(r) != {'id', 'domain', 'path', 'sha256'} or not SHA.fullmatch(r['sha256']) or r['id'] in seen:
            raise ValueError('require unique candidate identities and label-free projection with exact fields')
        known = candidate_alias(r)
        f = admissible_path(home, root, r)
        if digest(f) != r['sha256']:
            raise ValueError('candidate encoded file differs from source projection')
        seen.add(r['id']); hashes.add(r['sha256']); aliases.add(known)
    refs, receipts = bind_blind(home)
    if source_pin != digest(projection):
        raise ValueError('candidate projection changed during audit')
    sha_overlap = {k: len(hashes.intersection(sha for _, sha in members)) for k, members in refs.items()}
    id_overlap = {k: len(aliases.intersection(reference_aliases(k, members))) for k, members in refs.items()}
    passed = sha_overlap == id_overlap == ZERO
    source = {'schema': 'culling-practical-opaque-audit/1', 'status': 'PASS' if passed else 'FAILED_CLOSED',
              'predecode': predecode, 'projection_sha256': source_pin, 'candidate_count': len(rows),
              'candidate_by_domain': dict(collections.Counter(r['domain'] for r in rows)),
              'candidate_distinct_sha256': len(hashes), 'candidate_bytes_rehashed': True,
              'blind_intersections': sha_overlap, 'opaque_source_id_intersections': id_overlap,
              'reference_membership': receipts, 'prior_sha_audit_pin': PRIOR_AUDIT,
              'blind_access': 'locked membership strings and encoded file sha256 only; no pixel decode, label values, model, or predictions'}
    save_json(out, source)
    print(source['status'], sha_overlap, id_overlap, flush=True)
    if not passed:
        raise ValueError('collision or source identity overlap: no usable supervision will be emitted')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('private_experiment', type=Path)
    parser.add_argument('projection', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--predecode', action='store_true')
    order = parser.parse_args()
    os.umask(0o077)
    audit(root_path(order.private_experiment), order.projection, order.output, predecode=order.predecode)


if __name__ == '__main__':
    main()
