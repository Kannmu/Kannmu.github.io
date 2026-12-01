"""Import verified Flickr Cropping Dataset train labels into a LiveCrop cache.

Use the official training and testing JSON files from the dataset repository.
First run `download TRAIN_JSON TEST_JSON PHOTOS`, then `build TRAIN_JSON
TEST_JSON PHOTOS ROOT/fcdb-train` with the available holdout exclusions.
The download and build steps can run on different machines.
"""
from __future__ import annotations

import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from io import BytesIO
import json
from pathlib import Path
import random
import shutil
import subprocess
from urllib.parse import urlsplit

import cv2
import numpy as np
from PIL import Image, ImageOps

from snap_data import RESAMPLING, SIDE, decode, perceptual, proxy, sha, write_json

PROJECT = 'https://yiling-chen.github.io/flickr-cropping-dataset/'
PAPER = 'https://arxiv.org/abs/1701.01480'
REPO = 'https://raw.githubusercontent.com/yiling-chen/flickr-cropping-dataset/master/'
MANIFESTS = {
    'train': ('cropping_training_set.json', 1369, 'a10d2ebd112601d5fb355746d032fd08c998f95c3182ad90b69e8f2c62c3d750'),
    'test': ('cropping_testing_set.json', 345, '9523e278023ffd0e6229e603a9124e8c819299c572098873bd4ecbf7b8410302'),
}
SEED = 20261201
RATING = 1.0


def manifests(train, test):
    rows = {}
    for (part, (name, count, checksum)), path in zip(MANIFESTS.items(), (train, test)):
        raw = path.read_bytes()
        if sha(raw) != checksum:
            raise ValueError(f'{path}: differs from verified official FCDB {name}')
        data = json.loads(raw)
        seen = set()
        for row in data:
            photo_id = row['flickr_photo_id']
            url = urlsplit(row['url'])
            host = url.hostname or ''
            filename = url.path.rsplit('/', 1)[-1]
            if (photo_id in seen or url.scheme != 'https' or not host.endswith('.staticflickr.com')
                    or not filename.startswith(f'{photo_id}_') or not filename.endswith('.jpg')):
                raise ValueError(f'{path}: invalid or duplicate Flickr photo {photo_id}')
            seen.add(photo_id)
        if len(seen) != count:
            raise ValueError(f'{path}: expected {count} official records')
        rows[part] = data
    if {r['flickr_photo_id'] for r in rows['train']} & {r['flickr_photo_id'] for r in rows['test']}:
        raise ValueError('official train and test splits overlap')
    random.Random(SEED).shuffle(rows['train'])
    return rows['train']


def download(rows, directory, count, workers):
    directory.mkdir(parents=True, exist_ok=True)
    curl = shutil.which('curl.exe') or shutil.which('curl')
    if not curl:
        raise RuntimeError('download requires curl; build can use a pre-populated photo directory')

    def fetch(row):
        path = directory / f'{row["flickr_photo_id"]}.jpg'
        if path.is_file():
            return True
        tmp = path.with_suffix('.part')
        result = subprocess.run([curl, '--silent', '--fail', '--location', '--proto-redir', '=https',
                                 '--connect-timeout', '5', '--max-time', '12', '--max-filesize', '20000000',
                                 '-o', str(tmp), row['url']], check=False)
        if result.returncode == 0:
            tmp.replace(path)
            return True
        tmp.unlink(missing_ok=True)
        return False

    with ThreadPoolExecutor(max_workers=workers) as pool:
        # Bounded batches let a fast subset stop without queueing the whole split.
        found = 0
        for start in range(0, len(rows), 4 * workers):
            batch = rows[start:start + 4 * workers]
            found += sum(pool.map(fetch, batch))
            print(f'photos available: {found} / {start + len(batch)} attempted', flush=True)
            if found >= count:
                break
    return found


def fingerprints(small, raw, w, h):
    return {'sha256': sha(raw), 'pixel32': sha(cv2.resize(small, (32, 32), interpolation=cv2.INTER_AREA).tobytes()),
            'phash': perceptual(small), 'width': w, 'height': h}


