#!/usr/bin/env python3
"""Encode immutable non-blind cohorts with the official frozen SigLIP image encoder."""
from __future__ import annotations

import argparse
import fcntl
from io import BytesIO
import json
from pathlib import Path
import sys
import time
import os

import numpy as np
from PIL import Image, ImageCms, ImageOps
import timm
import torch
from torch.utils.data import Dataset, DataLoader

from common import (PADDING, SEED, SIDE, SIGLIP, SIGLIP_BYTES, SIGLIP_REV, SIGLIP_SHA, approved_weight_blob,
                    bytes_sha, locked_supervised, local_file, need, private, put_json, sha256,
                    text_sha, timestamp, unlabeled, write_atomic)


def decode_compatible(original, decode_rgb):
    try:
        return decode_rgb(original)
    except ImageCms.PyCMSError:
        # Six independently admitted AVT JPEGs have a one-channel codestream
        # but a valid three-channel RGB ICC. Expand its neutral plane to RGB and
        # convert with the tagged profile, instead of skipping or stripping it.
        with Image.open(BytesIO(original), formats=['JPEG']) as opened:
            if opened.mode != 'L' or not opened.info.get('icc_profile'):
                raise
            profile = ImageCms.ImageCmsProfile(BytesIO(opened.info['icc_profile']))
            if profile.profile.xcolor_space.strip() != 'RGB':
                raise
            opened.load()
            with ImageOps.exif_transpose(opened) as oriented, oriented.convert('RGB') as image:
                return ImageCms.profileToProfile(image, profile, ImageCms.createProfile('sRGB'), outputMode='RGB',
                                                 renderingIntent=ImageCms.Intent.RELATIVE_COLORIMETRIC)


