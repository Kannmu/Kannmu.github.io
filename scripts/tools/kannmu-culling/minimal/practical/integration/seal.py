#!/usr/bin/env python3
"""Freeze the already selected private model, the served page and QA before any independent evaluation."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import os
import sys

sys.path.insert(0,str(Path(__file__).parent.parent/'model'))
from common import load, require_root, sha, utc  # noqa: E402


def seal(root):
    final = root/'qa/release_lock.json'
    if final.exists() or (root/'qa/stage_b_once.json').exists():
        raise ValueError('Refusing to overwrite the pre-blind release seal')
    model = load(root/'artifacts/model.json')
    stage = load(root/'web-stage/stage.json')
    proof = load(root/'qa/browser.json')
    codec = load(root/'qa/codec_lock.json')
    source = load(root/'artifacts/selection.json')
    lock = {'phase':'locked-before-blind','created_utc':utc(),
            'model_sha256':model['onnx_sha256'],'web_fingerprint_sha256':stage['fingerprint_sha256'],
            'browser_proof':'practical/qa/browser.json','codec_lock':'practical/qa/codec_lock.json',
            'web_stage':'practical/web-stage/stage.json','browser_fixtures':'practical/qa/browser_fixtures.json'}
    if not (proof['product_ok'] and proof['status']=='COMPLETE' and stage['artifact']['sha256']==lock['model_sha256']
            and proof['artifact']['sha256']==lock['model_sha256'] and proof['web_fingerprint_sha256']==lock['web_fingerprint_sha256']
            and proof['codec_sha256']==stage['codec_sha256']==sha(root/'qa/codec_lock.json')
            and proof['fixtures_sha256']==sha(root/'qa/browser_fixtures.json')
            and codec['mode']=='native-webcodecs' and sha(root/'artifacts/selection.json')==model['selection_sha256']
            and model['checkpoint_sha256']==sha(root/'artifacts/student.pt') and proof['bilingual_shell']):
        raise ValueError('Private product/interface/identity tests are incomplete')
    if model['model'] != source['mode'] or source['onnx_sha256'] != lock['model_sha256']:
        raise ValueError('Cannot choose a different model at seal time')
    chosen = source['candidates'][model['model']]['comparison'][model['format']]['stats']['macro_spearman']
    history_dev = {k:v['macro_spearman'] for k,v in source['private_baselines'].items()}
    # Avoid consuming the once-only holdout if there is not even a credible human fit on admissible dev.
    if chosen <= 0 or chosen < max(history_dev.values()) - .03:
        raise ValueError(f'No credible practical human-ranked candidate: {chosen} versus {history_dev}')
    parent = root.parent
    supervised = root/'qa/train_input_selection.json'
    dataset_file = load(supervised)['supervised_file'] if supervised.is_file() else 'supervised.jsonl'
    if dataset_file not in ('supervised.jsonl','avt_supervised.jsonl'):
        raise ValueError('The selected supervised inventory is not admissible')
    data = root/'data'/dataset_file
    audit = data.with_name(data.stem+'_audit.json')
    paths = [root/'code/PROTOCOL.md',root/'artifacts/model.json',root/'artifacts/selection.json',root/'artifacts/kannmu_culling.onnx',
             root/'artifacts/student.pt',root/'artifacts/training'/(model['model']+'.json'),
             root/'baselines/public.json',root/'baselines/public.onnx',root/'code/model/photo.py',
             data,audit,parent/'manifests/dataset_audit.json',parent/'manifests/manifest_train.jsonl',
             parent/'artifacts/kannmu_culling_int8.onnx',parent/'preflight/resize_parity_lock.json',parent/'code/resize/pixel_reference.py']
    if supervised.is_file(): paths.append(supervised)
    if model['model']=='distilled':
        paths.extend(root/'data'/s for s in ('pseudo_appeal.jsonl','teacher_report.json','avt_supervised.jsonl','avt_supervised_audit.json'))
    paths.extend(parent/lock[k] for k in ('browser_proof','codec_lock','web_stage','browser_fixtures'))
    paths.extend(root/'code/eval'/s for s in ('evaluate_once.py','inference.py','integrity.py','metrics.py','references.py'))
    paths.extend(root/'code/model'/s for s in ('common.py','network.py','train.py','export_and_select.py'))
    paths.extend(root/'code/integration'/s for s in ('fixtures.py','seal.py'))
    browser_code = root/'preview-repo/scripts/tools/kannmu-culling/minimal/practical'
    paths.extend(browser_code/'integration'/s for s in ('browser-model.mjs','browser-photo.mjs','stage.mjs','preview.mjs','chromium.mjs'))
    paths.append(browser_code/'web/practical-preprocess.mjs')
    paths.extend(browser_code.parent/'web'/s for s in ('lib.mjs','qa-utils.mjs','fixtures.mjs','measure.mjs'))
    for key, pin in stage['files'].items():
        dest = root/'web-stage/site'/key
        if not dest.is_relative_to(root/'web-stage/site') or dest.resolve(strict=True)!=dest or sha(dest)!=pin:
            raise ValueError('A staged browser byte changed after its QA run')
        paths.append(dest)
    for p in paths:
        if not p.is_relative_to(parent) or not p.is_file() or p.resolve(strict=True)!=p:
            raise ValueError(f'Missing or redirected evidence: {p.name}')
    lock['files'] = {str(f.relative_to(parent)):sha(f) for f in sorted(set(paths))}
    lock['selection_condition'] = {'dev_within_source_spearman':chosen,'baselines_on_same_dev':history_dev,
                                   'original_18_thresholds_are_reporting_only':True,'new_model_choice_done_without_blind':True}
    with final.open('x',encoding='UTF-8') as f:
        json.dump(lock,f,indent=2,allow_nan=False,ensure_ascii=False);f.write('\n');f.flush();os.fsync(f.fileno())
    print(sha(final),flush=True)


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    args=parser.parse_args()
    os.umask(0o077)
    seal(require_root(args.root))
