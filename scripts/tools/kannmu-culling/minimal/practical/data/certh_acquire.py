#!/usr/bin/env python3
"""Read only the official CERTH ZIP index, or selected signed training member spans."""
from __future__ import annotations

import argparse
import collections
from concurrent.futures import ThreadPoolExecutor, as_completed
import fcntl
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import time
from urllib.request import Request, urlopen
import zipfile

from practical_common import digest, private, root_path, save, save_json

URL = 'https://mklab.iti.gr/files/imageblur/CERTH_ImageBlurDataset.zip'
ETAG = '"efc72157-4fbf4ce258500"'
LENGTH = 4_022_804_823
DATASET = 'https://mklab.iti.gr/results/certh-image-blur-dataset/'


def fetch(start, stop):
    if start < 0 or stop <= start or stop > LENGTH:
        raise ValueError('bad remote archive span')
    headers = {'If-Match': ETAG, 'Accept-Encoding': 'identity', 'Range': f'bytes={start}-{stop-1}'}
    last = None
    for n in range(3):
        try:
            with urlopen(Request(URL, headers=headers), timeout=24) as response:
                expected = f'bytes {start}-{stop-1}/{LENGTH}'
                if (response.geturl() != URL or response.getcode() != 206 or response.headers.get('ETag') != ETAG
                        or response.headers.get('Content-Range') != expected):
                    raise ValueError(f'publisher rejected pinned range {start}–{stop-1}')
                out = response.read(stop - start + 1)
                if len(out) != stop - start:
                    raise EOFError('incomplete CERTH range response')
                return out
        except (OSError, EOFError) as error:
            if getattr(error, 'code', None) in (401, 403, 404, 429):
                raise
            last = error
            if n < 2:
                time.sleep(1 + n)
    raise RuntimeError(f'official transport failed for {start}–{stop-1}') from last


class HTTPArchive(io.RawIOBase):
    def __init__(self):
        self.pos = 0
        self.blocks = {}

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, offset, whence=0):
        pos = (0, self.pos, LENGTH)[whence] + offset
        if not 0 <= pos <= LENGTH:
            raise ValueError('archive seek outside pinned representation')
        self.pos = pos
        return self.pos

    def read(self, n=-1):
        stop = LENGTH if n < 0 else min(self.pos + n, LENGTH)
        size = stop - self.pos
        if size == 0:
            return b''
        if size > 5 * 1024 * 1024:
            raise ValueError('use the isolated range ingress for archive bodies')
        start = self.pos
        for (a, b), cache in self.blocks.items():
            if a <= start and stop <= b:
                self.pos = stop
                return cache[start-a:stop-a]
        value = fetch(start, stop)
        self.blocks[(start, stop)] = value
        self.pos = stop
        return value


def index(root):
    path = private(private(root / 'data/sources') / 'certh-natural')
    with zipfile.ZipFile(HTTPArchive()) as pack:
        names = [entry.filename for entry in pack.infolist() if not entry.is_dir()]
        if len(set(names)) != len(names):
            raise ValueError('duplicate publisher archive files')
        folders = dict(collections.Counter((str(PurePosixPath(n).parent), PurePosixPath(n).suffix.lower()) for n in names))
        data = {'url': URL, 'etag': ETAG, 'size': LENGTH, 'publisher': DATASET, 'mode': 'ZIP central index only',
                'leaf_directories': [{'folder': directory, 'extension': ext, 'count': count} for (directory, ext), count in sorted(folders.items())],
                'small_metadata_names': [x.filename for x in pack.infolist() if x.file_size < 200_000 and not x.is_dir()
                                         and PurePosixPath(x.filename).suffix.casefold() in ('.csv', '.txt', '.xls', '.xlsx', '.pdf')],
                'central_start': pack.start_dir}
    save_json(path / 'archive_index.json', data)
    print(json.dumps(data, ensure_ascii=False), flush=True)


def plan(pack):
    real = {'Naturally-Blurred': 0, 'Undistorted': 1}
    images = []
    offset = {}
    for item in pack.infolist():
        if item.header_offset in offset or item.header_offset >= pack.start_dir:
            raise ValueError('duplicate or invalid ZIP local header location')
        offset[item.header_offset] = item
        f = PurePosixPath(item.filename)
        if not (len(f.parts) == 4 and f.parts[:2] == ('CERTH_ImageBlurDataset', 'TrainingSet')
                and f.parts[2] in real and f.suffix.lower() == '.jpg' and not item.is_dir()):
            continue
        if f.is_absolute() or any(p in ('.', '..') for p in f.parts) or item.flag_bits & 1:
            raise ValueError('training archive member would require unsupported or unsafe extraction')
        images.append((item, real[f.parts[2]]))
    if collections.Counter(y for _, y in images) != {0: 220, 1: 630}:
        raise ValueError('official real-only training subset does not match publisher counts')
    readme = pack.getinfo('CERTH_ImageBlurDataset/README.txt')
    starts = sorted(offset) + [pack.start_dir]
    ends = dict(zip(starts, starts[1:]))
    intervals = [(e.header_offset, ends[e.header_offset]) for e in [readme, *(e for e, _ in images)]]
    units = []
    for a, b in sorted(intervals):
        if units and units[-1][1] == a and b - units[-1][0] <= 24 * 1024**2:
            units[-1] = (units[-1][0], b)
        else:
            units.append((a, b))
    units.append((pack.start_dir, LENGTH))
    return images, readme, units