def exclude(sidecars, directories):
    result, info = [], []
    for path in sidecars:
        raw = path.read_bytes()
        rows = json.loads(raw)['sources']
        result.extend(rows)
        info.append({'source': str(path), 'rows': len(rows), 'sha256': sha(raw)})
    for path in directories:
        images = sorted(p for p in path.iterdir() if p.suffix.lower() in {'.jpg', '.jpeg', '.png', '.webp'})
        if not images:
            raise ValueError(f'{path}: no holdout photos')
        rows = []
        for image in images:
            raw = image.read_bytes()
            try:
                rgb = decode(image)
            except OSError:
                # Still exclude identical bytes if an existing holdout is not decodable.
                rows.append({'sha256': sha(raw)})
            else:
                h, w = rgb.shape[:2]
                rows.append(fingerprints(proxy(rgb), raw, w, h))
        result.extend(rows)
        info.append({'source': str(path), 'rows': len(rows),
                     'sha256_of_sorted_file_hashes': sha('\n'.join(sorted(r['sha256'] for r in rows)).encode())})
    return result, info


def photo(row, directory):
    photo_id = row['flickr_photo_id']
    path = directory / f'{photo_id}.jpg'
    if not path.is_file():
        return None, 'unavailable'
    raw = path.read_bytes()
    try:
        with Image.open(BytesIO(raw)) as image:
            if image.format != 'JPEG':
                return None, 'not_jpeg'
            exif = image.getexif()
            # The annotation viewer does not specify orientation for non-identity EXIF.
            # Drop ambiguous rows rather than silently rotating a human label incorrectly.
            if exif.get(274, 1) != 1:
                return None, 'ambiguous_exif_coordinates'
            credit = {key: exif[tag].strip() for key, tag in (('artist', 315), ('copyright', 33432))
                      if isinstance(exif.get(tag), str) and exif[tag].strip()}
            oriented = ImageOps.exif_transpose(image)
            w, h = oriented.size
            rgb = np.asarray(oriented.convert('RGB'))
    except (OSError, ValueError, Image.DecompressionBombError):
        return None, 'decode_failed'
    # The authors' cropping_browser.py renders {x,y,width,height} at (x+w,y+h).
    x, y, cw, ch = row['crop']
    if not (min(w, h) >= 32 and 0 <= x < x + cw <= w and 0 <= y < y + ch <= h):
        return None, 'out_of_bounds_crop'
    small = proxy(rgb)
    box = np.array([x / w, y / h, (x + cw) / w, (y + ch) / h], 'f4')
    meta = fingerprints(small, raw, w, h)
    meta.update(name=path.name, flickr_photo_id=photo_id, url=row['url'],
                photo_page=f'https://www.flickr.com/photo.gne?id={photo_id}', source_bytes=len(raw),
                embedded_credit=credit, crop_xywh_px=row['crop'], crop_xyxy_normalized=box.tolist(),
                annotation_sha256=sha(json.dumps(row, sort_keys=True, separators=(',', ':')).encode()))
    return (small, w / h, box, meta), None


