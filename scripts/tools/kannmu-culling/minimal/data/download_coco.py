#!/usr/bin/env python3
"""Resume the official COCO train2017 ZIP in a private Niu-Lab data directory."""
from __future__ import annotations

import argparse
import concurrent.futures
import fcntl
import hashlib
import http.client
import json
import os
import re
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path


URL = 'http://images.cocodataset.org/zips/train2017.zip'
ZIP_BYTES = 19_336_861_798
ZIP_ETAG = '62ff7d7fbcc7e0c0604cbb0f9047ce77-2306'
CHUNK = 8 * 1024 * 1024
EXPECTED_PHOTOS = 118_287


class SourceMismatch(RuntimeError):
    """The download is not the pinned upstream ZIP representation."""


def head() -> None:
    request = urllib.request.Request(URL, method='HEAD')
    with urllib.request.urlopen(request, timeout=30) as reply:
        if (reply.geturl() != URL or reply.status != 200
                or int(reply.headers.get('Content-Length', -1)) != ZIP_BYTES
                or reply.headers.get('ETag') != f'"{ZIP_ETAG}"'
                or reply.headers.get('Accept-Ranges', '').lower() != 'bytes'):
            raise SourceMismatch('official COCO ZIP identity or range support has changed')


def pull(index: int, fd: int) -> tuple[int, str]:
    first = index * CHUNK
    last = min(first + CHUNK, ZIP_BYTES) - 1
    headers = {'If-Match': f'"{ZIP_ETAG}"', 'Range': f'bytes={first}-{last}'}
    for attempt in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(URL, headers=headers), timeout=80) as reply:
                expected = f'bytes {first}-{last}/{ZIP_BYTES}'
                if (reply.geturl() != URL or reply.status != 206
                        or reply.headers.get('ETag') != f'"{ZIP_ETAG}"'
                        or reply.headers.get('Content-Range') != expected):
                    raise SourceMismatch(f'mismatched range response for chunk {index}')
                data = reply.read(last - first + 2)
                if len(data) != last - first + 1:
                    raise EOFError(f'incomplete chunk {index}')
            view = memoryview(data)
            n = 0
            while n < len(view):
                wrote = os.pwrite(fd, view[n:], first + n)
                if wrote <= 0:
                    raise IOError(f'cannot write chunk {index}')
                n += wrote
            return index, hashlib.sha256(data).hexdigest()
        except urllib.error.HTTPError as error:
            if error.code not in (408, 429, 500, 502, 503, 504) or attempt == 4:
                raise
        except (urllib.error.URLError, http.client.IncompleteRead, TimeoutError, ConnectionError, EOFError):
            if attempt == 4:
                raise
        time.sleep(2 ** attempt)
    raise AssertionError('unreachable')


def verify_zip(path: Path) -> None:
    if path.stat().st_size != ZIP_BYTES:
        raise ValueError(f'wrong official archive size: {path}')
    with zipfile.ZipFile(path) as archive:
        names = archive.namelist()
        files = [name for name in names if re.fullmatch(r'train2017/\d{12}\.jpg', name)]
        if set(names) - set(files) - {'train2017/'} or len(files) != EXPECTED_PHOTOS or len(set(files)) != len(files):
            raise ValueError('unexpected COCO archive entries')


def write_meta(path: Path, record: dict) -> None:
    temp = path.with_suffix('.json.tmp')
    with temp.open('w', encoding='utf-8') as file:
        json.dump(record, file, indent=2)
        file.write('\n')
        file.flush()
        os.fsync(file.fileno())
    temp.replace(path)


