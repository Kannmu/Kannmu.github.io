#!/usr/bin/env python3
"""One fixed eight-epoch CUDA fit; no blind files are addressable by this process."""
from __future__ import annotations

import argparse
import copy
import fcntl
from hashlib import sha256 as hash_bytes
from io import BytesIO
import json
import math
import os
from pathlib import Path
import random
import sys
import time

import numpy as np
from PIL import Image, ImageOps
import timm
import torch
from torch.utils.data import DataLoader, Dataset

from contract import SEED, SIDE, put_json, require_niu, sha256, train_rows, utc, verified_resize_lock, zero_approximation
from network import PixelRanker
from plan import PER_CLASS, epoch_batches, heldout_components
from pretrained import SHA as PRETRAINED_SHA, ensure

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'resize'))
from pixel_reference import decode_rgb, prepare_rgb  # noqa: E402

EPOCHS = 8
TOTAL_STEPS = 782 * EPOCHS
EMA_DECAY = 0.999


class Views(Dataset):
    def __init__(self, rows, kernel, augment):
        self.rows, self.kernel, self.augment = rows, kernel, augment

    def __len__(self):
        return len(self.rows)

    def __getitem__(self, item):
        index, seed = item
        row = self.rows[index]
        encoded = Path(row['path']).read_bytes()
        if hash_bytes(encoded).hexdigest() != row['sha256']:
            raise ValueError(f'Training file changed after audit: {row["id"]}')
        image = decode_rgb(encoded)
        if image.size != (row['width'], row['height']):
            raise ValueError(f'Oriented geometry changed after audit: {row["id"]}')
        box = None
        if self.augment:
            rng = random.Random(seed)
            if rng.random() < 0.65:
                with BytesIO() as tmp:
                    image.save(tmp, format='JPEG', quality=rng.randint(75, 95))
                    tmp.seek(0)
                    with Image.open(tmp) as compressed:
                        compressed.load()
                        new = compressed.convert('RGB')
                image.close()
                image = new
            if rng.random() < 0.50:
                new = ImageOps.mirror(image)
                image.close()
                image = new
            if rng.random() < 0.50:
                ratio = rng.uniform(0.93, 1.0)
                w, h = image.size
                left, top = rng.uniform(0, w * (1 - ratio)), rng.uniform(0, h * (1 - ratio))
                box = (left, top, min(w, left + w * ratio), min(h, top + h * ratio))
        try:
            rgb = prepare_rgb(image, self.kernel, box=box)
        finally:
            image.close()
        return torch.from_numpy(rgb), index, row['label']


def groups(model, patch_lr_scale):
    rates = {}
    for name, p in model.named_parameters():
        if not p.requires_grad:
            raise ValueError('All trained backbone/linear parameters must take gradients')
        if name.startswith('net.head.'):
            rate = 3.0e-4
        elif name.startswith('net.blocks.'):
            rate = 1.0e-4 * 0.80 ** (11 - int(name.split('.')[2]))
        elif name.startswith(('net.fc_norm.', 'net.norm.')):
            rate = 1.0e-4
        else:
            rate = 1.0e-4 * 0.80 ** 12
            if name.startswith('net.patch_embed.'):
                rate *= patch_lr_scale
        rates.setdefault(rate, []).append(p)
    return [{'params': items, 'lr': rate, 'base_lr': rate} for rate, items in sorted(rates.items())]


def schedule(step):
    warm = round(0.1 * TOTAL_STEPS)
    if step < warm:
        return (step + 1) / warm
    return 0.5 * (1 + math.cos(math.pi * (step - warm) / (TOTAL_STEPS - 1 - warm)))


def loader(views, batches, workers):
    return DataLoader(views, batch_sampler=batches, pin_memory=True, num_workers=workers,
                      generator=torch.Generator().manual_seed(SEED),
                      **({'prefetch_factor': 2, 'multiprocessing_context': 'spawn'} if workers else {}))


def atom_save(payload, path):
    temp = path.with_suffix(path.suffix + '.tmp')
    torch.save(payload, temp)
    temp.replace(path)


def summary_scores(values):
    q = np.quantile(values, [0.25, 0.5, 0.75])
    return {'n': len(values), 'std': float(np.std(values)), 'median': float(q[1]),
            'iqr': float(q[2] - q[0]), 'saturation_fraction': float(np.mean((values <= 2) | (values >= 98)))}


