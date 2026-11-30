"""Train the LiveCrop Lite ranker with the existing LiveCrop splits. See README.md."""
import argparse
import concurrent.futures as futures
import hashlib
import json
import os
from pathlib import Path
import struct

import cv2
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F


SIDE, GRID, CHANNELS, HIDDEN = 96, 4, 8, 24
DIM = GRID * GRID * CHANNELS
SEED = 1703


def read_rgb(path):
    bgr = cv2.imread(str(path), cv2.IMREAD_COLOR | cv2.IMREAD_IGNORE_ORIENTATION)
    if bgr is None:
        raise ValueError(f'Cannot decode {path.name}')
    return cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)


def integral(rgb):
    x = cv2.resize(rgb, (SIDE, SIDE), interpolation=cv2.INTER_AREA).astype(np.float64) / 255
    r, g, b = x.transpose(2, 0, 1)
    lum = r*.299 + g*.587 + b*.114
    dy, dx = np.gradient(lum)
    contrast = np.abs(x - x.mean((0, 1))).mean(2)
    channels = np.stack((lum, x.max(2)-x.min(2), r-g, b-g,
                         np.abs(dx), np.abs(dy), contrast, np.minimum(1, 4*(np.abs(dx)+np.abs(dy))+contrast)), 2)
    return np.pad(channels.cumsum(0).cumsum(1), ((1, 0), (1, 0), (0, 0)))


def describe(table, boxes):
    # All boxes use continuous normalized [left, top, right, bottom] edges.
    t = np.arange(GRID+1) / GRID
    a, b = boxes[:, :2, None], boxes[:, 2:, None]
    edges = np.clip(np.floor((a+(b-a)*t)*SIDE+.5).astype(int), 0, SIDE)
    xx, yy = edges[:, 0], edges[:, 1]
    x0, x1 = np.minimum(xx[:, :-1], SIDE-1)[:, None, :], np.maximum(xx[:, 1:], np.minimum(xx[:, :-1], SIDE-1)+1)[:, None, :]
    y0, y1 = np.minimum(yy[:, :-1], SIDE-1)[:, :, None], np.maximum(yy[:, 1:], np.minimum(yy[:, :-1], SIDE-1)+1)[:, :, None]
    sums = table[y1, x1] - table[y0, x1] - table[y1, x0] + table[y0, x0]
    return (sums / ((x1-x0)*(y1-y0))[..., None]).reshape(-1, DIM).astype('f4')


def shape_terms(boxes):
    w, h = (boxes[:, 2:] - boxes[:, :2]).T
    x, y = ((boxes[:, 2:] + boxes[:, :2])/2).T
    return np.stack((np.sqrt(w*h), -np.hypot((x-.5)*2, (y-.5)*2)), axis=-1)


def comparison_boxes(name):
    seed = int.from_bytes(hashlib.sha256(name.encode()).digest()[:8], 'little') ^ SEED
    rng = np.random.default_rng(seed)
    # Two near-complete frames and ten subviews. No box coordinates enter the MLP.
    lengths = np.vstack((np.ones((1, 2)), rng.uniform(.88, 1, (1, 2)), rng.uniform(.42, .94, (10, 2))))
    start = rng.uniform(size=lengths.shape)*(1-lengths)
    return np.concatenate((start, start+lengths), axis=1)


def gaic_item(path, data):
    rgb = read_rgb(path)
    h, w = rgb.shape[:2]
    rows = np.loadtxt(data/'annotations'/f'{path.stem}.txt', ndmin=2)
    # The GAIC conference release writes top,left,bottom,right,score.
    rows = rows[rows[:, -1] >= 0]
    boxes = rows[:, [1, 0, 3, 2]] / np.array([w, h, w, h])
    assert np.all((boxes >= 0) & (boxes <= 1.001)) and np.all(boxes[:, 2:] > boxes[:, :2])
    return describe(integral(rgb), boxes), shape_terms(boxes), rows[:, -1], boxes


def write_json(path, obj):
    path.write_text(json.dumps(obj, indent=2, allow_nan=False)+'\n', encoding='utf8')


