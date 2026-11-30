"""CUDA training and locked evaluation for the browser's four-corner model.

Run `python quad_train.py fit DATA_ROOT NEW_DIR`, then `python quad_train.py test
DATA_ROOT NEW_DIR`. DATA_ROOT is the original LiveCrop checkout, read-only.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import json
import math
from pathlib import Path
import struct
import time

import cv2
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

SIDE = 96
BATCH = 160
TRAIN_SEED = 28743
VAL_SEED = 63587
TEST_SEED = 127913
CORNERS = ((0, 0), (1, 0), (1, 1), (0, 1))
EVAL_MODES = ('mixed', 'weak_boundary', 'unbounded', 'clean')
# Make raw predictions residuals relative to an inset, not sigmoid-saturated
# corners. All eight entries have their own independent learned output.
BASE = (.12, .12, .88, .12, .88, .88, .12, .88)
OUT_SCALE = .25


def utc_now():
    return datetime.now(timezone.utc).isoformat()


def sha(data):
    return hashlib.sha256(data).hexdigest()


def write_json(path, value):
    path.write_text(json.dumps(value, indent=2, allow_nan=False) + '\n', encoding='utf8')


def source_manifests(root):
    ds = root / 'Datasets'
    bad = {line.split('\t')[0] for line in (ds / 'corrupt_images.txt').read_text().splitlines()}
    details = {}
    seen = set()
    for split in ('train', 'val', 'test'):
        raw = (ds / 'splits' / f'{split}.txt').read_bytes()
        names = raw.decode().splitlines()
        if len(names) != len(set(names)) or not seen.isdisjoint(names):
            raise ValueError('Source split manifests overlap')
        seen.update(names)
        paths = [ds / 'Unsplash' / 'proxy_640' / name for name in names if name not in bad]
        details[split] = (paths, {'manifest_sha256': sha(raw), 'manifest_count': len(names)})
    return details


def load_split(entry, seen, device):
    paths, details = entry

    def read(path):
        try:
            raw = path.read_bytes()
        except FileNotFoundError:
            return None
        frame = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
        if frame is None:
            return None
        thumb = cv2.resize(frame, (SIDE, SIDE), interpolation=cv2.INTER_AREA)
        return path.name, sha(thumb.tobytes()), cv2.cvtColor(thumb, cv2.COLOR_BGR2RGB)

    names, hashes, images = [], [], []
    with ThreadPoolExecutor(max_workers=12) as pool:
        for row in pool.map(read, paths):
            if row is None or row[1] in seen:
                continue
            name, digest, image = row
            seen.add(digest)
            names.append(name)
            hashes.append(digest)
            images.append(image)
    details.update(sources=len(images), excluded=details['manifest_count']-len(images),
                   used_manifest_sha256=sha(''.join(f'{n}\t{h}\n' for n, h in zip(names, hashes)).encode()))
    frames = torch.from_numpy(np.stack(images)).to(device).permute(0, 3, 1, 2)
    return frames, hashes


class QuadNet(nn.Module):
    def __init__(self):
        super().__init__()
        self.convs = nn.ModuleList(nn.Conv2d(a, b, 3, stride=2, padding=1, bias=False)
                                   for a, b in ((3, 12), (12, 20), (20, 24)))
        self.norms = nn.ModuleList(nn.BatchNorm2d(n) for n in (12, 20, 24))
        self.hidden = nn.Linear(6 * 6 * 24, 48)
        self.out = nn.Linear(48, 9)
        self.register_buffer('base', torch.tensor(BASE))
        nn.init.normal_(self.out.weight, std=.015)
        nn.init.zeros_(self.out.bias)

    def forward(self, image):
        x = F.avg_pool2d(image, 2) * 2 - 1
        for conv, norm in zip(self.convs, self.norms):
            x = F.relu(norm(conv(x)))
        # Use channel-last flattening to match the fast JS convolutions.
        x = x.permute(0, 2, 3, 1).reshape(x.shape[0], -1)
        out = self.out(F.relu(self.hidden(x)))
        return (self.base + out[:, :8] * OUT_SCALE).reshape(-1, 4, 2), out[:, 8]


def homography(q):
    """Map unit-square pixel-edge coordinates to the four corners in q."""
    x, y = q.unbind(-1)
    x0, x1, x2, x3 = x.unbind(1)
    y0, y1, y2, y3 = y.unbind(1)
    dx1, dx2, dx3 = x1-x2, x3-x2, x0-x1+x2-x3
    dy1, dy2, dy3 = y1-y2, y3-y2, y0-y1+y2-y3
    det = dx1*dy2-dx2*dy1
    g = (dx3*dy2-dx2*dy3)/det
    h = (dx1*dy3-dx3*dy1)/det
    return torch.stack((x1-x0+g*x1, x3-x0+h*x3, x0,
                        y1-y0+g*y1, y3-y0+h*y3, y0,
                        g, h, torch.ones_like(g)), 1).reshape(-1, 3, 3)


class Render:
    def __init__(self, device):
        self.device = device
        self.unit = torch.tensor(CORNERS, dtype=torch.float32, device=device)
        x = (torch.arange(SIDE, device=device, dtype=torch.float32) + .5) / SIDE
        y, x = torch.meshgrid(x, x, indexing='ij')
        self.xy1 = torch.stack((x, y, torch.ones_like(x)), 0).reshape(3, -1)

    def __call__(self, fg, bg, gen, mode='mixed'):
        n = len(fg)

        def rand(*shape):
            return torch.rand((n, *shape), device=self.device, generator=gen)

        fg, bg = fg.float() / 255, bg.float() / 255
        # Sample independent corner displacements around varied sizes/centres.
        # Combine affine rotation/skew with differential opposite-edge scale.
        angle = (rand(1) * 2 - 1) * .55
        angle *= torch.where(rand(1) < .22, .25, 1.)
        scale = .48 + .51 * rand(1, 2)
        local = (self.unit - .5) * scale
        lx, ly = local.unbind(-1)
        skew_x, skew_y = ((rand(2, 1) - .5)*.29).unbind(1)
        keystone_x, keystone_y = ((rand(2, 1) - .5)*.65).unbind(1)
        ax = lx*(1 + ly*keystone_x*2) + ly*skew_x
        ay = ly*(1 + lx*keystone_y*2) + lx*skew_y
        c, s = angle.cos(), angle.sin()
        q = torch.stack((ax*c-ay*s, ax*s+ay*c), -1) + (rand(4, 2)-.5)*.055
        span = q.amax(1, keepdim=True) - q.amin(1, keepdim=True)
        q = q * torch.minimum(torch.ones_like(span), .97/span).amin(2, keepdim=True)
        q = q - q.amin(1, keepdim=True)
        q = q + .009 + rand(1, 2) * (.982 - q.amax(1, keepdim=True))
        # Include an axis-only slice so its effect can be audited separately.
        axis = rand(1, 1) < .12
        lo, hi = q.amin(1, keepdim=True), q.amax(1, keepdim=True)
        q = torch.where(axis, lo + self.unit * (hi - lo), q)

        inv, _ = torch.linalg.inv_ex(homography(q))
        uv1 = (inv @ self.xy1).transpose(1, 2).reshape(-1, SIDE, SIDE, 3)
        denominator = uv1[..., 2:]
        denominator = torch.where(denominator.abs() < .02, .02, denominator)
        uv = uv1[..., :2] / denominator
        patch = F.grid_sample(fg, uv*2-1, padding_mode='reflection', align_corners=False)
        distance = torch.minimum(uv, 1 - uv).amin(3).unsqueeze(1)
        edge = (distance * SIDE * 1.15 + .5).clamp(0, 1)
        soft = (distance * SIDE * .17 + .5).clamp(0, 1)
        blur = F.avg_pool2d(F.avg_pool2d(bg, 6), 2).repeat_interleave(12, 2).repeat_interleave(12, 3)
        k = rand(1, 1, 1)
        single = rand(3, 1, 1)
        solid = single * (.3 + .7 * rand(1, 1, 1))
        carrier = torch.where(k < .23, solid, torch.where(k < .5, blur, bg))
        carrier = (carrier*(.48+.58*rand(1, 1, 1)) + (rand(3, 1, 1)-.5)*.2).clamp(0, 1)
        hard = edge*patch + (1-edge)*carrier
        mix = rand(1, 1, 1)*.36 + .22
        weak = soft*patch + (1-soft)*(patch*(1-mix) + carrier*mix)
        # For the ambiguity stress test, render an overscanned plane. All
        # pixels belong to the same transformed photograph. The target is an
        # interior square of the expanded plane with no boundary cue.
        unbounded_uv = (uv-.5) * .46 + .5
        unbounded = F.grid_sample(fg, unbounded_uv*2-1, padding_mode='border', align_corners=False)
        kinds = rand(1, 1, 1)
        if mode == 'mixed':
            # Train with full natural images and mildly warped full planes as
            # abstention examples; a user can still choose the rectangle ranker.
            positive = kinds < .73
            view = torch.where(kinds < .60, hard, torch.where(kinds < .73, weak,
                               torch.where(kinds < .84, unbounded, fg)))
        elif mode == 'weak_boundary':
            view, positive = weak, torch.ones_like(kinds, dtype=torch.bool)
        elif mode == 'unbounded':
            view, positive = unbounded, torch.ones_like(kinds, dtype=torch.bool)
        elif mode == 'clean':
            view, positive = fg, torch.zeros_like(kinds, dtype=torch.bool)
        else:
            raise ValueError(mode)
        # Make color and granularity unreliable carrier shortcuts. Validation
        # and test use the same definitions but independent original photos.
        deblur = F.avg_pool2d(view, 3, stride=1, padding=1, count_include_pad=False)
        blur_level = rand(1, 1, 1) * .48
        view = ((1-blur_level)*view + blur_level*deblur)
        view = ((view-.5)*(.70+.58*rand(1, 1, 1)) + .5 + (rand(3, 1, 1)-.5)*.18).clamp(0, 1)
        levels = 36 + (rand(1, 1, 1)*219).floor()
        view = ((view*levels).round()/levels*255).round() / 255
        return view, q, positive.reshape(n)


def sample_batches(frames, render, sl, seed, mode, shuffle):
    gen = torch.Generator(device=frames.device).manual_seed(seed)
    n = len(frames)
    i = torch.randperm(n, device=frames.device, generator=gen) if shuffle else torch.arange(n, device=frames.device)
    shift = torch.randint(1, n, (1,), device=frames.device, generator=gen)
    for batch in i.split(sl):
        yield render(frames[batch], frames[(batch+shift)%n], gen, mode)


def predictions(model, frames, render, seed, mode):
    model.eval()
    columns = []
    with torch.inference_mode():
        for x, q, positive in sample_batches(frames, render, BATCH, seed, mode, False):
            pred, logit = model(x)
            columns.append(tuple(item.cpu().numpy() for item in (pred, logit.sigmoid(), q, positive)))
    return [np.concatenate(items) for items in zip(*columns)]


def export(model):
    weights = []
    for conv, norm in zip(model.convs, model.norms):
        factor = norm.weight / torch.sqrt(norm.running_var + norm.eps)
        weights.extend(((conv.weight*factor[:, None, None, None]).permute(0, 2, 3, 1),
                        norm.bias - norm.running_mean*factor))
    for layer in (model.hidden, model.out):
        weights.extend((layer.weight, layer.bias))
    values = np.concatenate([w.detach().cpu().numpy().ravel() for w in weights]).astype('<f2')
    if not np.isfinite(values).all():
        raise ValueError('nonfinite weight')
    return b'LCQ1' + struct.pack('<I', len(values)) + values.tobytes()


class PackedNet(QuadNet):
    def __init__(self, blob):
        super().__init__()
        if blob[:4] != b'LCQ1' or len(blob) != 8 + 2*struct.unpack('<I', blob[4:8])[0]:
            raise ValueError('format')
        w = np.frombuffer(blob[8:], dtype='<f2').astype('f4')
        at = 0

        def read(shape):
            nonlocal at
            n = math.prod(shape)
            ret = torch.from_numpy(w[at:at+n].reshape(shape))
            at += n
            return ret

        self.norms = nn.ModuleList(nn.Identity() for _ in self.convs)
        with torch.no_grad():
            for conv in self.convs:
                o, i, h, k = conv.weight.shape
                conv.weight.copy_(read((o, h, k, i)).permute(0, 3, 1, 2))
                conv.bias = nn.Parameter(read((o,)))
            for layer in (self.hidden, self.out):
                layer.weight.copy_(read(tuple(layer.weight.shape)))
                layer.bias.copy_(read(tuple(layer.bias.shape)))
        if at != len(w):
            raise ValueError('unexpected trailing coefficients')


def fit(args, manifests, device):
    start = time.perf_counter()
    started = utc_now()
    if (args.run/'fit.json').exists() or (args.run/'best.f16').exists():
        raise FileExistsError('Choose a fresh run directory')
    args.run.mkdir(exist_ok=True, parents=True)
    seen = set()
    train, hash_train = load_split(manifests['train'], seen, device)
    print('train', manifests['train'][1], flush=True)
    val, hash_val = load_split(manifests['val'], seen, device)
    print('val', manifests['val'][1], flush=True)
    (args.run/'development-image-sha256.txt').write_text('\n'.join(hash_train+hash_val)+'\n')
    model = QuadNet().to(device, memory_format=torch.channels_last)
    render = Render(device)
    opt = torch.optim.AdamW(model.parameters(), lr=.0018, weight_decay=.01, fused=True)
    steps = args.epochs * math.ceil(len(train)/BATCH)
    schedule = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=.0018, total_steps=steps, pct_start=.16)
    history = []
    best = float('inf')
    for epoch in range(1, args.epochs+1):
        model.train()
        epoch_start = time.perf_counter()
        losses = []
        for view, q, positive in sample_batches(train, render, BATCH, TRAIN_SEED+epoch, 'mixed', True):
            opt.zero_grad(set_to_none=True)
            with torch.autocast('cuda', dtype=torch.bfloat16):
                predicted, logits = model(view)
                coordinate_loss = F.smooth_l1_loss(predicted, q, beta=.035, reduction='none').mean((1, 2))
                loss = (coordinate_loss * positive).sum()/positive.sum().clamp_min(1)
                loss += .11*F.binary_cross_entropy_with_logits(logits, positive.float())
            loss.backward()
            opt.step()
            schedule.step()
            losses.append(loss.detach())
        pred, confidence, target, positive = predictions(model, val, render, VAL_SEED, 'mixed')
        dist = np.linalg.norm(pred[positive] - target[positive], axis=-1).mean(1)
        binary_loss = -np.log(np.where(positive, confidence, 1-confidence).clip(1e-6)).mean()
        criterion = float(dist.mean() + .055*binary_loss)
        result = {'epoch':epoch, 'seconds':round(time.perf_counter()-epoch_start, 2),
                  'train_loss':float(torch.stack(losses).mean()), 'val_corner_error':float(dist.mean()),
                  'val_binary_logloss':float(binary_loss), 'selection_loss':criterion}
        print(json.dumps(result), flush=True)
        history.append(result)
        if criterion < best:
            best, best_epoch = criterion, epoch
            (args.run/'best.f16').write_bytes(export(model))
            torch.save(model.state_dict(), args.run/'best.pt')
    packed_data = (args.run/'best.f16').read_bytes()
    packed = PackedNet(packed_data).to(device, memory_format=torch.channels_last)
    _, confidence, _, _ = predictions(packed, val, render, VAL_SEED, 'clean')
    # Accept at most approximately 2% of clean development inputs. Freeze the
    # threshold, artifact digest and split manifests before opening test pixels.
    threshold = max(.50, float(np.quantile(confidence, .98, method='higher')))
    print('selected', best_epoch, 'threshold', threshold, 'SHA-256', sha(packed_data), flush=True)
    write_json(args.run/'fit.json', {'training_started_utc':started, 'training_end_utc':utc_now(),
               'elapsed_seconds_including_decoding':round(time.perf_counter()-start, 2),
               'device':torch.cuda.get_device_name(), 'torch':str(torch.__version__), 'cuda':torch.version.cuda,
               'parameters':sum(w.numel() for w in model.parameters()), 'bytes':len(packed_data),
               'sha256':sha(packed_data), 'epochs':args.epochs, 'batch_size':BATCH, 'selected_epoch':best_epoch,
               'val_contour_gate':threshold, 'train_seed':TRAIN_SEED, 'validation_render_seed':VAL_SEED,
               'test_render_seed':TEST_SEED, 'test_render_modes':list(EVAL_MODES), 'history':history,
               'splits':{k:v[1] for k,v in manifests.items()}})


def sigmoid_box(q):
    lo, hi = q.min(1), q.max(1)
    return np.stack((lo, np.stack((hi[:, 0], lo[:, 1]), 1), hi, np.stack((lo[:, 0], hi[:, 1]), 1)), 1)


def convex(q):
    edge = np.roll(q, -1, axis=1) - q
    next_edge = np.roll(edge, -1, axis=1)
    cross = edge[..., 0]*next_edge[..., 1] - edge[..., 1]*next_edge[..., 0]
    return np.all(cross > 1e-5, axis=1) & np.all((q >= -.05) & (q <= 1.05), axis=(1, 2))


def ordinal(q):
    # Magnitudes of affine and genuine projective deformation in normalized
    # coordinates. Nonzero diagonal-midpoint separation implies nonparallelism.
    edge = np.roll(q, -1, axis=1) - q
    roll = np.arctan2(edge[:, 0, 1], edge[:, 0, 0])*180/np.pi
    projective = np.linalg.norm((q[:, 0] + q[:, 2] - q[:, 1] - q[:, 3]) / 2, axis=1)
    return roll, projective


def errors(pred, target):
    if not len(target):
        return None
    dist = np.linalg.norm(pred-target, axis=-1).mean(1)
    ious = []
    for a, b in zip(pred, target):
        if not convex(a[None])[0]:
            ious.append(0.)
            continue
        overlap, _ = cv2.intersectConvexConvex(a.astype('f4'), b.astype('f4'))
        union = cv2.contourArea(a.astype('f4'))+cv2.contourArea(b.astype('f4'))-overlap
        ious.append(float(np.clip(overlap/union if union > 1e-9 else 0., 0., 1.)))
    return {'n':len(target), 'corner_distance_mean':float(dist.mean()),
            'corner_distance_median':float(np.median(dist)), 'corner_distance_p90':float(np.quantile(dist, .9)),
            'mean_polygon_iou':float(np.mean(ious)), 'mean_corner_distance_le_0_05':float((dist <= .05).mean())}


def score_mode(p, z, q, positive, cutoff):
    safe = convex(p) & convex(np.clip(p, 0., 1.))
    p = np.clip(p, 0., 1.)
    accepted = (z >= cutoff) & safe
    pp, qq = p[positive], q[positive]
    if not len(qq):
        return {'n':len(q), 'positive_n':0, 'accepted_n':int(accepted.sum()), 'accepted_fraction':float(accepted.mean())}
    roll_p, persp_p = ordinal(pp)
    roll_q, persp_q = ordinal(qq)
    rotated = np.abs(roll_q) >= 12
    projective = persp_q >= .04
    unit = np.broadcast_to(np.array(CORNERS, 'f4'), qq.shape)
    centered = unit*.76 + .12
    kept = accepted[positive]
    return {'n':len(q), 'positive_n':len(qq), 'negative_n':int((~positive).sum()),
            'raw_valid_fraction':float(safe.mean()), 'positive_accepted_fraction':float(kept.mean()),
            'negative_accepted_fraction':float(accepted[~positive].mean()) if not positive.all() else None,
            'all_positive':errors(pp, qq), 'accepted_positive':errors(pp[kept], qq[kept]),
            'rotated_ge_12deg':errors(pp[rotated], qq[rotated]), 'projective_ge_0_04':errors(pp[projective], qq[projective]),
            'rotation_abs_error_deg':float(np.abs(roll_p-roll_q).mean()),
            'projective_midpoint_abs_error':float(np.abs(persp_p-persp_q).mean()),
            'existing_style_baselines':{'full_frame':errors(unit, qq), 'fixed_centered':errors(centered, qq),
                                      'oracle_axis_aligned_tight_bbox':errors(sigmoid_box(qq), qq)}}


def test(args, manifests, device):
    start = time.perf_counter()
    output = args.run/'evaluation.json'
    if output.exists():
        raise FileExistsError(output)
    fit = json.loads((args.run/'fit.json').read_text())
    if any(fit['splits'][k]['manifest_sha256'] != v[1]['manifest_sha256'] for k,v in manifests.items()):
        raise ValueError('Split manifest changed since fit')
    if TEST_SEED != fit['test_render_seed'] or list(EVAL_MODES) != fit['test_render_modes']:
        raise ValueError('Test rendering protocol changed since fit')
    blob = (args.run/'best.f16').read_bytes()
    if sha(blob) != fit['sha256']:
        raise ValueError('Artifact changed since fit')
    development_hashes = set((args.run/'development-image-sha256.txt').read_text().splitlines())
    frames, _ = load_split(manifests['test'], development_hashes, device)
    render = Render(device)
    cutoff = fit['val_contour_gate']
    packed = PackedNet(blob).to(device, memory_format=torch.channels_last)
    native = QuadNet().to(device, memory_format=torch.channels_last)
    native.load_state_dict(torch.load(args.run/'best.pt', map_location=device, weights_only=True))
    results = {}
    for i, mode in enumerate(EVAL_MODES):
        seed = TEST_SEED+i*1000003
        a, z, q, pos = predictions(packed, frames, render, seed, mode)
        b, z_native, _, _ = predictions(native, frames, render, seed, mode)
        results[mode] = score_mode(a, z, q, pos, cutoff)
        results[mode]['fp16_parity'] = {'max_coordinate_abs_diff':float(np.max(np.abs(a-b))),
                                       'max_gate_abs_diff':float(np.max(np.abs(z-z_native))),
                                       'gate_disagreements':int(np.sum((z >= cutoff) != (z_native >= cutoff)))}
    # Use actual held-out scenes for cross-runtime numeric checks. Only the
    # first 3 are transferred as transient fixtures; no image bytes are shipped.
    view, _, positive = next(sample_batches(frames, render, BATCH, TEST_SEED, 'mixed', False))
    ix = torch.cat((torch.where(positive)[0][:3], torch.where(~positive)[0][:2]))
    png = []
    with torch.inference_mode():
        coords, logits = packed(view[ix])
    for image in (view[ix].permute(0, 2, 3, 1)*255).round().byte().cpu().numpy():
        frame = cv2.cvtColor(image, cv2.COLOR_RGB2BGR)
        png.append(cv2.imencode('.png', frame)[1].tobytes().hex())
    write_json(args.run/'parity.json', {'png_hex':png, 'quad':coords.flatten(1).tolist(), 'confidence':logits.sigmoid().tolist()})
    write_json(output, {'finished_utc':utc_now(), 'elapsed_seconds':round(time.perf_counter()-start, 2),
                        'artifact_sha256':sha(blob), 'split':manifests['test'][1], 'gate':cutoff, 'modes':results})
    for mode, row in results.items():
        print(mode, row.get('all_positive'), row.get('positive_accepted_fraction', row.get('accepted_fraction')), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('fit', 'test'))
    parser.add_argument('root', type=Path)
    parser.add_argument('run', type=Path)
    parser.add_argument('--epochs', type=int, default=16)
    args = parser.parse_args()
    cv2.setNumThreads(1)
    torch.set_num_threads(2)
    torch.manual_seed(TRAIN_SEED)
    torch.backends.cudnn.benchmark = False
    # Both test models use FP32 arithmetic with TF32 disabled.
    torch.backends.cuda.matmul.allow_tf32 = False
    torch.backends.cudnn.allow_tf32 = False
    if not torch.cuda.is_available():
        raise RuntimeError('CUDA is required for this training and evaluation script')
    if args.epochs < 2:
        parser.error('--epochs must be at least 2')
    print(utc_now(), args.action, torch.cuda.get_device_name(), flush=True)
    (fit if args.action == 'fit' else test)(args, source_manifests(args.root), torch.device('cuda'))