def build(rows, directory, output, count, sidecars, holdouts):
    cv2.setNumThreads(1)
    exclusion, references = exclude(sidecars, holdouts)
    exact = {r[k] for r in exclusion for k in ('sha256', 'pixel32') if k in r}
    near = [(int(r['phash'], 16), r['width'] / r['height']) for r in exclusion if 'phash' in r]
    images, aspects, boxes, accepted = [], [], [], []
    rejected = Counter()
    for row in rows:
        result, reason = photo(row, directory)
        if reason:
            rejected[reason] += 1
            continue
        small, aspect, box, meta = result
        keys = (meta['sha256'], meta['pixel32'])
        phash = int(meta['phash'], 16)
        if exact.intersection(keys):
            rejected['duplicate_exact'] += 1
            continue
        if any(.92 <= other_aspect / aspect <= 1.08 and (other ^ phash).bit_count() <= 4
               for other, other_aspect in near):
            rejected['duplicate_near'] += 1
            continue
        exact.update(keys)
        near.append((phash, aspect))
        images.append(small)
        aspects.append(aspect)
        boxes.append(box[None, :])
        accepted.append(meta)
        if len(accepted) >= count:
            break
    n = len(accepted)
    if not n:
        raise ValueError(f'no verified train photos in {directory}; rejection counts: {dict(rejected)}')
    output.parent.mkdir(parents=True, exist_ok=True)
    npz, sidecar = Path(f'{output}.npz'), Path(f'{output}.json')
    tmp_npz, tmp_sidecar = Path(f'{output}.tmp.npz'), Path(f'{output}.tmp.json')
    np.savez(tmp_npz, images=np.stack(images), aspect=np.asarray(aspects, 'f4'), boxes=np.stack(boxes),
             ratings=np.full((n, 1), RATING, 'f4'), lengths=np.ones(n, dtype='i4'))
    with tmp_npz.open('rb') as f:
        from hashlib import file_digest
        checksum = file_digest(f, 'sha256').hexdigest()
    write_json(tmp_sidecar, {
        'family': 'fcdb', 'part': 'train', 'side': SIDE, 'resampling': RESAMPLING,
        'generated_at_utc': datetime.now(timezone.utc).isoformat(), 'dataset': PROJECT, 'paper': PAPER,
        'citation': ('Yi-Ling Chen, Tzu-Wei Huang, Kai-Han Chang, Yu-Chen Tsai, Hwann-Tzong Chen, and '
                     'Bing-Yu Chen. Quantitative Analysis of Automatic Image Cropping Algorithms: '
                     'A Dataset and Comparative Study. WACV 2017.'),
        'attribution': ('The FCDB authors report sourcing Creative Commons photos from Flickr. '
                        'See each original photo page for owner attribution and current license. '
                        'Per-photo license/owner records are not verified; EXIF credit is retained where present. '
                        'Private research cache; do not redistribute without checking per-photo terms.'),
        'label': {'kind': 'official human-selected best crop', 'k': 1, 'ratings': RATING,
                  'rating_kind': 'constant best-crop markup; not measured MOS or a preference vote',
                  'coordinates': 'author xywh pixels converted to normalized xyxy pixel edges',
                  'coordinate_reference': REPO + 'scripts/cropping_browser.py'},
        'manifests': {k: {'url': REPO + name, 'rows': size, 'sha256': digest}
                      for k, (name, size, digest) in MANIFESTS.items()},
        'deduplication': {'official_test': 'all 345 IDs excluded; no IDs shared with official train',
                          'reference_sources': references, 'reference_rows': len(exclusion),
                          'exact': 'raw JPEG SHA-256 and 32x32 proxy SHA-256',
                          'near': '64-bit pHash Hamming <= 4, with aspect within 8%; heuristic'},
        'selection_seed': SEED, 'requested': count, 'accepted': n, 'rejected': dict(rejected),
        'inspected': n + sum(rejected.values()), 'artifact_sha256': checksum, 'sources': accepted,
    })
    tmp_npz.replace(npz)
    tmp_sidecar.replace(sidecar)
    print(f'{n} accepted; {dict(rejected)}; SHA-256 {checksum}', flush=True)
    return n


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    for command in ('download', 'build'):
        sub = commands.add_parser(command)
        sub.add_argument('train_json', type=Path)
        sub.add_argument('test_json', type=Path)
        sub.add_argument('photos', type=Path)
        sub.add_argument('--count', type=int, default=1200)
        if command == 'download':
            sub.add_argument('--workers', type=int, default=12)
        else:
            sub.add_argument('output_stem', type=Path)
            sub.add_argument('--exclude-sidecar', type=Path, action='append', default=[])
            sub.add_argument('--exclude-images', type=Path, action='append', default=[])
    args = parser.parse_args()
    if args.count < 1 or (args.command == 'download' and args.workers < 1):
        parser.error('count and workers must be positive')
    rows = manifests(args.train_json, args.test_json)
    if args.command == 'download':
        if download(rows, args.photos, args.count, args.workers) == 0:
            parser.exit(1, 'No Flickr photos downloaded. Try a host with Flickr access.\n')
    else:
        build(rows, args.photos, args.output_stem, args.count, args.exclude_sidecar, args.exclude_images)


if __name__ == '__main__':
    main()
