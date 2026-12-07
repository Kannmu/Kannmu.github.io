#!/usr/bin/env python3
"""Fit and compare two private MobileNet candidates using only admitted development sources."""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
import copy
import fcntl
import json
from math import ceil, cos, pi
import os
from pathlib import Path
import random
import time

import numpy as np
from PIL import Image, ImageFilter, ImageOps
from scipy.stats import rankdata, spearmanr
import torch
from torch.utils.data import DataLoader, Dataset

from common import PRETRAIN_SHA256, PRETRAIN_TAG, SEED, admissible, load, pretrained, private_input_path, require_root, rows, save_json, sha, utc
from network import PhotoRank, combined
from photo import SIDE, letterbox, prepare, view

CHECK_OUTPUT = ('avt', 'commons_test', 'koniq10k')
A_REAL, A_SOFT, Q_REAL, Q_CLEAR, Q_BLUR = range(5)
QUALITY_WEIGHTS = (0., .35, .70)


def admitted_supervision(root):
    frozen = root / 'qa/train_input_selection.json'
    manifest_name = load(frozen)['supervised_file'] if frozen.is_file() else 'supervised.jsonl'
    if manifest_name not in ('supervised.jsonl', 'avt_supervised.jsonl'):
        raise ValueError('Admit only the explicit nonblind supervision manifests')
    p = root / 'data' / manifest_name
    receipt = load(p.with_name(p.stem + '_audit.json'))
    if (receipt['status'] != 'ADMITTED' or receipt['manifest_sha256'] != sha(p)
            or receipt['blind_intersections'] != {d: 0 for d in CHECK_OUTPUT}
            or receipt['opaque_source_id_intersections'] != {d: 0 for d in CHECK_OUTPUT}):
        raise ValueError('Supervised cohort lacks independent blind isolation or immutable admission')
    found = list(map(admissible, rows(p)))
    groups = {r['group'] for r in found if r['split'] == 'train'}
    hashes = {r['sha256'] for r in found if r['split'] == 'train'}
    for r in found:
        private_input_path(root, r)
        if r['split'] == 'dev' and (r['group'] in groups or r['sha256'] in hashes):
            raise ValueError('Any dev/train group or SHA collision is a hard integrity failure')
    return found, receipt


def admitted_pseudo(root, supervised):
    p = root / 'data/pseudo_appeal.jsonl'
    receipt = load(root / 'data/teacher_report.json')
    if receipt['status'] != 'READY' or receipt['hashes']['pseudo_appeal_sha256'] != sha(p):
        raise ValueError('Teacher report does not bind the exact pseudo target rows')
    # The independent exact-file audit comes from the full admitted strict corpus;
    # every pseudo row is rebound to its audit below, not trusted as a file path.
    legacy = root.parent / 'manifests/manifest_train.jsonl'
    old_audit = load(legacy.with_name('dataset_audit.json'))
    if old_audit['manifest_train_sha256'] != sha(legacy) or any(old_audit['blind_sha256_intersections'].values()):
        raise ValueError('Pseudo-label source is not the previously admitted SHA-audited corpus')
    prior = {r['id']: r for r in rows(legacy)}
    used = {r['sha256'] for r in supervised}
    selected = []
    for record in map(admissible, rows(p)):
        src = prior.get(record['id'])
        if (not src or any(record[k] != src[k] for k in ('id', 'domain', 'group', 'path', 'sha256'))
                or record['split'] != 'train' or record['axis'] != 'appeal'):
            raise ValueError('Unknown photo or unbound pseudo target')
        if record['sha256'] not in used:
            selected.append(record)
            used.add(record['sha256'])
    if len(selected) < 4000 or len({r['group'] for r in selected}) < 2000:
        raise ValueError('Too little distinct admitted pseudo supervision')
    return selected, receipt


