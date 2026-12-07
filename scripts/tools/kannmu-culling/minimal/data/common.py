"""Shared, label-independent experiment I/O and exact geometry rules."""
from __future__ import annotations

from collections.abc import Iterable
import hashlib
import json
import os
from pathlib import Path
import re
import socket
import tempfile

SEED = 43537
BINS = ['<0.75', '[0.75,0.92)', '[0.92,1.08]', '(1.08,1.38]', '>1.38']
POSITIVE_BUCKETS = [8185, 2531, 421, 1507, 12353]
NEGATIVE_QUOTAS = [8186, 2531, 421, 1507, 12355]
SHA256 = re.compile(r'[0-9a-f]{64}')


def require_private_root(root: Path) -> Path:
    if socket.gethostname() != 'NiuLab-Zero':
        raise ValueError('data prep must run on NiuLab-Zero')
    root = root.resolve(strict=True)
    expected = Path.home().resolve(strict=True) / 'Work/KannmuCulling/aesthetic-minimal'
    if root != expected:
        raise ValueError('data and work artifacts must stay in the private experiment directory')
    return private_dir(root)


def private_dir(path: Path) -> Path:
    path.mkdir(mode=0o700, exist_ok=True)
    if path.resolve(strict=True) != path or not path.is_dir() or path.stat().st_mode & 0o077:
        raise ValueError(f'not a real, private experiment directory: {path}')
    return path


def local_file(path: Path) -> Path:
    if path.resolve(strict=True) != path or not path.is_file():
        raise ValueError(f'not an ordinary local cache file: {path}')
    return path


def file_sha(path: Path) -> str:
    with local_file(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def assert_sha(path: Path, expected: str) -> str:
    actual = file_sha(path)
    if actual != expected:
        raise ValueError(f'pinned provenance SHA-256 mismatch: {path}')
    return actual


def frozen_bytes(path: Path, expected: str) -> bytes:
    raw = local_file(path).read_bytes()
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f'pinned provenance SHA-256 mismatch: {path}')
    return raw


def atomic_bytes(path: Path, data: bytes) -> None:
    with tempfile.NamedTemporaryFile(dir=path.parent, prefix='.' + path.name + '.', delete=False) as temp:
        temporary = Path(temp.name)
        try:
            temp.write(data)
            temp.flush()
            os.fsync(temp.fileno())
            temporary.replace(path)
        except BaseException:
            temporary.unlink(missing_ok=True)
            raise
    sync_dir(path.parent)


def sync_dir(path: Path) -> None:
    descriptor = os.open(path, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        os.fsync(descriptor)
    finally:
        os.close(descriptor)


def json_file(path: Path, data) -> None:
    atomic_bytes(path, (json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False, sort_keys=True) + '\n').encode())


def jsonl_file(path: Path, data: Iterable[dict]) -> None:
    rows = (json.dumps(row, ensure_ascii=False, separators=(',', ':'), sort_keys=True, allow_nan=False) + '\n'
            for row in data)
    atomic_bytes(path, ''.join(rows).encode())


def train_rows(path: Path) -> list[dict]:
    with local_file(path).open(encoding='UTF-8') as source:
        return [json.loads(line) for line in source]


def bucket(w: int, h: int) -> int:
    if type(w) is not int or type(h) is not int or min(w, h) <= 0:
        raise ValueError('invalid integer image dimensions')
    scaled = 100 * w
    return (0 if scaled < 75*h else 1 if scaled < 92*h else 2 if scaled <= 108*h
            else 3 if scaled <= 138*h else 4)


def counts(rows: Iterable[dict]) -> list[int]:
    out = [0] * len(BINS)
    for row in rows:
        out[row['bucket']] += 1
    return out


def proportional(groups: list[int], total: int) -> list[int]:
    """Integer largest-remainder assignment, equal remainders by ascending bin."""
    if len(groups) != len(BINS) or sum(groups) <= 0 or min(groups) < 0 or total <= 0:
        raise ValueError('invalid quota inputs')
    quotients = [divmod(total * count, sum(groups)) for count in groups]
    result = [q for q, _ in quotients]
    top = sorted(range(len(groups)), key=lambda b: (-quotients[b][1], b))
    for i in top[:total - sum(result)]:
        result[i] += 1
    return result
