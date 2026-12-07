#!/usr/bin/env python3
"""Merge approved AVT human appeal with genuine CERTH natural-focus training photos."""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
import fcntl
import hashlib
from io import BytesIO
import json
import os
from pathlib import Path
import random
import re

from PIL import Image, ImageFile, ImageOps

from certh_acquire import DATASET, ETAG, LENGTH, URL
from freeze_avt import RELEASE_SCHEMA, audit, partition_check
from practical_common import OLD, ZERO, digest, jsonl, ordinary, pin, private, root_path, save_json, save_jsonl, utc

SEED = 43537
UNLABELED_PIN = '4cf80b592c1af8824e4919e089f410bfea13148949eee531e0e62f2defb8c6c7'
ARCHIVE_NAME = re.compile(r'CERTH_ImageBlurDataset/TrainingSet/(Naturally-Blurred|Undistorted)/[^/]+\.[Jj][Pp][Gg]')


def name(text):
    out = re.sub(r'[\W_]+', '', str(text or '').casefold())
    return out if len(out) >= 3 and out not in ('unknown', 'none', '000', 'nil') else ''


def image_info(row):
    raw = pin(Path(row['path']), row['sha256'])
    if ImageFile.LOAD_TRUNCATED_IMAGES:
        raise ValueError('full JPEG decode must reject truncation')
    with Image.open(BytesIO(raw), formats=['JPEG']) as opened:
        opened.load()
        original = opened.getexif()
        nested = original.get_ifd(0x8769)
        artist = name(original.get(315))
        owner = name(nested.get(42032))
        serial = name(nested.get(42033))
        make, model = name(original.get(271)), name(original.get(272))
        corrected = ImageOps.exif_transpose(opened)
        gray = corrected.convert('L')
        w, h = gray.size
        x = tuple(gray.resize((9, 8), Image.Resampling.LANCZOS).get_flattened_data())
        y = tuple(gray.resize((8, 9), Image.Resampling.LANCZOS).get_flattened_data())
    horizontal = sum((x[9*r+c] > x[9*r+c+1]) << (8*r+c) for r in range(8) for c in range(8))
    vertical = sum((y[8*r+c] > y[8*(r+1)+c]) << (8*r+c) for r in range(8) for c in range(8))
    cameras = set()
    if owner or artist:
        cameras.update('author:' + a for a in (owner, artist) if a)
    if serial:
        cameras.add('camera-serial:' + make + ':' + model + ':' + serial)
    if make and model:
        cameras.add('camera-model:' + make + ':' + model)
    return {'size': (w,h), 'hash': (horizontal, vertical), 'camera_owners': cameras}


def near(a, b):
    return (a[0]^b[0]).bit_count() <= 6 and (a[1]^b[1]).bit_count() <= 6


class Groups:
    def __init__(self, names):
        self.parent = {k:k for k in names}

    def get(self, k):
        p = self.parent[k]
        if p != k:
            self.parent[k] = self.get(p)
        return self.parent[k]

    def link(self, a, b):
        x,y = sorted((self.get(a), self.get(b)))
        self.parent[y] = x