def source_for_pairs(root, supervised, n=1000):
    # Opt-in, explicitly synthetic absolute blur cues. Never used as appeal targets.
    p = root.parent / 'manifests/manifest_train.jsonl'
    a = load(p.with_name('dataset_audit.json'))
    if a['manifest_train_sha256'] != sha(p) or any(a['blind_sha256_intersections'].values()):
        raise ValueError('Invalid photo-only source for technical pairs')
    forbidden = {r['sha256'] for r in supervised}
    available = {}
    for r in rows(p):
        if r['sha256'] not in forbidden:
            available.setdefault(r['sha256'], r)
    plan = random.Random(SEED + 99).sample(list(available.values()), n)
    return [dict(r, split='train', axis='quality', target=0.) for r in plan]


class Images(Dataset):
    def __init__(self, examples):
        self.examples = examples

    def __len__(self):
        return len(self.examples)

    def __getitem__(self, key):
        index, seed, kind = key
        row = self.examples[index]
        if kind >= Q_CLEAR or kind < 0:
            target = 0.
        else:
            target = float(row['target'])
        raw = Path(row['path']).read_bytes()
        import hashlib
        if hashlib.sha256(raw).hexdigest() != row['sha256']:
            raise ValueError(f'Admitted image bytes changed: {row["id"]}')
        if kind < 0:
            return torch.from_numpy(prepare(raw)), index
        rng = random.Random(seed)
        model_noise = rng.random()
        # Modest native sampling differences do not alter the photographic label.
        kernel = Image.Resampling.BILINEAR if model_noise < .62 else Image.Resampling.BICUBIC if model_noise < .84 else Image.Resampling.BOX
        fitted, origin = view(raw, faster_decode=rng.random() < .75, resample=kernel)
        x, y = origin
        try:
            if rng.random() < .50:
                next_image = ImageOps.mirror(fitted)
                fitted.close()
                fitted = next_image
                x = SIDE - fitted.width - x
            if kind == Q_BLUR:
                next_image = fitted.filter(ImageFilter.GaussianBlur(radius=rng.uniform(.55, 1.65)))
                fitted.close()
                fitted = next_image
            pixel = letterbox(fitted, (x, y))
        finally:
            fitted.close()
        return torch.from_numpy(pixel), target, kind, index


def stratified_draw(indices, rng, n, examples):
    pools = defaultdict(list)
    for index in indices:
        pools[examples[index]['domain']].append(index)
    order = sorted(pools)
    if not order:
        return []
    return [rng.choice(pools[order[j % len(order)]]) for j in range(n)]


def batches_for(rows_all, groups, epoch, mode):
    rng = random.Random(SEED + epoch * 1093)
    ap, soft, tech, source = groups
    soft_order = list(soft)
    rng.shuffle(soft_order)
    steps = ceil(len(soft_order) / 64) if mode == 'distilled' else max(12, ceil(len(ap) / 32))
    for step in range(steps):
        hcount = 24 if mode == 'distilled' else 48
        subset = [(i, rng.getrandbits(63), A_REAL) for i in stratified_draw(ap, rng, hcount, rows_all)]
        rng.shuffle(subset)
        subset += [(i, rng.getrandbits(63), A_SOFT) for i in soft_order[64 * step:64 * (step+1)]]
        if tech:
            # Keep authentic blur classes even, letting paired loss handle ordering.
            technical_parts = [[i for i in tech if float(rows_all[i]['target']) >= .5],
                               [i for i in tech if float(rows_all[i]['target']) < .5]]
            chosen = [rng.choice(v) for v in technical_parts for _ in range(8) if v]
            subset += [(i, rng.getrandbits(63), Q_REAL) for i in chosen]
        picks = [(i, rng.getrandbits(63)) for i in rng.sample(source, 8)]
        subset += [(i, seed, tag) for tag in (Q_CLEAR, Q_BLUR) for i, seed in picks]
        yield subset


def rank_loss(logit, y, distinct_domain_mask):
    delta_y = y[:, None] - y[None, :]
    pair = (delta_y >= .085) & distinct_domain_mask
    delta = logit[:, None] - logit[None, :]
    weights = pair * delta_y.clamp(min=0)
    return (torch.nn.functional.softplus(-delta) * weights).sum() / weights.sum().clamp(min=1e-5)


