"""Locked experiment invariants; contains no blind-corpus configuration."""
from __future__ import annotations

from collections import Counter
from decimal import Decimal
from hashlib import file_digest
import json
from pathlib import Path
import socket
import time

SEED = 43537
SIDE = 252
PAD = (123, 117, 104)
MEAN = (0.48145466, 0.4578275, 0.40821073)
STD = (0.26862954, 0.26130258, 0.27577711)
POS_COUNTS = (8185, 2531, 421, 1507, 12353)
NEG_COUNTS = (8186, 2531, 421, 1507, 12355)


def require_niu(root: Path) -> Path:
    allowed = Path.home() / 'Work' / 'KannmuCulling' / 'aesthetic-minimal'
    if socket.gethostname() != 'NiuLab-Zero' or root.resolve(strict=True) != allowed.resolve(strict=True):
        raise RuntimeError('Run only in the private NiuLab-Zero minimal experiment')
    root = root.resolve(strict=True)
    if root.stat().st_mode & 0o077:
        raise RuntimeError('Privacy mode 0700 required')
    return root


def sha256(path: Path) -> str:
    with path.open('rb') as f:
        return file_digest(f, 'sha256').hexdigest()


def put_json(path: Path, payload) -> None:
    tmp = path.with_suffix(path.suffix + '.tmp')
    tmp.write_text(json.dumps(payload, indent=2, allow_nan=False, ensure_ascii=False) + '\n', encoding='utf-8')
    tmp.replace(path)


def utc() -> str:
    return time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())


def verified_resize_lock(root: Path) -> dict:
    path = root / 'preflight/resize_parity_lock.json'
    lock = json.loads(path.read_text(encoding='utf-8'))
    if (lock['side'] != SIDE or tuple(lock['padding_rgb']) != PAD
            or lock['python_resampling'] not in {'BILINEAR', 'BICUBIC', 'LANCZOS', 'BOX'}
            or lock['canvas_quality'] not in {'medium', 'high'}):
        raise ValueError('The resize probe has not locked the expected format')
    return lock


def zero_approximation() -> dict:
    exact = [Decimal(str(x)) * 255 for x in MEAN]
    result = [(p / 255. - m) / s for p, m, s in zip(PAD, MEAN, STD)]
    closest = tuple(round(x) for x in exact)
    if closest != PAD or max(map(abs, result)) > 0.005:
        raise ValueError('Fixed letterbox is not the nearest admissible uint8 approximation')
    return {'padding_rgb': PAD, 'nearest_uint8': closest, 'z_analytic': result, 'max_abs_limit': 0.005}


def train_rows(root: Path) -> tuple[list[dict], str]:
    """Only the fully audited train split can enter training and nonblind verification."""
    path = root / 'manifests/manifest_train.jsonl'
    audit = json.loads((root / 'manifests/dataset_audit.json').read_text(encoding='utf-8'))
    checksum = sha256(path)
    # The separately isolated loader is responsible for both byte verification and blind SHA-only exclusion.
    if audit['manifest_train_sha256'] != checksum or audit['blind_sha256_intersections'] != {'avt': 0, 'commons_test': 0, 'koniq10k': 0}:
        raise ValueError('Missing or inconsistent full training data attestation')
    with path.open(encoding='utf-8') as f:
        rows = [json.loads(line) for line in f]
    if len(rows) != 49_997 or len({r['id'] for r in rows}) != len(rows):
        raise ValueError('Wrong number of unique official training IDs')
    counts = Counter((r['domain'], r['label'], r['bucket']) for r in rows)
    expected = {(name, label, b): n for name, label, sizes in [('unsplash-lite', 1, POS_COUNTS), ('coco-casual', 0, NEG_COUNTS)]
                for b, n in enumerate(sizes)}
    if dict(counts) != expected or len({r['group'] for r in rows if r['label'] == 1}) != 8555:
        raise ValueError('Unexpected label, domain, photographer inventory or bucket counts')
    return rows, checksum