def acquire(root, workers, plan_only=False):
    src = private(private(root / 'data/sources') / 'certh-natural')
    with (src / '.acquire.lock').open('a') as lock:
        fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        with zipfile.ZipFile(HTTPArchive()) as remote:
            imgs, readme, ranges = plan(remote)
        sizes = sum(b-a for a, b in ranges)
        print(f'Authorized official CERTH real TRAIN only: 850 JPG, {len(ranges)} HTTPS byte ranges, {sizes:,} bytes', flush=True)
        save_json(src / 'download_plan.json', {'url': URL, 'etag': ETAG, 'archive_bytes': LENGTH, 'selected_footprint_bytes': sizes,
                    'table': [[a,b] for a,b in ranges], 'ignored': ['EvaluationSet all', 'Artificially-Blurred training', 'training nested RAR']})
        if plan_only:
            return
        payload = src / 'publisher-real-train.sparse'
        cache = private(src / 'ranges-receipts')
        index_path = src / 'official_source_records.jsonl'
        if index_path.exists():
            print('Source records already present; no transport repeated', flush=True)
            return
        fd = os.open(payload, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
        try:
            current = os.fstat(fd).st_size
            if current not in (0, LENGTH):
                raise ValueError('unexpected saved sparse archive extent')
            os.ftruncate(fd, LENGTH)
            pending = []
            def receipt(a, b):
                return cache / f'{a}-{b}.json'
            for a,b in ranges:
                rec = receipt(a,b)
                if rec.is_file():
                    rec_data = json.loads(rec.read_bytes())
                    if (rec_data['range'] != [a,b] or rec_data['etag'] != ETAG
                            or hashlib.sha256(os.pread(fd, b-a, a)).hexdigest() != rec_data['sha256']):
                        raise ValueError('prior CERTH range no longer matches pinned journal')
                else:
                    pending.append((a,b))
            def process(interval):
                a,b = interval
                raw = fetch(a,b)
                n = 0
                while n < len(raw):
                    moved = os.pwrite(fd, memoryview(raw)[n:], a+n)
                    if moved <= 0:
                        raise OSError('incomplete sparse range write')
                    n += moved
                return a, b, hashlib.sha256(raw).hexdigest()
            t = time.monotonic()
            transferred = 0
            with ThreadPoolExecutor(max_workers=workers) as pool:
                for block in range(0, len(pending), workers * 3):
                    jobs = [pool.submit(process, x) for x in pending[block:block+workers*3]]
                    for i, done in enumerate(as_completed(jobs), start=1):
                        a,b,sha = done.result()
                        os.fsync(fd)
                        save_json(receipt(a,b), {'range':[a,b], 'sha256':sha, 'etag':ETAG})
                        transferred += b-a
                        if (block+i) % 8 == 0 or block+i == len(pending):
                            print(f'CERTH real TRAIN download {block+i}/{len(pending)} new ranges; {transferred:,} bytes in {time.monotonic()-t:.1f} s', flush=True)
        finally:
            os.close(fd)
        encoded = private(src / 'train-encoded')
        result = []
        with zipfile.ZipFile(payload) as pinned:
            for item, label in imgs:
                current = pinned.getinfo(item.filename)
                if (current.header_offset, current.CRC, current.file_size, current.compress_size) != (item.header_offset, item.CRC, item.file_size, item.compress_size):
                    raise ValueError('local zip metadata differs from verified publisher index')
                raw = pinned.read(current)  # CRC, no image decode in the ingress stage.
                sha = hashlib.sha256(raw).hexdigest()
                member_key = hashlib.sha256(item.filename.encode('utf-8')).hexdigest()
                dest = encoded / (member_key + '.jpg')
                save(dest, raw)
                result.append({'id':'certh-natural:' + member_key, 'domain':'certh-natural', 'path':str(dest), 'sha256':sha,
                               'target':label, 'archive_member':item.filename, 'zip_crc32':f'{current.CRC:08x}'})
            save(src / 'README.from-publisher.txt', pinned.read(readme.filename))
        from practical_common import save_jsonl
        save_jsonl(index_path, sorted(result, key=lambda x:x['id']))
        print(f'CERTH untouched real TRAIN file membership verified through ZIP CRC; {digest(index_path)}', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('private_experiment', type=Path)
    parser.add_argument('--mode', choices=('index', 'plan', 'acquire'), default='index')
    parser.add_argument('--workers', type=int, default=8, choices=range(1,11))
    args = parser.parse_args()
    os.umask(0o077)
    root = root_path(args.private_experiment)
    if args.mode == 'index':
        index(root)
    else:
        acquire(root, args.workers, args.mode == 'plan')
