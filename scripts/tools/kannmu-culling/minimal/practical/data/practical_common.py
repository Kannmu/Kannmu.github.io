"""Private Niu-Lab supervision artifact helpers (no holdout or model imports)."""
from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import socket
import tempfile


PRACTICAL = Path('Work/KannmuCulling/aesthetic-minimal/practical')
WORK = Path('Work/KannmuCulling')
AVT = Path('Temp/kannmu-culling-aesthetic-20261207/data/avt')
OLD = WORK / 'aesthetic-minimal'
BLIND_COUNTS = dict(avt=175, commons_test=69, koniq10k=10_073)
ZERO = dict.fromkeys(BLIND_COUNTS, 0)


def private(path: Path) -> Path:
    path.mkdir(mode=0o700, exist_ok=True)
    if path.resolve(strict=True) != path or not path.is_dir() or path.stat().st_mode & 0o077:
        raise ValueError(f'not an owner-only private directory: {path}')
    return path


def root_path(path: Path) -> Path:
    expected = Path.home().resolve(strict=True) / PRACTICAL
    if socket.gethostname() != 'NiuLab-Zero' or path.resolve(strict=True) != expected:
        raise ValueError('supervision artifacts are NiuLab-Zero practical only')
    return private(expected)


def ordinary(path: Path) -> Path:
    if path.resolve(strict=True) != path or not path.is_file():
        raise ValueError(f'not a canonical ordinary file: {path}')
    return path


def digest(path: Path) -> str:
    with ordinary(path).open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def pin(path: Path, sha: str) -> bytes:
    raw = ordinary(path).read_bytes()
    if hashlib.sha256(raw).hexdigest() != sha:
        raise ValueError(f'provenance changed: {path}')
    return raw


def jsonl_from_bytes(raw: bytes) -> list[dict]:
    rows = [json.loads(line) for line in raw.decode('utf-8-sig').splitlines() if line.strip()]
    if not rows or any(not isinstance(row, dict) for row in rows):
        raise ValueError('empty or invalid JSONL')
    return rows


def jsonl(path: Path) -> list[dict]:
    return jsonl_from_bytes(ordinary(path).read_bytes())


def canonical(obj) -> bytes:
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode('utf-8')


def save(path: Path, payload: bytes) -> None:
    if path.exists():
        if ordinary(path).read_bytes() != payload:
            raise FileExistsError(f'not overwriting different result: {path}')
        return
    if path.is_symlink():
        raise ValueError('refusing symlink output')
    with tempfile.NamedTemporaryFile(dir=path.parent, prefix='.' + path.name + '.', delete=False) as handle:
        tmp = Path(handle.name)
        try:
            handle.write(payload)
            handle.flush()
            os.fsync(handle.fileno())
            os.link(tmp, path)  # Atomic no-clobber publication.
        finally:
            tmp.unlink(missing_ok=True)
    directory = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        os.fsync(directory)
    finally:
        os.close(directory)


def save_json(path, payload):
    save(path, json.dumps(payload, indent=2, sort_keys=True, ensure_ascii=False, allow_nan=False).encode('utf-8') + b'\n')


def save_jsonl(path, payload):
    save(path, b''.join(canonical(row) + b'\n' for row in payload))


def utc():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')