def download(root: Path, workers: int = 8) -> Path:
    """Only a complete pinned ZIP is returned; failed chunks stay resumable."""
    if not 1 <= workers <= 12:
        raise ValueError('workers must be between 1 and 12')
    if not root.is_dir() or root.stat().st_mode & 0o077:
        raise ValueError('provide a pre-existing, private (chmod 700) Niu-Lab directory')
    dest = root / 'train2017.zip'
    part = root / 'train2017.zip.partial'
    ledger = root / 'train2017.ranges.jsonl'
    metadata = root / 'train2017.source.json'
    total = (ZIP_BYTES + CHUNK - 1) // CHUNK
    with (root / '.train2017.lock').open('a') as lock:
        fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        if dest.exists():
            verify_zip(dest)
            if not metadata.is_file():
                raise ValueError('existing download has no provenance; do not overwrite it')
            info = json.loads(metadata.read_text(encoding='utf-8'))
            with dest.open('rb') as file:
                digest = hashlib.file_digest(file, 'sha256').hexdigest()
            if info != {'source': URL, 'etag': ZIP_ETAG, 'bytes': ZIP_BYTES, 'sha256': digest}:
                raise ValueError('completed COCO ZIP digest or recorded identity changed')
            return dest
        head()
        fd = os.open(part, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
        with os.fdopen(fd, 'r+b') as data:
            fd = data.fileno()
            if os.fstat(fd).st_size not in (0, ZIP_BYTES):
                raise ValueError('unexpected partial COCO archive size')
            os.ftruncate(fd, ZIP_BYTES)
            known = {}
            if ledger.exists():
                with ledger.open('r', encoding='utf-8') as file:
                    for ln in file:
                        if not ln.endswith('\n'):
                            # An interrupted ledger append is not a trusted chunk.
                            break
                        index, digest = json.loads(ln)
                        if type(index) is not int or not 0 <= index < total or not re.fullmatch('[a-f0-9]{64}', digest):
                            raise ValueError('malformed resumable archive ledger')
                        known[index] = digest
            complete = set()
            for i, digest in known.items():
                offset = i * CHUNK
                raw = os.pread(fd, min(CHUNK, ZIP_BYTES - offset), offset)
                if hashlib.sha256(raw).hexdigest() == digest:
                    complete.add(i)
            # Replace the ledger to drop interrupted and incomplete records before resuming.
            ledger_tmp = ledger.with_suffix('.tmp')
            ledger_tmp.write_text(''.join(f'{json.dumps([i, known[i]])}\n' for i in sorted(complete)), encoding='utf-8')
            ledger_tmp.replace(ledger)
            print(f'COCO ZIP resume: {len(complete)}/{total} chunks validated', flush=True)
            pending = [i for i in range(total) if i not in complete]
            with ledger.open('a', encoding='utf-8', buffering=1) as journal:
                with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
                    # Bound queued work so a source error cannot leave thousands of queued requests.
                    for first in range(0, len(pending), workers * 6):
                        tasks = [pool.submit(pull, i, fd) for i in pending[first:first + workers * 6]]
                        try:
                            previous = len(complete)
                            for task in concurrent.futures.as_completed(tasks):
                                i, digest = task.result()
                                journal.write(json.dumps([i, digest]) + '\n')
                                complete.add(i)
                            os.fsync(fd)
                            os.fsync(journal.fileno())
                            print(f'COCO ZIP {len(complete)}/{total} chunks ({len(complete) - previous} new)', flush=True)
                        except BaseException:
                            for task in tasks:
                                task.cancel()
                            raise
            if len(complete) != total:
                raise AssertionError('incomplete COCO ZIP')
        verify_zip(part)
        with part.open('rb') as file:
            digest = hashlib.file_digest(file, 'sha256').hexdigest()
        write_meta(metadata, {'source': URL, 'etag': ZIP_ETAG, 'bytes': ZIP_BYTES, 'sha256': digest})
        part.replace(dest)
        ledger.unlink()
        print(f'COCO ZIP complete: {digest}', flush=True)
        return dest


if __name__ == '__main__':
    os.umask(0o077)
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('private_data', type=Path)
    cli.add_argument('--workers', type=int, default=8)
    args = cli.parse_args()
    download(args.private_data.resolve(strict=True), args.workers)