@torch.inference_mode()
def monitor(ema, rows, kernel, heldout, workers, at_step):
    views = Views(rows, kernel, False)
    keys = [(i, 0) for i in sorted(heldout)]
    tensors = loader(views, [keys[i:i+64] for i in range(0, len(keys), 64)], workers)
    scores = []
    for pixels, _, _ in tensors:
        v = ema(pixels.to('cuda', non_blocking=True)).cpu().numpy()
        if not np.isfinite(v).all():
            raise ValueError('Non-finite internal monitor prediction')
        scores.extend(v.tolist())
    return summary_scores(np.asarray(scores)) | {'step_before_any_fold_seen': at_step,
            'photographers_and_encoded_hashes_disjoint_at_monitoring': True,
            'heldout_ids': len(heldout), 'purpose': 'monitor only; all heldout IDs enter the same fit later in epoch 1'}


def train(root, workers, patch_lr_scale):
    zero_approximation()
    lock = verified_resize_lock(root)
    rows, manifest_sha = train_rows(root)
    artifact = root / 'artifacts'
    artifact.mkdir(mode=0o700, exist_ok=True)
    height_lock = {'manifest_sha256': manifest_sha, 'pretrained_sha256': PRETRAINED_SHA,
                   'architecture': 'eva02_tiny_patch14_224.mim_in22k', 'recipe': {'patch_lr_scale': patch_lr_scale,
                      'patch_base_lr': 1.0e-4 * 0.80 ** 12 * patch_lr_scale, 'backbone_layer_decay': .8,
                      'epochs': EPOCHS, 'ema': EMA_DECAY},
                   'resize_lock_sha256': sha256(root / 'preflight/resize_parity_lock.json'),
                   'trainer_files': {p.name: sha256(p) for p in (Path(__file__), Path(__file__).with_name('plan.py'),
                                      Path(__file__).with_name('network.py'), Path(__file__).with_name('contract.py'),
                                      Path(__file__).parent.parent / 'resize/pixel_reference.py')}}
    final = artifact / 'model_final_ema.pt'
    final_summary = artifact / 'train_summary.json'
    if final.exists() and final_summary.exists():
        old = json.loads(final_summary.read_text(encoding='utf-8'))
        if old['input_lock'] != height_lock or old['ema_sha256'] != sha256(final) or old['epochs_completed'] != EPOCHS:
            raise ValueError('Existing final EMA does not match the current run lock')
        print('Reused verified epoch-8 EMA', flush=True)
        return
    if not torch.cuda.is_available() or 'RTX 5080' not in torch.cuda.get_device_name() or not torch.cuda.is_bf16_supported():
        raise RuntimeError('The explicit CUDA / BF16 Niu-Lab device is required')
    random.seed(SEED)
    np.random.seed(SEED)
    torch.manual_seed(SEED)
    torch.cuda.manual_seed_all(SEED)
    torch.use_deterministic_algorithms(True)
    torch.backends.cudnn.benchmark = False
    torch.backends.cudnn.deterministic = True
    timm.layers.set_fused_attn(True)
    model = PixelRanker(ensure(root)).train().cuda()
    ema = copy.deepcopy(model).eval().requires_grad_(False)
    initial = model.net.patch_embed.proj.weight.detach().clone()
    initial_l2 = float(initial.double().norm())
    optimizer = torch.optim.AdamW(groups(model, patch_lr_scale), weight_decay=0.05, foreach=True)
    loss_function = torch.nn.BCEWithLogitsLoss()
    targets_per_label = torch.tensor([0.10, 0.90], device='cuda')
    checkpoint = artifact / 'resume.pt'
    epoch0, step0, records, held_measure = 0, 0, [], None
    if checkpoint.exists():
        saved = torch.load(checkpoint, weights_only=True)
        if saved['input_lock'] != height_lock:
            raise ValueError('Checkpoint disagrees with training inputs or code')
        (epoch0, step0), records, held_measure = saved['position'], saved['epochs'], saved['monitor']
        model.load_state_dict(saved['model'])
        ema.load_state_dict(saved['ema'])
        optimizer.load_state_dict(saved['optimizer'])
        torch.random.set_rng_state(saved['rng_cpu'].cpu())
        torch.cuda.set_rng_state(saved['rng_cuda'].cpu())
        print(f'Resuming epoch {epoch0 + 1} at batch {step0}', flush=True)
    heldout = heldout_components(rows)
    views = Views(rows, lock['python_resampling'], True)
    live_params = list(model.parameters())
    ema_params = list(ema.parameters())
    start = time.perf_counter()

    def save(epoch, step):
        atom_save({'input_lock': height_lock, 'position': (epoch, step), 'epochs': records,
                   'monitor': held_measure, 'model': model.state_dict(), 'ema': ema.state_dict(),
                   'optimizer': optimizer.state_dict(), 'rng_cpu': torch.random.get_rng_state(),
                   'rng_cuda': torch.cuda.get_rng_state()}, checkpoint)

    for epoch in range(epoch0, EPOCHS):
        batches, boundary, matched = epoch_batches(rows, epoch, heldout)
        if len(batches) != 782:
            raise ValueError('Unexpected step count')
        offset = step0 if epoch == epoch0 else 0
        seen = {i for batch in batches[:offset] for i, _ in batch}
        feed = loader(views, batches[offset:], workers)
        for step, (pixels, row_ids, labels) in enumerate(feed, start=offset):
            if step == boundary and held_measure is None:
                held_measure = monitor(ema, rows, lock['python_resampling'], heldout, 2, step)
                print(json.dumps({'group_holdout_monitor': held_measure}, allow_nan=False), flush=True)
            if (pixels.shape != (2 * PER_CLASS, SIDE, SIDE, 3) or int(labels.sum()) != PER_CLASS
                    or row_ids.tolist() != [i for i, _ in batches[step]]):
                raise ValueError('Unbalanced or incorrectly ordered input batch')
            scale = schedule(epoch * 782 + step)
            for group in optimizer.param_groups:
                group['lr'] = scale * group['base_lr']
            optimizer.zero_grad(set_to_none=True)
            batch_rgb = pixels.to('cuda', non_blocking=True)
            target = targets_per_label[labels.to('cuda', non_blocking=True)]
            with torch.autocast('cuda', dtype=torch.bfloat16):
                loss = loss_function(model.logits(batch_rgb), target)
            loss.backward()
            grad = torch.nn.utils.clip_grad_norm_(live_params, 1.0, error_if_nonfinite=True)
            optimizer.step()
            with torch.no_grad():
                torch._foreach_lerp_(ema_params, live_params, 1.0 - EMA_DECAY)
            seen.update(row_ids.tolist())
            if step % 32 == 0:
                print(json.dumps({'epoch': epoch + 1, 'batch': step + 1, 'loss': float(loss.detach()),
                                  'gradient_norm': float(grad), 'train_elapsed_seconds': time.perf_counter() - start},
                                 allow_nan=False), flush=True)
            if (step + 1) % 128 == 0:
                save(epoch, step + 1)
        counts = {d: sum(rows[i]['domain'] == d for i in seen) for d in ('unsplash-lite', 'coco-casual')}
        if counts != {'unsplash-lite': 24_997, 'coco-casual': 25_000}:
            raise ValueError(f'Incomplete epoch-{epoch + 1} model input coverage: {counts}')
        records.append({'epoch': epoch + 1, 'batch_count': len(batches), 'unique_train_ids': counts,
                        'batch_tail_additional_draws': {'unsplash-lite': 27, 'coco-casual': 24},
                        'positive_negative_bucket_pairs': matched})
        print(json.dumps(records[-1]), flush=True)
        save(epoch + 1, 0)
    if len(records) != EPOCHS or held_measure is None:
        raise ValueError('Incomplete training or internal monitor')
    observed_change = float((ema.net.patch_embed.proj.weight.detach() - initial).double().norm()) / initial_l2
    atom_save(ema.cpu().state_dict(), final)
    summary = {'epochs_completed': 8, 'epoch_input_evidence': records, 'group_holdout_monitor': held_measure,
               'actual_unique_input_counts': {'unsplash-lite/1': 24997, 'coco-casual/0': 25000},
               'first_patch_embed_relative_l2_change': observed_change, 'parameters': model.learned_parameters(),
               'gpu': torch.cuda.get_device_name(), 'cuda_peak_allocated_bytes': torch.cuda.max_memory_allocated(),
               'ema_sha256': sha256(final), 'input_lock': height_lock, 'finished_utc': utc()}
    put_json(final_summary, summary)
    print(json.dumps(summary, indent=2), flush=True)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('private_experiment', type=Path)
    cli.add_argument('--workers', type=int, default=10)
    cli.add_argument('--patch-lr-scale', type=float, choices=(1., 3.), default=1.,
                     help='Phase A retry only: small stem LR multiplier, not a change to any Transformer block rate')
    args = cli.parse_args()
    if not 1 <= args.workers <= 20:
        cli.error('Choose between 1 and 20 decoding workers')
    os.umask(0o077)
    os.environ.setdefault('CUBLAS_WORKSPACE_CONFIG', ':4096:8')
    torch.set_num_threads(1)
    root = require_niu(args.private_experiment)
    if (root / 'qa/stage_b_once.json').exists():
        raise ValueError('Training and recipe tuning after the once-only blind phase is prohibited')
    if args.patch_lr_scale != 1.0 and not (root / 'qa/attempts/a1_retry_basis.json').is_file():
        raise ValueError('A documented Phase A failure is mandatory before using a retry recipe')
    with (root / '.fit.lock').open('a') as lock_file:
        fcntl.flock(lock_file.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        train(root, args.workers, args.patch_lr_scale)
