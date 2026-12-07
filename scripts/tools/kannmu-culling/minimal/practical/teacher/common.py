"""Private Niu-Lab teacher I/O; no blind paths, labels, or predictions."""
from __future__ import annotations

from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
import re
import socket
import tempfile
import os
import time

SEED = 43537
SIGLIP = 'vit_so400m_patch14_siglip_384.webli'
SIGLIP_REV = 'b6a8abdb7fbca2e68e04e5aa9f814b136e7d6e49'
SIGLIP_SHA = '42e6d54c710ddae75a1cd23ad5c8fdbf8fe747ae7fd233be30999ac9ef9af490'
SIGLIP_BYTES = 1_712_935_120
SIDE = 384
PADDING = (128, 128, 128)
SOURCES = ('unsplash-lite', 'coco-casual')
QUOTA_PER_SOURCE = 4_000
RESERVE_PER_SOURCE = 200
SHA = re.compile(r'[0-9a-f]{64}\Z')


def need(condition, reason):
    if not condition:
        raise ValueError(reason)


def private(root: Path) -> Path:
    expected = Path.home() / 'Work/KannmuCulling/aesthetic-minimal/practical'
    need(socket.gethostname() == 'NiuLab-Zero' and root.resolve(strict=True) == expected,
         'Run only under the NiuLab-Zero practical experiment')
    need(root == expected and root.stat().st_mode & 0o077 == 0 and root.parent.stat().st_mode & 0o077 == 0,
         'Use the canonical owner-only practical experiment path')
    return root


def local_file(path: Path) -> Path:
    need(path.is_absolute() and path.resolve(strict=True) == path and path.is_file(), f'Unexpected file path: {path.name}')
    return path


def sha256(path):
    with Path(path).open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'), allow_nan=False).encode('UTF-8')


def bytes_sha(value):
    return hashlib.sha256(value).hexdigest()


def text_sha(value):
    return bytes_sha(canonical(value))


def load_json(path):
    return json.loads(local_file(path).read_text(encoding='UTF-8'))


def read_rows(path):
    with local_file(path).open(encoding='UTF-8-sig') as file:
        return [json.loads(s) for s in file if s.strip()]


def write_atomic(path, write):
    with tempfile.NamedTemporaryFile(mode='w+b', prefix=path.name + '.', suffix='.part',
                                     dir=path.parent, delete=False) as handle:
        scratch = Path(handle.name)
        try:
            write(handle)
            handle.flush()
            os.fsync(handle.fileno())
            scratch.replace(path)
        finally:
            if scratch.exists():
                scratch.unlink()


def put_json(path, value):
    write_atomic(path, lambda f: f.write((json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + '\n').encode('UTF-8')))


def put_rows(path, rows):
    def write(output):
        for row in rows:
            output.write(canonical(row) + b'\n')
    write_atomic(path, write)


def timestamp():
    return time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())


def group_quotas(buckets, size):
    denominator = sum(buckets)
    quotients = [divmod(value * size, denominator) for value in buckets]
    counts = [v for v, _ in quotients]
    for i in sorted(range(len(counts)), key=lambda a: (-quotients[a][1], a))[:size - sum(counts)]:
        counts[i] += 1
    return counts


def approved_weight_blob(root):
    # Do not resolve arbitrary artifacts from prior runs. This named sibling safetensors
    # is the immutable official Hub blob, verified by release revision, size and digest.
    source = local_file(root.parent.parent / 'aesthetic-end2end/pretrained' / (SIGLIP + '.safetensors'))
    need(source.stat().st_size == SIGLIP_BYTES and sha256(source) == SIGLIP_SHA,
         'Official SigLIP checkpoint bytes no longer match their release pin')
    return source


