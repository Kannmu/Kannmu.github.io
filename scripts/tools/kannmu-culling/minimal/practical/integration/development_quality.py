#!/usr/bin/env python3
"""Measure the deployed score on real publisher-provided blur labels, never selecting weights."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import os
import sys

import numpy as np
from scipy.stats import rankdata

sys.path.insert(0,str(Path(__file__).parent.parent/'model'))
from common import load, require_root, save_json, sha, utc  # noqa: E402
from export_and_select import checked_pixels,infer,session  # noqa: E402
from photo import prepare  # noqa: E402
from train import admitted_supervision  # noqa: E402


def run(root):
    p=root/'artifacts/kannmu_culling.onnx'
    metadata=load(root/'artifacts/model.json')
    if metadata['onnx_sha256'] != sha(p): raise ValueError('Wrong candidate graph')
    data, proof=admitted_supervision(root)
    hold=[r for r in data if r['split']=='dev' and r['axis']=='quality' and r['domain']=='certh-natural']
    if len(hold)!=170 or any(r['target'] not in (0.,1.) for r in hold): raise ValueError('Wrong held-out CERTH members')
    codec=load(root/'qa/codec_lock.json')
    px=checked_pixels(hold,lambda x:prepare(x,side=metadata['side'],faster_decode=codec['python_reference']['faster_decode']))
    z=infer(session(p,threads=4),px)
    y=np.asarray([r['target'] for r in hold]); owners=np.asarray([r['group'] for r in hold])
    n,p=int(np.sum(y==0)),int(np.sum(y==1)); ranked=rankdata(z)
    auc=float((ranked[y==1].sum()-p*(p+1)/2)/(n*p))
    # Compare labels across only within-capture-source groups where both categories were kept.
    a,b=np.where((y[:,None]>y[None,:]) & (owners[:,None]==owners[None,:]))
    result={'protocol':'private grouped nonblind diagnostics; NOT a human sharpness MOS or a candidate selector',
            'n':len(hold),'groups':len(set(owners)), 'positive_count_undistorted':p,'negative_count_naturally_blurred':n,
            'deployment_score_roc_auc':auc,'score_medians':{'undistorted':float(np.median(z[y==1])), 'naturally_blurred':float(np.median(z[y==0]))},
            'within_camera_or_source_group_pairs':len(a),
            'within_camera_or_source_group_agreement':float((.5+.5*np.sign(z[a]-z[b])).mean()) if len(a) else None,
            'holdout_manifest_sha256':proof['manifest_sha256'],'model_sha256':metadata['onnx_sha256'],'measured_utc':utc()}
    save_json(root/'qa/development_quality.json',result)
    print(json.dumps(result,ensure_ascii=False),flush=True)


if __name__=='__main__':
    args=argparse.ArgumentParser(description=__doc__);args.add_argument('root',type=Path);inputs=args.parse_args()
    os.umask(0o077)
    run(require_root(inputs.root))