def fit(root, out):
    if (out/'model.f16').exists():
        raise FileExistsError(f'Choose a new output directory: {out}')
    out.mkdir(exist_ok=True, parents=True)
    cv2.setNumThreads(1)
    torch.manual_seed(SEED)
    torch.use_deterministic_algorithms(True)
    torch.set_num_threads(2)
    device = torch.device('cuda')
    ds = root/'Datasets'
    bad = {line.split('\t')[0] for line in (ds/'corrupt_images.txt').read_text().splitlines()}
    sets, hashes, counts, skipped = {}, {}, {}, {}
    all_names = set()
    for split in ('train', 'val', 'test'):
        names = (ds/'splits'/f'{split}.txt').read_text().splitlines()
        assert set(names).isdisjoint(all_names) and len(set(names)) == len(names)
        all_names.update(names)
        paths = [ds/'Unsplash'/'proxy_640'/name for name in names if name not in bad]

        def features(path):
            if not path.is_file(): return None
            return describe(integral(read_rgb(path)), comparison_boxes(path.name))

        with futures.ThreadPoolExecutor(8) as pool:
            parts = list(pool.map(features, paths))
        used = [p.name for p, a in zip(paths, parts) if a is not None]
        sets[split] = torch.from_numpy(np.stack([a for a in parts if a is not None])).to(device)
        hashes[split] = hashlib.sha256(('\n'.join(used)+'\n').encode()).hexdigest()
        counts[split], skipped[split] = len(used), len(names)-len(used)
        print(split, counts[split], 'sources', flush=True)
    train = sets['train']
    mean = train.mean((0, 1)); scale = 1/train.std((0, 1)).clamp_min(.015)
    for key in sets: sets[key] = (sets[key]-mean)*scale
    model = nn.Sequential(nn.Linear(DIM, HIDDEN), nn.ReLU(), nn.Linear(HIDDEN, 1)).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=.002, weight_decay=.01)
    history, best, state = [], -1., None
    for epoch in range(1, 41):
        model.train()
        order = torch.randperm(counts['train'], device=device)
        losses = []
        for ix in order.split(256):
            v = sets['train'][ix]
            if torch.rand(()) < .5:
                # Mirror the four spatial columns, including their normalization.
                raw = (v/scale+mean).reshape(-1, 12, GRID, GRID, CHANNELS).flip(3).reshape_as(v)
                v = (raw-mean)*scale
            s = model(v).squeeze(-1)
            # Leave the best two generated views unlabelled: a crop can also work.
            neg = s[:, 2:].sort(1).values[:, :8]
            loss = F.softplus(neg[:, None, :]-s[:, :2, None]).mean() + .002*s.square().mean()
            optimizer.zero_grad(set_to_none=True); loss.backward(); optimizer.step()
            losses.append(loss.detach())
        with torch.no_grad():
            s = model(sets['val']).squeeze(-1)
            gap = s[:, :2, None]-s[:, None, 2:]
            acc = ((gap>0).float()+.5*(gap==0)).mean().item()
        history.append({'epoch':epoch, 'train_loss':torch.stack(losses).mean().item(), 'val_pair_accuracy':acc})
        if acc > best + .0001:
            best, best_epoch = acc, epoch
            state = {k:v.detach().clone() for k,v in model.state_dict().items()}
        if epoch-best_epoch >= 7: break
    model.load_state_dict(state)
    def arr(t): return t.detach().cpu().numpy()
    values = np.concatenate([arr(p).ravel() for p in (mean, scale, model[0].weight, model[0].bias, model[2].weight, model[2].bias)])
    outfile = out/'model.f16'
    outfile.write_bytes(b'LCL1'+struct.pack('<HH', DIM, HIDDEN)+values.astype('<f2').tobytes())
    # Selection of two explicit search preferences uses GAIC training images only.
    # Fit the neural weights on Unsplash only. Choose the simplest best scoring blend.
    gaic = ds/'GAIC'/'GAIC'
    calib = sorted((gaic/'images'/'train').glob('*.jpg'))
    assert calib and {p.stem for p in calib}.isdisjoint({p.stem for p in (gaic/'images'/'test').glob('*.jpg')})
    loaded = load_model(outfile)
    packs = []
    for p in calib:
        f, shape, rating, _ = gaic_item(p, gaic)
        packs.append((predict(loaded, f), shape, rating))
    choices = []
    for area in (0, 1, 2, 4, 8, 12):
        for center in (0, .5, 1, 2, 4, 8):
            mos = np.mean([y[np.argmax(s+at[:,0]*area+at[:,1]*center)] for s,at,y in packs])
            choices.append((float(mos), area, center))
    mos, area, center = max(choices, key=lambda row: row[0])
    with torch.no_grad():
        s = model(sets['test']).squeeze(-1)
        gap = s[:, :2, None] - s[:, None, 2:]
        test_acc = ((gap>0).float()+.5*(gap==0)).mean().item()
    write_json(out/'fit.json', {'seed':SEED,'device':torch.cuda.get_device_name(),'torch':str(torch.__version__),
        'sources':counts, 'excluded':skipped, 'split_sha256':hashes, 'history':history, 'selected_epoch':best_epoch,
        'val_pair_accuracy':best,'test_pair_accuracy_fp32':test_acc,'gaic_calibration_images':len(calib),'calibration_mos':mos,
        'area_weight':area,'center_weight':center,'parameters':sum(p.numel() for p in model.parameters()),
        'bytes':outfile.stat().st_size,'sha256':hashlib.sha256(outfile.read_bytes()).hexdigest()})
    torch.save({'epoch':best_epoch,'model':state,'mean':mean,'scale':scale}, out/'best.pt')
    print('selected',best_epoch,'validation',best,'GAIC development blend',area,center,mos,flush=True)


def load_model(path):
    raw = path.read_bytes()
    assert raw[:8] == b'LCL1'+struct.pack('<HH',DIM,HIDDEN)
    buf = np.frombuffer(raw[8:], dtype='<f2').astype('f4')
    assert len(buf) == DIM*2+DIM*HIDDEN+HIDDEN*2+1 and np.isfinite(buf).all()
    return np.split(buf,np.cumsum([DIM,DIM,DIM*HIDDEN,HIDDEN,HIDDEN]))


def predict(model, feats):
    m, s, w, b, o, z = model
    return np.maximum(0, ((feats-m)*s)@w.reshape(HIDDEN,DIM).T+b)@o+z[0]


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('root', type=Path); ap.add_argument('out', type=Path)
    args = ap.parse_args(); fit(args.root, args.out)