def training_loss(a, q, y, kind, domains):
    h = kind == A_REAL
    raw = torch.nn.functional.smooth_l1_loss(a[h].sigmoid(), y[h], beta=.075)
    # Pairs stay within the same rating domain. Do not rank two distinct curation sources as classes.
    same = domains[h]
    raw += .07 * rank_loss(a[h], y[h], same[:, None] == same[None, :])
    soft = kind == A_SOFT
    if bool(soft.any()):
        raw += .8 * torch.nn.functional.smooth_l1_loss(a[soft].sigmoid(), y[soft], beta=.075)
        raw += .035 * rank_loss(a[soft], y[soft], torch.ones((int(soft.sum()),) * 2, dtype=torch.bool, device=y.device))
    technical = kind == Q_REAL
    if bool(technical.any()):
        raw += .055 * torch.nn.functional.binary_cross_entropy_with_logits(q[technical], y[technical]*.9 + .05)
    raw += .045 * torch.nn.functional.softplus(.50 + q[kind == Q_BLUR] - q[kind == Q_CLEAR]).mean()
    return raw


def numbers(labels, values, areas, owners):
    sub = {}
    raw = np.asarray(labels)
    pred = np.asarray(values)
    d = np.asarray(areas)
    groups = np.asarray(owners)
    for src in sorted(set(areas)):
        choose = d == src
        y, z, grp = raw[choose], pred[choose], groups[choose]
        spearman = (float(spearmanr(y, z).statistic) if len(y) >= 3 and np.ptp(y) and np.ptp(z) else None)
        a, b = np.where((y[:, None] - y[None, :] >= .10 - 1e-12) & (grp[:, None] != grp[None, :]))
        agreement = np.sign(z[a] - z[b]) / 2. + .5
        sub[src] = {'n': len(y), 'spearman': spearman, 'strong_pairs': len(a),
                    'strong_pair_accuracy': float(agreement.mean()) if len(a) else None}
    usable = [x['spearman'] for x in sub.values() if x['spearman'] is not None]
    strong = [x['strong_pair_accuracy'] for x in sub.values() if x['strong_pair_accuracy'] is not None]
    if not usable:
        raise ValueError('No informative real human appeal development signal')
    return {'macro_spearman': float(np.mean(usable)), 'macro_strong_pair': float(np.mean(strong)) if strong else None,
            'domains': sub, 'score_std': float(np.std(pred)), 'iqr': float(np.ptp(np.quantile(pred, [.25, .75])))}


def validation_metrics(precomputed, model, records):
    canvas = [torch.from_numpy(prepare(Path(r['path']).read_bytes())) for r in records] if precomputed is None else precomputed
    a, q = [], []
    model.eval()
    with torch.inference_mode():
        for start in range(0, len(canvas), 32):
            aa, qq = model(torch.stack(canvas[start:start+32]).cuda())
            a.append(aa.cpu()); q.append(qq.cpu())
    a, q = torch.cat(a), torch.cat(q)
    sa = np.array([r['axis'] == 'appeal' for r in records])
    heldout = [r for r in records if r['axis'] == 'appeal']
    masks = ([[r['target'] for r in heldout], [r['domain'] for r in heldout], [r['group'] for r in heldout]])
    results = []
    quality_stats = {}
    for src in sorted({r['domain'] for r in records if r['axis'] == 'quality'}):
        sel = [i for i, r in enumerate(records) if r['axis'] == 'quality' and r['domain'] == src]
        y = np.array([records[i]['target'] for i in sel])
        z = q.numpy()[sel]
        if set(y) == {0., 1.}:
            p, n = int(y.sum()), len(y) - int(y.sum())
            quality_stats[src] = {'n': len(y), 'roc_auc': float((rankdata(z)[y == 1].sum() - p*(p+1)/2)/(p*n))}
        else:
            quality_stats[src] = {'n': len(y)}
    for contribution in QUALITY_WEIGHTS:
        pred = combined(a, q, contribution).numpy()[sa]
        metrics = numbers(masks[0], pred, masks[1], masks[2])
        results.append({'contribution': contribution, 'metrics': metrics})
    # Require virtually the same aesthetic rank before letting technical quality break ties.
    # If two contributions correlate identically, favor smaller, less prescriptive weighting.
    result = min((x for x in results if x['metrics']['macro_spearman'] >= results[0]['metrics']['macro_spearman'] - .01),
                 key=lambda x: (-x['metrics']['macro_spearman'], -(x['metrics']['macro_strong_pair'] or -1), x['contribution']))
    return result | {'contributions_tested': results, 'quality_dev': quality_stats}


