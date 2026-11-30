"""Locked comparison of crop choices on the official image-level GAIC test split."""
import argparse
import hashlib
import json
from pathlib import Path
import sys

import cv2
import numpy as np
import torch
from scipy.stats import rankdata

from train import (DIM, SIDE, SEED, describe, gaic_item, integral, load_model,
                   predict, read_rgb, shape_terms, write_json)


def compare(root, out):
    root = root.resolve()
    sys.path.insert(0, str(root/'Code'))
    from omegaconf import OmegaConf
    from livecrop.models.critics.quad_energy import QuadEnergyCritic
    from livecrop.utils.robust_geometry import warp_quads
    from livecrop.utils.crop_search import IMAGENET_MEAN, IMAGENET_STD
    run = root/'Experiments'/'quad_energy_v5_refined'
    conf = dict(OmegaConf.load(run/'config.yaml').model)
    conf['pretrained'] = False
    base = QuadEnergyCritic(**conf)
    ckpt = torch.load(run/'checkpoints'/'best.pth', map_location='cpu', weights_only=False)
    base.load_state_dict(ckpt['model_state_dict']); base.cuda().eval()
    norm = lambda v: torch.tensor(v, device='cuda')[None, :, None, None]
    mean, std = norm(IMAGENET_MEAN), norm(IMAGENET_STD)
    fit = json.loads((out/'fit.json').read_text())
    fp16 = load_model(out/'model.f16')
    ck = torch.load(out/'best.pt', map_location='cpu', weights_only=True)
    fp32 = [t.numpy().ravel() for t in [ck['mean'], ck['scale'], *ck['model'].values()]]
    ds = root/'Datasets'/'GAIC'/'GAIC'
    paths = sorted((ds/'images'/'test').glob('*.jpg'))
    assert paths and not {p.name for p in paths}.intersection({p.name for p in (ds/'images'/'train').glob('*.jpg')})
    a, c = fit['area_weight'], fit['center_weight']
    methods = ('uniform', 'center', 'prior', 'visual', 'v5', 'lite', 'oracle')
    rows = []; qgap = 0.; same = 0; candidates = 0
    for path in paths:
        f, geom, y, boxes = gaic_item(path, ds)
        rgb = read_rgb(path); h, w = rgb.shape[:2]
        im = torch.from_numpy(rgb.copy()).cuda().permute(2,0,1).float()/255
        edges = boxes*np.array([w,h,w,h]); l,t,r,b = edges.T
        quads = np.stack((l,t,r,t,r,b,l,b), axis=1).reshape(-1,4,2)
        quads = torch.as_tensor(quads, dtype=torch.float32, device='cuda')
        ts = []
        with torch.inference_mode():
            for part in quads.split(48):
                x = (warp_quads(im, part, 224)-mean)/std
                with torch.autocast('cuda', dtype=torch.bfloat16): s = base.score(x)
                ts.extend(s.float().cpu().tolist())
        vis = predict(fp16, f); orig = predict(fp32, f)
        prior = geom @ [a, c]
        dist = np.square(boxes - np.array([.1,.1,.9,.9])).sum(1)
        ranking = {'center':-dist,'prior':prior,'visual':vis,'v5':np.array(ts),'lite':vis+prior,'oracle':y}
        record = {'id':path.stem,'n':len(y),'uniform':[float(y.mean()),.5,0.]}
        for k, s in ranking.items():
            pick = np.argmax(s)
            rx, ry = rankdata(s), rankdata(y)
            corr = float(np.corrcoef(rx,ry)[0,1]) if np.std(rx)*np.std(ry)>0 else 0.
            # Empirical midrank, with a high rank for a crop that people prefer.
            record[k] = [float(y[pick]), float((np.sum(y<y[pick])+.5*np.sum(y==y[pick]))/len(y)), corr]
        rows.append(record); candidates += len(y)
        same += int(np.argmax(vis+prior)==np.argmax(orig+prior)); qgap = max(qgap,float(np.max(np.abs(vis-orig))))
    assert len(rows)==len(paths)
    rng = np.random.default_rng(SEED)
    bootstrap = rng.integers(0,len(rows), (5000, len(rows)))
    overall = {m: np.mean([r[m] for r in rows], axis=0).tolist() for m in methods}
    deltas = {}
    for m in ('center','prior','v5','uniform'):
        diff = np.array([r['lite'][0]-r[m][0] for r in rows]); means = diff[bootstrap].mean(1)
        deltas[m] = [float(diff.mean()),*np.quantile(means,[.025,.975]).tolist()]
    write_json(out/'evaluation.json',{'test_images':len(rows),'candidates':candidates,'means_mos_midrank_spearman':overall,
        'paired_mos_delta_ci95':deltas,'quantized_same_winner':same,'max_quantized_score_diff':qgap,
        'v5_checkpoint_bytes':(run/'checkpoints'/'best.pth').stat().st_size,'v5_parameters':sum(p.numel() for p in base.parameters()),
        'test_ids_sha256':hashlib.sha256(('\n'.join(p.name for p in paths)+'\n').encode()).hexdigest()})
    write_json(out/'per-image.json',rows)
    # A deterministic non-photographic fixture, which both runtimes can regenerate.
    yy,xx=np.mgrid[:SIDE,:SIDE]
    probe=np.stack([(xx*(i+2)+yy*(i+5)+((xx*yy)%(i+9))*7)%256 for i in range(3)],2).astype('u1')
    boxes=np.array([[0,0,1,1],[.2,.125,.79,.83],[.1,.09,.105,.96],[.02,.04,.7,.8]])
    features=describe(integral(probe),boxes)
    write_json(out/'parity.json',{'boxes':boxes.tolist(),'visual':predict(fp16,features).tolist(),
        'total':(predict(fp16,features)+shape_terms(boxes)@[a,c]).tolist()})
    print(json.dumps({'means':overall,'delta':deltas,'n':len(rows)}, indent=2),flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('root',type=Path);parser.add_argument('out',type=Path)
    args=parser.parse_args();compare(args.root,args.out)
