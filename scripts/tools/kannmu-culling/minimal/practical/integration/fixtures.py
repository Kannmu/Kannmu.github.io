#!/usr/bin/env python3
"""Rebind fixed, original nonblind browser QA images to a new FP32 reference model."""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
from pathlib import Path
import os
import sys

import numpy as np
import torch

sys.path.insert(0,str(Path(__file__).parent.parent/'model'))
from common import load, require_root, save_json, sha  # noqa: E402
from network import PhotoRank, ScoringGraph  # noqa: E402
from photo import prepare  # noqa: E402


def produce(root):
    previous = root.parent / 'qa/browser_fixtures.json'
    old_results = load(root.parent/'qa/stage_a_browser.json')
    if sha(previous) != old_results['fixtures_sha256']:
        raise ValueError('Historical nonblind browser fixture identity has changed')
    source = load(previous)
    amt = load(root/'artifacts/model.json')
    ck = root/'artifacts/student.pt'
    codec = load(root/'qa/codec_lock.json')
    if (sha(ck) != amt['checkpoint_sha256'] or amt['side'] != codec['side'] or amt['padding_rgb'] != codec['padding_rgb']
            or sha(root/'artifacts/kannmu_culling.onnx') != amt['onnx_sha256']):
        raise ValueError('Selected model or pixel inputs are not the proposed practical candidate')
    if not torch.cuda.is_available() or 'RTX 5080' not in torch.cuda.get_device_name():
        raise ValueError('Must compute FP32 references on Niu CUDA')
    torch.set_float32_matmul_precision('highest')
    torch.backends.cudnn.conv.fp32_precision = 'ieee'
    weights = torch.load(ck,weights_only=True,map_location='cpu')
    model = PhotoRank().eval()
    model.load_state_dict(weights['model'])
    graph = ScoringGraph(model,weights['contribution']).eval().cuda()

    def to_rgb(photo):
        path = Path(photo['path'])
        if not path.resolve(strict=True).is_relative_to(root.parent/'qa'):
            raise ValueError('Unverified externally staged JPEG reference')
        raw = path.read_bytes()
        if hashlib.sha256(raw).hexdigest() != photo['sha256']:
            raise ValueError('Real reference JPEG changed')
        return prepare(raw, side=amt['side'],faster_decode=codec['python_reference']['faster_decode'])

    actual = []
    with ThreadPoolExecutor(max_workers=4) as threads, torch.inference_mode():
        for start in range(0,len(source['parity']),8):
            photos = source['parity'][start:start+8]
            rgb = np.stack(list(threads.map(to_rgb,photos)))
            estimates = graph(torch.from_numpy(rgb).cuda()).cpu().tolist()
            for row, score in zip(photos,estimates,strict=True):
                clean = {k:v for k,v in row.items() if k not in ('python_score','python_int8_score')}
                actual.append(clean | {'python_score':score})
    old_folder = Path(source['folder']['root']).resolve(strict=True)
    if not old_folder.is_relative_to(root.parent/'qa'):
        raise ValueError('Unexpected prior nested folder')
    new_folder = root/'qa/browser-folder-1001'
    new_folder.mkdir(exist_ok=True,mode=0o700)
    for row in source['folder']['files']:
        rel = Path(row['path']); old = old_folder/rel; new = new_folder/rel
        if rel.is_absolute() or old.resolve(strict=True) != old or not old.is_relative_to(old_folder) or '..' in rel.parts:
            raise ValueError('Prior trusted nested folder path changed')
        new.parent.mkdir(exist_ok=True,parents=True,mode=0o700)
        if not new.exists():
            os.link(old,new)
        if new.resolve(strict=True) != new or sha(new) != row['sha256']:
            raise ValueError('New preview fixture folder did not retain identical original bytes')
    doc = {k:source[k] for k in ('provenance','latency','warmup','webmcp')}
    doc.update(parity=actual,fp32_ema_sha256=amt['checkpoint_sha256'],original_fixture_parent_sha256=sha(previous),
               codec_sha256=sha(root/'qa/codec_lock.json'),folder={'root':str(new_folder),'files':source['folder']['files']})
    save_json(root/'qa/browser_fixtures.json',doc)
    print('50 FP32 photos + 58 timings + 3 warm-ups + 1001 nested originals, all unchanged',flush=True)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path)
    a = p.parse_args()
    os.umask(0o077)
    torch.set_num_threads(2)
    root = require_root(a.root)
    if any((root/x).exists() for x in ('qa/stage_b_once.json','qa/release_lock.json')):
        raise ValueError('Not allowed to change references after candidate seal')
    produce(root)