def save_pt(path, payload):
    temp = path.with_suffix('.next')
    torch.save(payload, temp)
    temp.replace(path)


def fit(root, mode, workers):
    if not torch.cuda.is_available() or 'RTX 5080' not in torch.cuda.get_device_name() or not torch.cuda.is_bf16_supported():
        raise RuntimeError('Practical training requires RTX 5080 CUDA BF16 on Niu-Lab')
    data, cohort = admitted_supervision(root)
    if mode == 'distilled':
        pseudo, teacher = admitted_pseudo(root, data)
    else:
        pseudo, teacher = [], None
    real = [r for r in data if r['split'] == 'train']; dev = [r for r in data if r['split'] == 'dev']
    pair_src = source_for_pairs(root, data)
    examples = real + pseudo + pair_src
    human_idx = [i for i, r in enumerate(real) if r['axis'] == 'appeal']
    tech_idx = [i for i, r in enumerate(real) if r['axis'] == 'quality']
    pseudo_idx = list(range(len(real), len(real) + len(pseudo)))
    pair_idx = list(range(len(real) + len(pseudo), len(examples)))
    groups = human_idx, pseudo_idx, tech_idx, pair_idx
    encode_domain = {x: j for j, x in enumerate(sorted(set(r['domain'] for r in examples)))}
    device_domain = torch.tensor([encode_domain[r['domain']] for r in examples], device='cuda')
    if len(human_idx) < 100 or len([r for r in dev if r['axis'] == 'appeal']) < 50:
        raise ValueError('Human-fit recipe requires both authentic train and dev cohorts')
    epochs = 18 if mode == 'direct' else 12
    out = root / 'artifacts' / 'training'
    out.mkdir(mode=0o700, exist_ok=True)
    ck_path = out / (mode + '.pt'); report_path = out / (mode + '.json')
    pins = {'cohort_sha256': cohort['manifest_sha256'], 'student_pretrained_sha256': PRETRAIN_SHA256,
            'teacher_report_sha256': sha(root / 'data/teacher_report.json') if teacher else None,
            'pseudo_sha256': sha(root / 'data/pseudo_appeal.jsonl') if teacher else None,
            'source_sha256': {name: sha(Path(__file__).with_name(name)) for name in ('train.py','network.py','photo.py')}}
    if ck_path.is_file() and report_path.is_file():
        note = load(report_path)
        if note['inputs'] != pins or note['checkpoint_sha256'] != sha(ck_path):
            raise ValueError('Stale training candidate; preserve prior experiment rather than overwrite')
        print(json.dumps({'reuse': mode, 'metrics': note['selected']['metrics']}, ensure_ascii=False), flush=True)
        return
    torch.manual_seed(SEED)
    random.seed(SEED)
    np.random.seed(SEED)
    torch.cuda.manual_seed_all(SEED)
    torch.set_float32_matmul_precision('highest')
    torch.backends.cudnn.benchmark = False
    torch.backends.cudnn.conv.fp32_precision = 'ieee'
    model = PhotoRank(pretrained(root)).cuda().to(memory_format=torch.channels_last)
    ema = copy.deepcopy(model).eval().requires_grad_(False)
    heads = [p for name,p in model.named_parameters() if not name.startswith('backbone.')]
    body = list(model.backbone.parameters())
    optimizer = torch.optim.AdamW([{'params': body, 'lr': 7e-5}, {'params': heads,'lr': 6e-4}], weight_decay=.02, foreach=True)
    lrs = [7e-5, 6e-4]
    steps = list(len(list(batches_for(examples, groups, e, mode))) for e in range(epochs))
    todo = sum(steps); step = 0
    start = time.monotonic()
    counts = Counter((r['domain'],r['split'],r['axis']) for r in data)
    cursor = [0]

    class Plan:
        def __len__(self): return steps[cursor[0]]
        def __iter__(self): return batches_for(examples, groups, cursor[0], mode)

    dataset = Images(examples)
    fit_loader = DataLoader(dataset, batch_sampler=Plan(), num_workers=workers, persistent_workers=True, pin_memory=True,
                            multiprocessing_context='fork', prefetch_factor=2)
    canvases = []
    for r in dev:
        if sha(r['path']) != r['sha256']:
            raise ValueError('Dev photo has been modified')
        canvases.append(torch.from_numpy(prepare(r['path'])))
    hist, best, best_rank = [], None, (-1,-1)
    for epoch in range(epochs):
        cursor[0] = epoch
        model.train()
        if mode == 'direct':
            for mod in model.modules():
                if isinstance(mod, torch.nn.modules.batchnorm._BatchNorm):
                    mod.eval()
        meter = torch.zeros((), device='cuda'); warm = max(6, int(.10 * todo))
        for pixels, labels, tags, ids in fit_loader:
            labels = labels.to('cuda', dtype=torch.float32, non_blocking=True); tags = tags.cuda(non_blocking=True)
            domains = device_domain[ids.cuda(non_blocking=True)]
            rate = (step + 1)/warm if step < warm else .15 + .85 * (.5 * (1 + cos(pi*(step-warm)/max(1,todo-warm))))
            for group, base in zip(optimizer.param_groups, lrs): group['lr'] = rate * base
            optimizer.zero_grad(set_to_none=True)
            with torch.autocast('cuda', dtype=torch.bfloat16):
                a, q = model(pixels.cuda(non_blocking=True))
            loss = training_loss(a.float(), q.float(), labels, tags, domains)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.5, error_if_nonfinite=True)
            optimizer.step(); step += 1
            with torch.no_grad():
                torch._foreach_lerp_(list(ema.parameters()), list(model.parameters()), .020 if mode == 'direct' else .008)
                for src, dst in zip(model.buffers(), ema.buffers()): dst.copy_(src)
                meter += loss.detach()
        result = validation_metrics(canvases, ema, dev)
        info = result | {'epoch': epoch+1, 'mean_loss': float(meter/steps[epoch]), 'elapsed_s': time.monotonic()-start}
        key = (info['metrics']['macro_spearman'], info['metrics']['macro_strong_pair'] or -1.)
        if key > best_rank:
            best_rank, best = key, info
            save_pt(ck_path, {'arch': PRETRAIN_TAG, 'side': SIDE, 'model': {k: v.cpu() for k,v in ema.state_dict().items()},
                              'contribution': info['contribution'], 'epoch': epoch+1, 'mode': mode, 'inputs': pins})
        hist.append(info)
        print(json.dumps({'candidate': mode, 'epoch': epoch+1, 'loss': info['mean_loss'], 'dev': info['metrics'],
                          'technical': info['quality_dev'], 'elapsed_s': info['elapsed_s']}, ensure_ascii=False), flush=True)
    note = {'mode': mode,'epochs_completed': epochs,'checkpoint_sha256': sha(ck_path),'selected': best,
            'data_counts': {':'.join(k): v for k,v in sorted(counts.items())}, 'teacher_target_total': len(pseudo),
            'synthetic_blur_only_quality_pairs_source_count': len(pair_src), 'inputs': pins, 'history': hist, 'created_utc': utc(),
            'device': torch.cuda.get_device_name(), 'peak_device_bytes': torch.cuda.max_memory_allocated()}
    save_json(report_path, note)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('root', type=Path)
    cli.add_argument('mode', choices=('direct','distilled'))
    cli.add_argument('--workers', type=int, default=8, choices=range(1,17), metavar='1–16')
    args = cli.parse_args()
    os.umask(0o077)
    torch.set_num_threads(1)
    root = require_root(args.root)
    if (root / 'qa/stage_b_once.json').exists() or (root / 'qa/release_lock.json').exists():
        raise ValueError('No fitting after final model seal')
    with (root / '.cuda.lock').open('a') as lock:
        fcntl.flock(lock.fileno(), fcntl.LOCK_EX)
        fit(root, args.mode, args.workers)