def unlabeled(root):
    data = root.parent / 'manifests'
    audit = load_json(data / 'dataset_audit.json')
    manifest_path = data / 'manifest_train.jsonl'
    manifest_hash = sha256(local_file(manifest_path))
    need(audit['phase'] == 'admitted' and audit['seed'] == SEED and audit['manifest_train_sha256'] == manifest_hash
         and audit['blind_sha256_intersections'] == {'avt': 0, 'commons_test': 0, 'koniq10k': 0},
         'Expected the independently admitted phase A train-only corpus (SHA-only overlap receipt)')
    rows = read_rows(manifest_path)
    need(len(rows) == 49_997 and Counter(r['domain'] for r in rows) == {'unsplash-lite': 24_997, 'coco-casual': 25_000},
         'Wrong admitted unlabeled corpus membership')
    bucket_counts = Counter((r['domain'], r['bucket']) for r in rows)
    sizes = [sum(bucket_counts[(d, b)] for d in SOURCES) for b in range(5)]
    final = group_quotas(sizes, QUOTA_PER_SOURCE)
    reserve = group_quotas(sizes, RESERVE_PER_SOURCE)
    ordered = sorted(rows, key=lambda r: (text_sha(('teacher-candidate', SEED, r['id'])), r['id']))
    by_stratum = defaultdict(list)
    seen_sha = set()
    # Drop exact duplicates using a stable seeded order. Do not select by scores or image quality.
    for row in ordered:
        b = row['bucket']
        need(type(b) is int and b in range(5) and SHA.fullmatch(row['sha256']), 'Malformed unlabeled bucket or hash')
        key = row['domain'], b
        pool = by_stratum[key]
        if len(pool) < final[b] + reserve[b] and row['sha256'] not in seen_sha:
            pool.append({k: row[k] for k in ('id', 'path', 'domain', 'group', 'sha256', 'bucket')})
            seen_sha.add(row['sha256'])
    for domain in SOURCES:
        for b in range(5):
            need(len(by_stratum[(domain, b)]) == final[b] + reserve[b], f'No unlabeled quota capacity: {domain}, B{b}')
    selected = [r for d in SOURCES for b in range(5) for r in by_stratum[(d, b)]]
    return selected, {'admitted_manifest_sha256': manifest_hash, 'dataset_audit_sha256': sha256(data / 'dataset_audit.json'),
                      'source_counts': dict((d, sum(r['domain'] == d for r in selected)) for d in SOURCES),
                      'final_quotas_per_source': final, 'reserve_quotas_per_source': reserve,
                      'selection': 'seeded digest order; same five aspect quotas in both sources; duplicate encoded SHA excluded; no label, signal, score or source classification used'}


def locked_supervised(root):
    # The independent AVT admission completes first. The later combined student
    # manifest may also contain technical datasets; do not encode or fit those.
    data = root / 'data'
    path, receipt = data / 'avt_supervised.jsonl', data / 'avt_supervised_audit.json'
    audit = load_json(receipt)
    digest = sha256(local_file(path))
    expected_by_domain = {'avt-500px_cc0': {'train': 110, 'dev': 46}, 'avt-aadb': {'train': 144, 'dev': 33}}
    no_overlap = {'avt': 0, 'commons_test': 0, 'koniq10k': 0}
    need(audit['schema'] == 'culling-practical-supervised-audit/1' and audit['status'] == 'ADMITTED'
         and audit['manifest_sha256'] == digest and audit['blind_intersections'] == no_overlap
         and audit['opaque_source_id_intersections'] == no_overlap
         and audit['counts'] == {'train': 254, 'dev': 79} and audit['by_domain'] == expected_by_domain,
         'Only the independently audited AVT development subsets are admissible')
    expected = {'id', 'domain', 'group', 'path', 'sha256', 'split', 'target', 'axis'}
    directory = data / 'images/avt'
    rows = read_rows(path)
    need(rows and all(set(r) == expected and r['split'] in {'train', 'dev'} and r['axis'] == 'appeal'
            and type(r['target']) in (int, float) and 0 <= r['target'] <= 1 and SHA.fullmatch(r['sha256'])
            and Path(r['path']).parent == directory and Path(r['path']).stem == r['sha256'] for r in rows),
         'Supervised teacher source must be the locked train/dev manifest with bounded appeal targets and admitted image paths')
    count = Counter((r['domain'], r['split']) for r in rows)
    need(dict(count) == {(d, split): n for d, parts in expected_by_domain.items() for split, n in parts.items()}
         and len({r['id'] for r in rows}) == len(rows), 'Unexpected IDs or AVT cohort counts')
    tr = [r for r in rows if r['split'] == 'train']
    dv = [r for r in rows if r['split'] == 'dev']
    for field in ('group', 'sha256'):
        need(not {r[field] for r in tr} & {r[field] for r in dv}, f'Train and development must be disjoint by {field}')
    return rows, {'supervised_manifest_sha256': digest, 'independent_avt_admission_sha256': sha256(receipt),
                  'domain_counts': expected_by_domain, 'blind_sha256_intersections': no_overlap,
                  'blind_opaque_identity_intersections': no_overlap}