def split_certh(rows, img_info, avt, avt_info):
    ids = {x['id'] for x in rows}
    groups = Groups(ids)
    owner_map = {}
    exact, near_links = 0, 0
    for i, a in enumerate(rows):
        aid = a['id']
        for strength in sorted(img_info[aid]['camera_owners']):
            prev = owner_map.setdefault(strength, aid)
            groups.link(prev, aid)
        for b in rows[:i]:
            bid = b['id']
            if a['sha256'] == b['sha256']:
                if a['target'] != b['target']:
                    raise ValueError('CERTH official real categories conflict for identical encoded photo')
                groups.link(aid, bid)
                exact += 1
            elif near(img_info[aid]['hash'], img_info[bid]['hash']):
                groups.link(aid, bid)
                near_links += 1
    members = defaultdict(list)
    for r in rows:
        members[groups.get(r['id'])].append(r)
    hints = defaultdict(set)
    cross_links = 0
    for r in rows:
        ri = img_info[r['id']]
        for other in avt:
            oi = avt_info[other['id']]
            if (r['sha256'] == other['sha256'] or near(ri['hash'], oi['hash']) or
                    {k for k in ri['camera_owners'] & oi['camera_owners'] if not k.startswith('camera-model:')}):
                hints[groups.get(r['id'])].add(other['split'])
                cross_links += 1
    if any(len(sides) != 1 for sides in hints.values()):
        raise ValueError('CERTH content component matches both frozen AVT partitions')
    pinned = {k: next(iter(v)) for k,v in hints.items()}
    unassigned = sorted(members.keys() - pinned.keys())
    if len(unassigned) < 2:
        raise ValueError('cannot produce two independently separated CERTH groups')
    totals = Counter(r['target'] for r in rows)
    want = {y:round(n/5) for y,n in totals.items()}
    protected_dev = {k for k,v in pinned.items() if v == 'dev'}
    best = None
    # Partition stratification only uses already permitted publisher TRAIN categories, never scores/pixels from blind.
    for trial in range(1024):
        rng = random.Random(SEED + trial)
        order = list(unassigned)
        rng.shuffle(order)
        chosen = set(protected_dev)
        counts = Counter(r['target'] for g in chosen for r in members[g])
        for key in order:
            additions = Counter(r['target'] for r in members[key])
            cost = lambda x: sum(((x[y] - want[y])/totals[y])**2 for y in (0,1))
            new = counts + additions
            if cost(new) < cost(counts):
                chosen.add(key)
                counts = new
        if min(counts.get(0,0), counts.get(1,0)) < 10 or min(totals[y]-counts[y] for y in (0,1)) < 10:
            continue
        candidate = (cost(counts), tuple(sorted(chosen)))
        if best is None or candidate < best:
            best = candidate
    if best is None:
        raise ValueError('no deterministic component-disjoint, both-class CERTH dev split available')
    held = set(best[1])
    out = []
    for r in rows:
        key = groups.get(r['id'])
        pinned_group_label = 'certh-group:' + key.split(':',1)[1]
        out.append({k:r[k] for k in ('id','domain','path','sha256','target')} | {
                    'group':pinned_group_label, 'axis':'quality', 'split':'dev' if key in held else 'train'})
    audit_log = {'seed': SEED, 'grouping': 'same EXIF camera make/model, stable photographer/owner/serial or candidate two-direction 64-bit dHash within ≤6 each; no alias or drastic crop guarantee',
                 'candidate_camera_or_author_metadata_images': sum(bool(i['camera_owners']) for i in img_info.values()),
                 'candidate_camera_or_author_identity_keys': len(owner_map), 'exact_internal_links': exact, 'near_links': near_links,
                 'cross_avt_candidate_links': cross_links, 'certh_groups_pinned_to_avt_split': len(pinned),
                 'component_count':len(members), 'largest_component':max(map(len,members.values())),
                 'by_quality_class': {s:{'real_blur_0':sum(r['split']==s and r['target']==0 for r in out),
                                          'undistorted_1':sum(r['split']==s and r['target']==1 for r in out)} for s in ('train','dev')},
                 'group_counts': dict(train=len(members)-len(held), dev=len(held)),
                 'notes':'Author-provided real camera categorical blur labels, not individual MOS or verified same-scene human pair preferences.'}
    return out, audit_log


