"""LiveCrop automatic composition: train on appearance, evaluate after freezing.

  python auto_train.py fit EXISTING_LIVECROP NEW_RUN
  python auto_train.py test EXISTING_LIVECROP RUN

Requires CUDA PyTorch, OpenCV, NumPy. The data root is opened read-only.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
import struct
import time

import cv2
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

SIDE, GRID, NFEAT, HIDDEN = 40, 5, 20, 64
DIM = GRID * GRID * NFEAT + 1
SEED = 93317
FLAVORS = ('crop', 'rotation', 'perspective')
VARIANTS = {'joint': (1., 1.), 'weak_only': (1., 0.), 'human_only': (0., 1.)}
EPOCHS = 32
CELLS = ((np.arange(SIDE) % SIDE) // (SIDE // GRID))[None, :] + GRID * (np.arange(SIDE) // (SIDE // GRID))[:, None]
UV = (np.arange(SIDE, dtype=np.float32) + .5) / SIDE
U, V = np.meshgrid(UV, UV)
CORNERS = np.array(((0, 0), (1, 0), (1, 1), (0, 1)), np.float32)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def write_json(path, obj):
    path.write_text(json.dumps(obj, indent=2, allow_nan=False)+'\n', encoding='utf8')


def seed(name):
    return int.from_bytes(hashlib.sha256(name.encode()).digest()[:8], 'little') ^ SEED


def features(rgb, ratio):
    """Fixed cost appearance descriptor; the only non-pixel input is displayed aspect ratio."""
    r, g, b = rgb.astype('f4').transpose(2, 0, 1) / 255
    l = r*.299 + g*.587 + b*.114
    padded = np.pad(l, 2, mode='edge')
    m = slice(2, SIDE+2)
    dx = (padded[m, 3:SIDE+3]-padded[m, 1:SIDE+1])*.5
    dy = (padded[3:SIDE+3, m]-padded[1:SIDE+1, m])*.5
    cx = (padded[m, 4:SIDE+4]-padded[m, :SIDE])*.5
    cy = (padded[4:SIDE+4, m]-padded[:SIDE, m])*.5
    # Keep both norm grids and physical directional energy. A gentle edge power
    # weights structure over low-level resampling noise without thresholding.
    ax, ay = np.abs(dx), np.abs(dy)
    mag = np.hypot(dx, dy)
    a = np.mod(np.arctan2(dy, dx) * np.float32(8/np.pi), 8)
    streams = (l, l*l, np.maximum(np.maximum(r, g), b)-np.minimum(np.minimum(r, g), b),
               r-g, b-g, ax, ay, np.abs(cx), np.abs(cy), mag*mag,
               np.abs(l-padded[m, 3:SIDE+3]-padded[3:SIDE+3, m]+padded[3:SIDE+3, 3:SIDE+3]),
               np.abs(l-l.mean()))
    buf = [np.bincount(CELLS.ravel(), v.ravel(), minlength=GRID*GRID) for v in streams]
    for k in range(8):
        d = np.abs(a-k)
        w = np.maximum(0, 1-np.minimum(d, 8-d))*mag
        buf.append(np.bincount(CELLS.ravel(), w.ravel(), minlength=GRID*GRID))
    values = np.empty(DIM, np.float32)
    values[:-1] = np.stack(buf, 1).reshape(-1) / (SIDE//GRID)**2
    values[-1] = np.log(np.clip(ratio, 1/4, 4))
    return values


def read_rgb(path):
    image = cv2.imread(str(path), cv2.IMREAD_COLOR | cv2.IMREAD_IGNORE_ORIENTATION)
    if image is None:
        return None
    return cv2.cvtColor(image, cv2.COLOR_BGR2RGB)


def softened(rgb):
    h, w = rgb.shape[:2]
    k = min(1, 144/max(h, w), 96/min(h, w))
    return cv2.resize(rgb, (max(2, round(w*k)), max(2, round(h*k))), interpolation=cv2.INTER_AREA)


def render(image, quad):
    """Unit-square pixel edges -> physical source pixel edges, sampled at output cell centers."""
    h, w = image.shape[:2]
    quad = quad.astype(np.float32)
    if not (np.all(quad >= 0) and np.all(quad <= 1)):
        raise ValueError('attempted out-of-bounds photo view')
    z = cv2.getPerspectiveTransform(CORNERS, quad).astype('f4')
    d = z[2, 0]*U+z[2, 1]*V+1
    if np.any(d <= 0):
        raise ValueError('invalid projective denominator')
    x = (z[0, 0]*U+z[0, 1]*V+z[0, 2])*w/d-.5
    y = (z[1, 0]*U+z[1, 1]*V+z[1, 2])*h/d-.5
    if x.min() < -1e-4 or x.max() > w-1+1e-4 or y.min() < -1e-4 or y.max() > h-1+1e-4:
        raise ValueError('bilinear footprint samples beyond the photograph')
    return cv2.remap(image, x, y, cv2.INTER_LINEAR)


def rect(center, w, h):
    return np.asarray(center) + (CORNERS-.5)*[w, h]


def inset(p, shape, center):
    """Fit around a matched center with a real 1.5-pixel source margin."""
    h, w = shape[:2]
    edge = np.array([1.5/w, 1.5/h])
    radius = np.maximum(np.abs(p.min(0)), np.abs(p.max(0)))
    factor = min(1, np.min(np.minimum(center-edge, 1-edge-center) / radius))
    return center + p*factor, factor


def photo_views(image, ratio, rng):
    # Same ratio and source in every pair; jitter removes a fixed center shortcut.
    center = .5 + rng.uniform(-.025, .025, 2)
    w, h = 1-rng.uniform(.025, .12, 2)
    local = rect((0, 0), w, h)
    positive, size = inset(local, image.shape, center)
    target_ratio = ratio*w/h
    # Negative is an often-destructive but real off-center crop, not a fabricated canvas.
    csize = rng.uniform(.41, .78)
    ccenter = .5 + rng.choice([-1, 1], size=2)*rng.uniform(.15, .43, 2)*(1.1-csize)
    crop, _ = inset(local*csize, image.shape, ccenter)
    h0, w0 = image.shape[:2]
    # Angles computed in physical space, rather than in stretched square coordinates.
    angle = rng.choice([-1, 1])*rng.uniform(.075, .32)
    sin, cos = math.sin(angle), math.cos(angle)
    x, y = (local * [w0, h0]).T
    turned = np.stack((x*cos-y*sin, x*sin+y*cos), 1)/[w0, h0]
    rotated, size_rot = inset(turned, image.shape, center)
    # Compare at matched nominal scale to make zoom alone insufficient to rank roll.
    roll_control = center + local*min(size, size_rot)*rng.uniform(.94, 1.)
    # Independent horizontal and vertical differential magnification, exactly projective.
    p, q = rng.choice([-1, 1], 2)*rng.uniform(.045, .25, 2)
    local_centered = CORNERS*2-1
    keys = local / (1 + p*local_centered[:, :1] + q*local_centered[:, 1:])
    keys -= (keys.min(0)+keys.max(0))*.5
    warped, size_key = inset(keys, image.shape, center)
    # Normalize approximate quad area for the undeformed comparator.
    area = abs(np.dot(keys[:, 0], np.roll(keys[:, 1], 1))-np.dot(keys[:, 1], np.roll(keys[:, 0], 1)))*.5
    key_size = min(size, size_key*math.sqrt(area/(w*h)))
    key_control = center + local*key_size*rng.uniform(.94, 1.)
    out = [features(render(image, quad), target_ratio) for quad in
           (positive, crop, roll_control, rotated, key_control, warped)]
    return np.stack(out).reshape(3, 2, DIM)


def split_manifest(ds, split):
    raw = (ds/'splits'/f'{split}.txt').read_bytes()
    names = raw.decode().splitlines()
    if len(names) != len(set(names)):
        raise ValueError(f'duplicate source name in {split}')
    return names, sha(raw)


def photo_data(ds, split, seen):
    names, manifest = split_manifest(ds, split)
    bad = {r.split('\t')[0] for r in (ds/'corrupt_images.txt').read_text().splitlines()}
    base = ds/'Unsplash'/'proxy_640'

    def item(name):
        path = base/name
        if name in bad or not path.is_file():
            return None
        rgb = read_rgb(path)
        if rgb is None or min(rgb.shape[:2]) < 30:
            return None
        h, w = rgb.shape[:2]
        image = softened(rgb)
        digest = sha(cv2.resize(image, (32, 32), interpolation=cv2.INTER_AREA).tobytes())
        return digest, photo_views(image, w/h, np.random.default_rng(seed(split+'\0'+name)))

    records, used = [], []
    with ThreadPoolExecutor(12) as pool:
        for name, row in zip(names, pool.map(item, names)):
            if row is None or row[0] in seen:
                continue
            seen.add(row[0]); used.append(name+'\t'+row[0]); records.append(row[1])
    info = {'manifest_sha256': manifest, 'source_sha256': sha(('\n'.join(used)+'\n').encode()),
            'manifest_count': len(names), 'sources': len(records), 'excluded': len(names)-len(records),
            'pairs_per_transform': len(records)}
    print(f'Unsplash {split}: {len(records)} sources', flush=True)
    return np.stack(records), info


def gaic_item(path, annotations):
    rgb = read_rgb(path)
    if rgb is None:
        raise ValueError(f'Cannot decode {path}')
    h, w = rgb.shape[:2]
    image = softened(rgb)
    h0, w0 = image.shape[:2]
    rows = np.loadtxt(annotations/f'{path.stem}.txt', ndmin=2)
    valid = (rows[:, -1] >= 0) & np.all(np.isfinite(rows), axis=1)
    rating = rows[valid, -1].astype(np.float32)
    # GAIC conference release: top, left, bottom, right, rating.
    boxes = rows[valid][:, [1, 0, 3, 2]] / [w, h, w, h]
    if np.any(boxes < 0) or np.any(boxes > 1.001) or np.any(boxes[:, :2] >= boxes[:, 2:]):
        raise ValueError(f'Invalid GAIC annotation in {path}')
    width, height = (boxes[:, 2:]-boxes[:, :2]).T
    center = (boxes[:, 2:]+boxes[:, :2])*.5
    prior = np.sqrt(width*height)-np.linalg.norm(center-.5, axis=1)
    # Symmetric subpixel inset ensures the interpolation footprint stays on the source.
    edge = np.array([.501/w0, .501/h0])
    xy0 = np.maximum(boxes[:, :2], edge)
    xy1 = np.minimum(boxes[:, 2:], 1-edge)
    f = np.stack([features(render(image, a+CORNERS*(z-a)), ar) for a,z,ar in
                  zip(xy0, xy1, width*w/(height*h))])
    return path.stem, f, rating, prior


def gaic_data(ds, split):
    root = ds/'GAIC'/'GAIC'
    paths = sorted((root/'images'/('test' if split == 'test' else 'train')).glob('*.jpg'))
    if split != 'test':
        paths = [p for p in paths if (seed('gaic\0'+p.stem) % 5 == 0) == (split == 'val')]
    with ThreadPoolExecutor(12) as pool:
        rows = list(pool.map(lambda p: gaic_item(p, root/'annotations'), paths))
    info = {'sources': len(rows), 'rectangles': sum(len(y) for _,_,y,_ in rows),
            'source_sha256': sha(('\n'.join(n for n,*_ in rows)+'\n').encode())}
    print(f'GAIC {split}: {info}', flush=True)
    return rows, info


def pair_data(rows):
    front, back = [], []
    for name, f, y, _ in rows:
        a, b = np.where(y[:, None]-y[None, :] >= .25)
        ids = np.random.default_rng(seed(name+'gaic-pairs')).choice(len(a), min(len(a), 240), replace=False)
        front.append(f[a[ids]]); back.append(f[b[ids]])
    return np.stack((np.concatenate(front), np.concatenate(back)), 1)


def get_model():
    return nn.Sequential(nn.Linear(DIM, HIDDEN), nn.ReLU(), nn.Linear(HIDDEN, 1))


def pack(model, mean, scale):
    values = [p.detach().cpu().numpy().reshape(-1) for p in (mean, scale, model[0].weight,
              model[0].bias, model[2].weight, model[2].bias)]
    return b'LCA1'+struct.pack('<HHH', SIDE, DIM, HIDDEN)+np.concatenate(values).astype('<f4').tobytes()


def predict(raw, x):
    mean, scale, w, b, end, bias = np.split(np.frombuffer(raw, '<f4', offset=10),
                                          np.cumsum([DIM, DIM, DIM*HIDDEN, HIDDEN, HIDDEN]))
    return np.maximum(0, ((x-mean)*scale)@w.reshape(HIDDEN, DIM).T+b)@end+bias[0]


def macro_pair(a, b):
    return np.mean((a > b) + .5*(a == b))


def gaic_metrics(rows, score):
    acc, spearman, mos, gain, top_5 = [], [], [], [], []
    for _, f, y, prior in rows:
        s = score(f, prior)
        i, j = np.where(y[:, None]-y[None, :] >= .25)
        if len(i):
            acc.append(macro_pair(s[i], s[j]))
        # Average ranks for ties via inverse indexes and cumulative counts.
        def ranks(v):
            _, inv, cnt = np.unique(v, return_inverse=True, return_counts=True)
            return (np.cumsum(cnt)-(cnt-1)/2)[inv]
        a, b = ranks(s), ranks(y)
        spearman.append(np.corrcoef(a,b)[0,1] if a.std() > 0 and b.std() > 0 else 0.)
        top = np.argmax(s)
        mos.append(y[top]); gain.append(y.max()-y[top]); top_5.append(y[top] >= np.sort(y)[-min(5, len(y))])
    return {key: float(np.mean(vals)) for key, vals in zip(
        ('pair_accuracy', 'spearman', 'top1_mos', 'top1_regret', 'human_top5_hit'), (acc, spearman, mos, gain, top_5))}


def fit(root, out):
    ds = root/'Datasets'
    out.mkdir(parents=True, exist_ok=False)
    print(f'Run {out.name} started on {torch.cuda.get_device_name()} at {datetime.now(timezone.utc).isoformat()}', flush=True)
    names = {k: set(split_manifest(ds, k)[0]) for k in ('train','val','test')}
    if any(names[a] & names[b] for a,b in (('train','val'),('train','test'),('val','test'))):
        raise ValueError('Unsplash split manifests overlap')
    gaic = ds/'GAIC'/'GAIC'/'images'
    if {p.stem for p in (gaic/'train').glob('*.jpg')} & {p.stem for p in (gaic/'test').glob('*.jpg')}:
        raise ValueError('GAIC image IDs overlap')
    seen = set()
    tr, tr_info = photo_data(ds, 'train', seen)
    # Warm up an actual appearance optimization before extracting validation/GAIC.
    d = torch.device('cuda')
    raw_tr = torch.from_numpy(tr.reshape(-1, 2, DIM)).to(d)
    mu = raw_tr.mean((0, 1)); inv = raw_tr.std((0, 1)).clamp_min(.008).reciprocal()
    train = ((raw_tr-mu)*inv).contiguous()
    torch.manual_seed(SEED)
    model = get_model().to(d)
    opt = torch.optim.AdamW(model.parameters(), lr=.0018, weight_decay=.01)

    def step(a=None, b=None):
        loss = 0.
        for x in (a,b):
            if x is not None:
                s = model(x).squeeze(-1)
                loss = loss + (F.softplus(s[:,1]-s[:,0]).mean() + .004*s.square().mean())
        opt.zero_grad(set_to_none=True); loss.backward(); opt.step()
        return loss.detach()

    warm = next(iter(torch.randperm(len(train), device=d).split(512)))
    print(f'CUDA appearance warmup loss: {step(train[warm]).item():.5f}', flush=True)
    del raw_tr, tr
    va, va_info = photo_data(ds, 'val', seen)
    human, h_info = gaic_data(ds, 'train')
    hv, hv_info = gaic_data(ds, 'val')
    hp = pair_data(human)
    htrain = ((torch.from_numpy(hp).to(d)-mu)*inv).contiguous()
    val = (torch.from_numpy(va).to(d)-mu)*inv
    hvf = (torch.from_numpy(np.concatenate([f for _, f, _, _ in hv])).to(d)-mu)*inv
    hv_keys = []
    off = 0
    for _, _, y, _ in hv:
        a, b = np.where(y[:, None]-y[None, :] >= .25)
        if len(a):
            hv_keys.append((a+off,b+off))
        off += len(y)
    fit_info = {'run': out.name, 'device': torch.cuda.get_device_name(), 'torch': str(torch.__version__),
                'cv2': cv2.__version__, 'seed': SEED, 'trainer_sha256': sha(Path(__file__).read_bytes()),
                'train': {'weak':tr_info, 'human':h_info | {'pairs': len(hp)}},
                'validation': {'weak':va_info, 'human':hv_info}, 'variants': {}, 'deployment_variant':'joint'}
    (out/'used_photo_digests.txt').write_text('\n'.join(sorted(seen))+'\n')
    for variant, (weak, people) in VARIANTS.items():
        torch.manual_seed(SEED)
        model = get_model().to(d)
        opt = torch.optim.AdamW(model.parameters(), lr=.0018, weight_decay=.01)
        hashes, best, history = {}, -1., []
        for epoch in range(1, EPOCHS+1):
            losses = []
            order = torch.randperm(len(train) if weak else len(htrain), device=d)
            human_order = torch.randperm(len(htrain), device=d).repeat(2)
            for i, ix in enumerate(order.split(512)):
                j = (i*384) % len(htrain)
                losses.append(step(train[ix] if weak else None,
                                   htrain[human_order[j:j+384] if weak else ix] if people else None))
            with torch.no_grad():
                s = model(val).squeeze(-1)
                weak_acc = ((s[:,:,0] > s[:,:,1]).float()+.5*(s[:,:,0] == s[:,:,1])).mean(0).cpu().tolist()
                hs = model(hvf).squeeze(-1).cpu().numpy()
                human_acc = float(np.mean([macro_pair(hs[a], hs[b]) for a,b in hv_keys]))
                chosen = (.5*np.mean(weak_acc)+.5*human_acc) if weak and people else (np.mean(weak_acc) if weak else human_acc)
                history.append({'epoch':epoch, 'loss':torch.stack(losses).mean().item(),
                                'weak_pair_accuracy':dict(zip(FLAVORS,weak_acc)), 'gaic_pair_accuracy':human_acc,
                                'selection_score':float(chosen)})
                if chosen > best:
                    best, selected = chosen, epoch
                    deployed = pack(model,mu,inv)
                    (out/f'{variant}.f32').write_bytes(deployed)
                    torch.save({'epoch':epoch, 'model':model.state_dict(), 'mean':mu, 'scale':inv},out/f'{variant}.pt')
                    hashes = {'sha256':sha(deployed), 'checkpoint_sha256':sha((out/f'{variant}.pt').read_bytes())}
            if epoch == 1 or epoch % 8 == 0:
                print(variant, history[-1], flush=True)
        fit_info['variants'][variant] = {'selected_epoch':selected, **hashes, 'history':history}
        write_json(out/'fit.json',fit_info)
    print('Checkpoints frozen; separate test command may now run.', flush=True)


def fixtures(raw):
    out = []
    for j, ratio in enumerate((1, .67, 1.75, 2.5, .44, 1.3)):
        yy, xx, cc = np.indices((SIDE,SIDE,3))
        if j == 0:
            rgb = np.full((SIDE,SIDE,3), 128, np.uint8)
        elif j == 1:
            rgb = ((xx*5+cc*23) % 256).astype(np.uint8)
        elif j == 2:
            rgb = (255*((xx//4+yy//5+cc) % 2)).astype(np.uint8)
        else:
            rgb = ((xx*(j+1)+yy*(3*j+1)+cc*61+(xx*yy)%(j*7)) % 256).astype(np.uint8)
        out.append({'id':j, 'ratio':ratio, 'expected':float(predict(raw,features(rgb,ratio)))})
    return out


def test(root, out):
    if (out/'auto-model.json').exists():
        raise FileExistsError('Locked evaluation already exists; do not overwrite it')
    ds = root/'Datasets'
    info = json.loads((out/'fit.json').read_text())
    if info['trainer_sha256'] != sha(Path(__file__).read_bytes()):
        raise ValueError('Evaluator does not match the frozen training protocol')
    raw = {}
    for variant in VARIANTS:
        weights = (out/f'{variant}.f32').read_bytes()
        if sha(weights) != info['variants'][variant]['sha256']:
            raise ValueError(f'{variant} checkpoint changed after selection')
        raw[variant] = weights
    seen = set((out/'used_photo_digests.txt').read_text().splitlines())
    weak, wi = photo_data(ds, 'test', seen)
    human, hi = gaic_data(ds, 'test')
    scores = {}
    for name, weights in raw.items():
        pred = predict(weights,weak)
        dif = pred[:,:,0]-pred[:,:,1]
        scores[name] = {'weak_pair_accuracy': {k: float(macro_pair(pred[:,i,0],pred[:,i,1])) for i,k in enumerate(FLAVORS)},
                        'weak_mean_logit_gap': dict(zip(FLAVORS,np.mean(dif,axis=0).astype(float).tolist())),
                        'gaic':gaic_metrics(human,lambda f,p: predict(weights,f))}
    scores['chance_weak'] = .5
    scores['gaic_area_center_heuristic'] = gaic_metrics(human,lambda f,p:p)
    deployment = raw['joint']; digest = sha(deployment)
    artifact = f'auto-critic-{digest[:12]}.bin'
    (out/artifact).write_bytes(deployment)
    meta = {'schema':1, 'artifact':artifact, 'sha256':digest, 'bytes':len(deployment),
            'viewSide':SIDE, 'features':DIM, 'hidden':HIDDEN, 'parameters': DIM*HIDDEN+2*HIDDEN+1,
            'method': {'architecture':'5x5 spatial appearance features + 64 ReLU units, raw pairwise logits',
                       'weak_labels':'Unsigned roll, keystone and off-center crops versus same-photo low-perturbation views; all bilinear footprints remain in bounds; changes are weak preferences, not human quality labels.',
                       'human_labels':'GAIC shared rectangles, same-source rating gaps >=0.25, max 240 sampled pairs per training source. 20% hash partition of official train reserved for validation.',
                       'selection':'Deployment preset joint before test; all epochs selected on weak/human validation only. Validation objective is joint macro average (equal family weights), weak-only accuracy or human-only accuracy respectively.',
                       'test':'Separate command checks frozen trainer and weight digests. GAIC metrics are macro per source; no GAIC quad labels. No teacher used. Chance weak is theoretical, not fitted.'},
            'training':info, 'test':{'weak':wi,'human':hi,'scores':scores}, 'fixtures':fixtures(deployment)}
    write_json(out/'auto-model.json',meta)
    print(json.dumps(meta['test'],indent=2),flush=True)
    print(f'Deployment {artifact} {len(deployment)} bytes sha256 {digest}',flush=True)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('action',choices=('fit','test')); ap.add_argument('root',type=Path); ap.add_argument('out',type=Path)
    args = ap.parse_args()
    os.environ.setdefault('CUBLAS_WORKSPACE_CONFIG', ':4096:8')
    torch.use_deterministic_algorithms(True)
    torch.set_num_threads(2); cv2.setNumThreads(1)
    started = time.monotonic()
    (fit if args.action == 'fit' else test)(args.root,args.out)
    print(f'Elapsed: {time.monotonic()-started:.1f}s',flush=True)
