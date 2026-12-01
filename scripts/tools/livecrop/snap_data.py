"""Build disjoint, content-addressed training caches at the model's input size."""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path

import cv2
import numpy as np

SIDE = 128
RESAMPLING = 'opencv-area/exif/white-alpha; square pixel-edge proxy'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def write_json(path, value):
    path.write_text(json.dumps(value, indent=2, allow_nan=False) + '\n', encoding='utf8')


def decode(path):
    from PIL import Image, ImageOps
    with Image.open(path) as image:
        oriented = ImageOps.exif_transpose(image)
        if 'A' in oriented.getbands() or 'transparency' in oriented.info:
            alpha = oriented.convert('RGBA')
            oriented = Image.alpha_composite(Image.new('RGBA', alpha.size, 'white'), alpha)
        return np.asarray(oriented.convert('RGB'))


def proxy(rgb):
    return cv2.resize(rgb, (SIDE, SIDE), interpolation=cv2.INTER_AREA)


def perceptual(rgb):
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    tiny = cv2.resize(gray, (32, 32), interpolation=cv2.INTER_AREA).astype('f4')
    low = cv2.dct(tiny)[:8, :8].reshape(-1)
    return np.packbits(low > np.median(low[1:])).tobytes().hex()


def gaic_set(ds, part):
    root = ds / 'GAIC' / 'GAIC'
    folder = root / 'images' / ('test' if part == 'test' else 'train')
    files = sorted(folder.glob('*.jpg'))
    if part != 'test':
        files = [path for path in files if
                 (int(sha(('snap-gaic-v1:' + path.stem).encode())[:12], 16) % 5 == 0) == (part == 'val')]
    return [(path, root / 'annotations' / (path.stem + '.txt')) for path in files]


def unsplash_set(ds, part):
    listed = (ds / 'splits' / (part + '.txt')).read_text(encoding='utf8').splitlines()
    if len(listed) != len(set(listed)):
        raise ValueError(f'non-unique Unsplash {part} names')
    bad = {line.split('\t')[0] for line in (ds / 'corrupt_images.txt').read_text(encoding='utf8').splitlines()}
    return [(ds / 'Unsplash' / 'proxy_640' / name, None) for name in listed if name not in bad]


def load_item(entry):
    path, labels = entry
    try:
        raw = path.read_bytes()
        rgb = decode(path)
    except (OSError, ValueError):
        if labels:
            raise
        return None
    h, w = rgb.shape[:2]
    if min(w, h) < 32:
        return None
    small = proxy(rgb)
    fingerprint = sha(cv2.resize(small, (32, 32), interpolation=cv2.INTER_AREA).tobytes())
    meta = {'name': path.name, 'sha256': sha(raw), 'pixel32': fingerprint, 'phash': perceptual(small),
            'width': w, 'height': h}
    box, ratings = None, None
    if labels:
        annotation = labels.read_bytes()
        meta['annotation_sha256'] = sha(annotation)
        rows = np.loadtxt(annotation.splitlines(), dtype='f4', ndmin=2)
        valid = (rows[:, -1] >= 0) & np.isfinite(rows).all(axis=1)
        box = (rows[valid][:, [1, 0, 3, 2]] / np.array([w, h, w, h], 'f4')).clip(0, 1)
        ratings = rows[valid, -1]
        if len(box) < 3 or not (box[:, 2:] > box[:, :2]).all():
            raise ValueError(f'invalid crop annotations: {labels}')
    return small, w/h, box, ratings, meta


def cache(root, destination, parts):
    ds = root / 'Datasets'
    destination.mkdir(parents=True, exist_ok=True)
    cv2.setNumThreads(1)
    manifests = {p: (ds/'splits'/(p+'.txt')).read_bytes() for p in ('train', 'val', 'test')}
    all_names = set()
    for part, manifest in manifests.items():
        names = set(manifest.decode().splitlines())
        if names & all_names:
            raise ValueError(f'Unsplash {part} overlaps another split')
        all_names |= names
    split_hashes = {p: sha(content) for p, content in manifests.items()}
    hashes = set()
    for part in ('train', 'val', 'test'):
        for family, loader in (('gaic', gaic_set), ('unsplash', unsplash_set)):
            key = f'{family}-{part}'
            sidecar = destination / (key + '.json')
            array_path = destination / (key + '.npz')
            if sidecar.is_file() and array_path.is_file():
                info = json.loads(sidecar.read_text(encoding='utf8'))
                if info['side'] != SIDE or info['split_sha256'] != split_hashes:
                    raise ValueError(f'incompatible cache: {sidecar}')
                hashes.update(row['pixel32'] for row in info['sources'])
                if part in parts:
                    print(f'{key}: reused {len(info["sources"])}', flush=True)
                continue
            if part not in parts:
                continue
            examples = loader(ds, part)
            images, ratios, boxes, ratings, records = [], [], [], [], []
            with ThreadPoolExecutor(max_workers=12) as pool:
                for row in pool.map(load_item, examples):
                    if row is None or row[-1]['pixel32'] in hashes:
                        continue
                    image, ratio, box, rating, facts = row
                    hashes.add(facts['pixel32'])
                    images.append(image)
                    ratios.append(ratio)
                    records.append(facts)
                    if family == 'gaic':
                        boxes.append(box)
                        ratings.append(rating)
            if not records:
                raise ValueError(f'no decodable images for {key}')
            arrays = {'images': np.stack(images), 'aspect': np.asarray(ratios, 'f4')}
            if boxes:
                lengths = np.array([len(row) for row in boxes], dtype='int32')
                limit = int(lengths.max())
                arrays.update(boxes=np.zeros((len(boxes), limit, 4), 'f4'),
                              ratings=np.full((len(boxes), limit), -np.inf, 'f4'), lengths=lengths)
                for i, (box, score) in enumerate(zip(boxes, ratings)):
                    arrays['boxes'][i, :len(box)] = box
                    arrays['ratings'][i, :len(box)] = score
            tmp = destination / (key + '.tmp.npz')
            np.savez(tmp, **arrays)
            tmp.replace(array_path)
            write_json(sidecar, {'part': part, 'family': family, 'side': SIDE, 'resampling': RESAMPLING,
                                 'split_sha256': split_hashes, 'sources': records, 'input_count': len(examples)})
            print(f'{key}: cached {len(records)} / {len(examples)}', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('destination', type=Path)
    parser.add_argument('--parts', nargs='+', choices=('train', 'val', 'test'), default=('train', 'val'))
    args = parser.parse_args()
    cache(args.root, args.destination, args.parts)