def run(root, avt_only=False):
    data = private(root / 'data')
    checks = private(data / 'supervised-admission')
    src = data / 'sources/certh-natural'
    manifest, receipt_path = data / 'supervised.jsonl', data / 'supervised_audit.json'
    avt_manifest = data / 'avt_supervised.jsonl'
    arv = data / 'avt_supervised_audit.json'
    allow = json.loads(ordinary(arv).read_bytes())
    if (allow['status'] != 'ADMITTED' or allow['manifest_sha256'] != digest(avt_manifest)
            or allow['blind_intersections'] != ZERO or allow['opaque_source_id_intersections'] != ZERO):
        raise ValueError('missing or inconsistent frozen AVT admissions')
    if receipt_path.exists():
        old = json.loads(ordinary(receipt_path).read_bytes())
        if not (old['manifest_sha256'] == digest(manifest) and old['status'] == 'ADMITTED'
                and old['blind_intersections'] == ZERO and old['opaque_source_id_intersections'] == ZERO):
            raise ValueError('existing manifest and independent audit are disconnected')
        print('Reused admitted supervision', old['manifest_sha256'], old['counts'], flush=True)
        return
    avt = jsonl(avt_manifest)
    if avt_only:
        certh, certh_audit, accepted = [], None, []
    else:
        raw_path = src / 'official_source_records.jsonl'
        source = jsonl(raw_path)
        if not all(ARCHIVE_NAME.fullmatch(r['archive_member']) and r['domain']=='certh-natural'
                   and r['target'] == int('/Undistorted/' in r['archive_member'])
                   and r['id'] == 'certh-natural:' + hashlib.sha256(r['archive_member'].encode('utf-8')).hexdigest()
                   for r in source):
            raise ValueError('ineligible member class or origin')
        if Counter(r['target'] for r in source) != {0:220,1:630}:
            raise ValueError('wrong official CERTH real set')
        download = json.loads(ordinary(src / 'download_plan.json').read_bytes())
        if (download['url'],download['etag'],download['archive_bytes']) != (URL,ETAG,LENGTH):
            raise ValueError('missing original verified publisher transport')
        accepted = source
    before, initial = audit(root, checks, avt + accepted, 'full-before-pixel-decode', True)
    if not avt_only:
        image_meta = {r['id']:image_info(r) for r in accepted}
        avt_meta = {r['id']:image_info(r) for r in avt}
        certh, grouping = split_certh(accepted, image_meta, avt, avt_meta)
        certh_audit = {'publisher': DATASET, 'source_archive': URL, 'etag': ETAG, 'publisher_archive_bytes': LENGTH,
                       'selected_ranges_footprint_bytes': download['selected_footprint_bytes'],
                       'source_membership_sha256': digest(raw_path), 'publisher_readme_sha256': digest(src/'README.from-publisher.txt'),
                       'admitted_card': {'undistorted':630,'naturally_blurred':220}, 'ineligible': download['ignored'],
                       'split_audit':grouping,
                       'license': 'Image copyright remains with individual ITI photographers; distributed for scientific benchmarking and evaluation, with an explicit training subset. Only private research training and testing; do not redistribute images/labels or deploy publicly.'}
    together = sorted(avt+certh, key=lambda r:(r['split']!='train',r['domain'],r['id']))
    by_domain, count = partition_check(together)
    before_ids = {r['id'] for r in together}
    if len(before_ids) != len(together):
        raise ValueError('duplicate ids in composite supervision')
    after, checked = audit(root, checks, together, 'full-after-admitted-files')
    if initial['reference_membership'] != checked['reference_membership']:
        raise ValueError('blind reference membership changed while assembling known supervision')
    unsup_path = Path.home() / OLD / 'manifests/manifest_train.jsonl'
    unsup = {r['sha256'] for r in jsonl_from_bytes_fast(pin(unsup_path,UNLABELED_PIN))}
    unlabeled_overlap = {s:len({r['sha256'] for r in together if r['split']==s}&unsup) for s in ('train','dev')}
    if unlabeled_overlap['dev']:
        raise ValueError('existing unlabeled fitting corpus shares exact DEV content; safeguard and notify trainer')
    save_jsonl(manifest,together)
    result = {'schema':RELEASE_SCHEMA, 'status':'ADMITTED','manifest_sha256':digest(manifest), 'created_utc':utc(),
               'counts':count, 'by_domain':by_domain, 'by_axis':{axis:{s:sum(r['split']==s and r['axis']==axis for r in together) for s in ('train','dev')}
                                                               for axis in sorted({r['axis'] for r in together})},
               'blind_intersections':checked['blind_intersections'], 'opaque_source_id_intersections':checked['opaque_source_id_intersections'],
               'blind_reference_membership':checked['reference_membership'],
               'independent_predecode_audit_sha256':digest(before), 'independent_postcopy_audit_sha256':digest(after),
               'independent_predecode_audit':str(before.relative_to(root)), 'independent_postcopy_audit':str(after.relative_to(root)),
               'train_dev':{'exact_id_sha_and_group_intersections':0, 'unlabeled_fit_manifest_sha256':UNLABELED_PIN,
                            'same_encoded_bytes_in_previously_admitted_unlabeled_pool':unlabeled_overlap,
                            'near_match_screening':'Exactly two-direction candidate decoded dHash and EXIF known IDs; no blind pixels were decoded.'},
               'provenance':{'avt_admission_sha256':digest(arv), 'avt_supervised_manifest_sha256':digest(avt_manifest),
                             'avt_population_caveat':allow['relationship_to_blind_avt'], 'certh_natural_training':certh_audit,
                             'excluded':['All Commons R2 383: earlier sealed reference test even though reused later as train/dev.',
                                         'Commons69, AVT175, KonIQ10073 remain frozen.',
                                         'AVT-own 136 and MMP-2k 2,000 are prior held-out probes and untouched.',
                                         'AADB full author Drive, CID2013 publisher archive and BID institutional host not network-accessible from Niu; no mirrors.']}}
    save_json(receipt_path,result)
    print(result['manifest_sha256'],count,by_domain,flush=True)


def jsonl_from_bytes_fast(raw):
    return (json.loads(row) for row in raw.splitlines() if row.strip())


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('private_experiment',type=Path)
    p.add_argument('--avt-only', action='store_true', help='Deliberate exact AVT-only fallback, when optional real quality definitively unavailable')
    cfg = p.parse_args()
    os.umask(0o077)
    root = root_path(cfg.private_experiment)
    with (root/'data/.supervised-freeze.lock').open('a') as lock:
        fcntl.flock(lock.fileno(),fcntl.LOCK_EX|fcntl.LOCK_NB)
        run(root, cfg.avt_only)


if __name__ == '__main__':
    main()