class PixelRows(Dataset):
    def __init__(self, rows, preprocess_path):
        self.rows = rows
        self.preprocess_path = preprocess_path

    def __len__(self):
        return len(self.rows)

    def __getitem__(self, ix):
        if self.preprocess_path not in sys.path:
            sys.path.insert(0, self.preprocess_path)
        from pixel_reference import decode_rgb

        r = self.rows[ix]
        # Full source decode; encoded file SHA before decode, with no path/label/aspect side channel.
        original = local_file(Path(r['path'])).read_bytes()
        need(bytes_sha(original) == r['sha256'], f'An admitted photo changed: {r["id"]}')
        with decode_compatible(original, decode_rgb) as im:
            w, h = im.size
            long = max(w, h)
            fit = (max(1, (w * SIDE + long // 2) // long), max(1, (h * SIDE + long // 2) // long))
            with im.resize(fit, resample=Image.Resampling.BICUBIC, reducing_gap=None) as rescaled:
                with Image.new('RGB', (SIDE, SIDE), PADDING) as canvas:
                    canvas.paste(rescaled, ((SIDE - fit[0]) // 2, (SIDE - fit[1]) // 2))
                    value = np.array(canvas, copy=True)
        return torch.from_numpy(value)


def init_encoder(root):
    weight = approved_weight_blob(root)
    timm.layers.set_fused_attn(True)
    torch.manual_seed(SEED)
    torch.backends.cudnn.benchmark = False
    if not torch.cuda.is_available() or 'RTX 5080' not in torch.cuda.get_device_name() or not torch.cuda.is_bf16_supported():
        raise ValueError('NiuLab RTX 5080 with CUDA/BF16 required')
    encoder = timm.create_model(SIGLIP, pretrained=True, num_classes=0,
                                pretrained_cfg_overlay={'file': str(weight)}).eval().requires_grad_(False).cuda()
    spec = timm.data.resolve_model_data_config(encoder)
    need(spec['input_size'] == (3, SIDE, SIDE) and tuple(spec['mean']) == tuple(spec['std']) == (0.5, 0.5, 0.5),
         'Unexpected official SigLIP native resolution or image normalization')
    need(encoder.num_features == 1152, 'Unexpected official SigLIP features dimension')
    return encoder


PER_SHARD = 256


def feature_set(root, kind, batch, workers):
    out = root / 'teacher'
    out.mkdir(mode=0o700, exist_ok=True)
    shared_preprocessor = root.parent / 'code/resize/pixel_reference.py'
    local_file(shared_preprocessor)
    if kind == 'unlabeled':
        rows, input_meta = unlabeled(root)
    elif kind == 'supervised':
        rows, input_meta = locked_supervised(root)
        # Appeal is a standalone axis. Do not mix technical labels into its teacher.
        need(all(r['axis'] == 'appeal' for r in rows) and any(r['split'] == 'train' for r in rows)
             and any(r['split'] == 'dev' for r in rows), 'Expected only the admitted train and dev members in appeal axis')
    else:
        raise ValueError(kind)
    keys = [(r['id'], r['sha256']) for r in rows]
    need(len(dict(keys)) == len(keys), 'Duplicate image IDs')
    spec = {'kind': kind, 'seed': SEED, 'inputs': input_meta, 'row_set_sha256': text_sha(keys), 'N': len(rows),
            'features': 1152, 'weights': {'model': SIGLIP, 'revision': SIGLIP_REV, 'sha256': SIGLIP_SHA, 'bytes': SIGLIP_BYTES},
            'preprocess': {'rgb_side': SIDE, 'neutral_padding_rgb': PADDING, 'resize': 'BICUBIC',
                           'letterbox': 'entire frame; after full orientation, compositing and ICC conversion',
                           'decoder_code_sha256': sha256(shared_preprocessor), 'normalize': '(uint8 RGB /255 - 0.5)/0.5',
                           **({'grayscale_with_rgb_icc': 'replicate neutral plane to RGB and honor valid tagged profile',
                               'extractor_code_sha256': sha256(Path(__file__))} if kind == 'supervised' else {})},
            'software': {'torch': torch.__version__, 'timm': timm.__version__},
            'execution': {'dtype': 'frozen SigLIP CUDA autocast bf16; output float32 L2-normalized',
                          'batch': batch, 'shard_size': PER_SHARD}}
    pin = text_sha(spec)
    prefix = out / f'{kind}-{pin[:20]}'
    prefix.mkdir(mode=0o700, exist_ok=True)
    shards = []
    remaining = []
    slots = []
    for first in range(0, len(rows), PER_SHARD):
        stop = min(first + PER_SHARD, len(rows))
        idx = first // PER_SHARD
        f = prefix / f'{idx:03}.npy'
        chk = prefix / f'{idx:03}.json'
        shard_key = text_sha(keys[first:stop])
        if f.is_file() and chk.is_file():
            receipt = json.loads(chk.read_text(encoding='UTF-8'))
            need(receipt['part_sha256'] == sha256(f) and receipt['samples_sha256'] == shard_key,
                 'Partial feature shard and receipt do not match')
            cached = np.load(f, allow_pickle=False)
            need(cached.shape == (stop - first, 1152) and cached.dtype == np.float32 and np.isfinite(cached).all(),
                 'Invalid previously cached features')
        else:
            remaining.extend(range(first, stop))
            slots.append((first, stop, f, chk, shard_key))
        shards.append({'file': str(f.relative_to(out)), 'receipt': str(chk.relative_to(out)), 'start': first, 'stop': stop})
    if slots:
        encoder = init_encoder(root)
        subset = torch.utils.data.Subset(PixelRows(rows, str(shared_preprocessor.parent)), remaining)
        queue = DataLoader(subset, batch_size=batch, num_workers=workers, pin_memory=True, shuffle=False,
                           **({'multiprocessing_context': 'spawn', 'prefetch_factor': 2} if workers else {}))
        count, mark, start = 0, 0, time.perf_counter()
        buffers = []
        print(json.dumps({'feature_begin': kind, 'N': len(rows), 'remaining': len(remaining), 'signature': pin,
                          'batch': batch, 'workers': workers, 'device': torch.cuda.get_device_name()}), flush=True)
        with torch.inference_mode(), torch.autocast('cuda', dtype=torch.bfloat16):
            for batch_pixels in queue:
                x = (batch_pixels.to('cuda', non_blocking=True).permute(0, 3, 1, 2).float() / 255.0 - 0.5) / 0.5
                features = torch.nn.functional.normalize(encoder(x).float(), dim=-1).cpu().numpy()
                need(features.shape == (len(batch_pixels), 1152) and np.isfinite(features).all(), 'Bad SigLIP features')
                buffers.append(features)
                count += len(features)
                buffered = sum(len(chunk) for chunk in buffers)
                first, stop, f, chk, shard_key = slots[mark]
                if buffered >= stop - first:
                    data = np.concatenate(buffers, axis=0)
                    width = stop - first
                    write_atomic(f, lambda handle: np.save(handle, data[:width], allow_pickle=False))
                    put_json(chk, {'part_sha256': sha256(f), 'samples_sha256': shard_key, 'N': width})
                    buffers = [data[width:]] if buffered > width else []
                    mark += 1
                    elapsed = time.perf_counter() - start
                    print(json.dumps({'feature_progress': kind, 'new_n': count, 'remaining_n': len(remaining) - count,
                                      'seconds': round(elapsed, 2), 'images_per_s': round(count / elapsed, 2),
                                      'peak_cuda_bytes': torch.cuda.max_memory_allocated()}), flush=True)
        need(count == len(remaining) and mark == len(slots) and not buffers, 'Uncommitted feature shard')
    result = {'schema': 'culling-frozen-siglip-features/1', 'spec': spec, 'version_sha256': pin, 'shards': shards,
              'file_sha256': {s['file']: sha256(out / s['file']) for s in shards}, 'utc': timestamp()}
    put_json(out / f'{kind}_features.json', result)
    print(json.dumps({'feature_complete': kind, 'N': len(rows), 'shards': len(shards),
                      'receipt_sha256': sha256(out / f'{kind}_features.json')}), flush=True)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('private_experiment', type=Path)
    cli.add_argument('kind', choices=('unlabeled', 'supervised'))
    cli.add_argument('--batch', type=int, default=32)
    cli.add_argument('--workers', type=int, default=6)
    args = cli.parse_args()
    if not 1 <= args.batch <= 64 or not 1 <= args.workers <= 12:
        cli.error('Choose batch 1–64 and workers 1–12')
    torch.set_num_threads(1)
    os.umask(0o077)
    root = private(args.private_experiment)
    with (root / '.cuda.lock').open('a') as lock:
        print(f'Waiting for private GPU lock, {args.kind}', flush=True)
        fcntl.flock(lock.fileno(), fcntl.LOCK_EX)
        feature_set(root, args.kind, args.batch, args.workers)


if __name__ == '__main__':
    main()
