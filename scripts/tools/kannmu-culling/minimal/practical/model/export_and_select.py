#!/usr/bin/env python3
"""Choose on true human development ranks; quantize only using distinct train images."""
from __future__ import annotations

import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import os
from pathlib import Path
import random
import shutil
import time

import numpy as np
import onnx
import onnxruntime as ort
from onnxruntime.quantization import CalibrationDataReader, QuantFormat, QuantType, quantize_static
from scipy.stats import spearmanr, rankdata
import torch

from common import load, require_root, rows, save_json, sha, utc
from network import PhotoRank, ScoringGraph
from photo import PAD, SIDE, prepare
from train import admitted_supervision, numbers

PUBLIC_SHA = 'a3fcd260ab721144169568135142321f31984fdd0dc2697802d8489b60b00f2d'
EVA_SHA = 'ba166664c2e6354b2f2a775f6752387a8d1336aa24a55c609e36381c308daa76'


def session(path, threads=1):
    option = ort.SessionOptions()
    option.inter_op_num_threads = 1
    option.intra_op_num_threads = threads
    option.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    return ort.InferenceSession(path, providers=['CPUExecutionProvider'], sess_options=option)


def checked_pixels(records, function):
    import hashlib
    def loaded(record):
        data = Path(record['path']).read_bytes()
        if hashlib.sha256(data).hexdigest() != record['sha256']:
            raise ValueError(f'Changed decoded training/dev identity {record["id"]}')
        return function(data)
    with ThreadPoolExecutor(max_workers=8) as pool:
        return list(pool.map(loaded, records))


def infer(model, tensor, input_name='input', output_name='score'):
    # Use one original at a time, as the browser does, across all arithmetic variants.
    output = np.asarray([float(model.run([output_name], {input_name: p[None, ...]})[0][0]) for p in tensor])
    if not np.isfinite(output).all():
        raise ValueError('Non-finite model outputs')
    return output


def qa_model(model, dev, cache):
    scores = infer(model, cache)
    metrics = numbers([r['target'] for r in dev], scores, [r['domain'] for r in dev], [r['group'] for r in dev])
    return metrics, scores


class Stream(CalibrationDataReader):
    def __init__(self, tensor):
        self.arrays = tensor
        self.rewind()
    def get_next(self):
        chosen = next(self.current, None)
        return None if chosen is None else {'input': chosen[None, ...]}
    def rewind(self):
        self.current = iter(self.arrays)


def old_contracts(root, dev):
    import sys
    sys.path.insert(0, str(root.parent / 'code/resize'))
    from pixel_reference import decode_rgb, prepare_rgb
    from PIL import Image, ImageCms
    from photo import letterbox, view

    def old_pixels(data, side, fill):
        try:
            image = decode_rgb(data)
        except ImageCms.PyCMSError:
            # Some real AVT files encode grayscale samples but carry a valid RGB ICC.
            # Preserve the geometry and resolve the input color space instead of dropping a file.
            corrected, offset = view(data, side=side, faster_decode=False)
            with corrected:
                return letterbox(corrected, offset, side, fill)
        with image:
            if side == 252:
                return prepare_rgb(image, 'BILINEAR')
            width,height = image.size
            scale = min(1.,side/max(width,height))
            w,h = max(1, int(width*scale + .5)),max(1,int(height*scale+.5))
            with image.resize((w,h), Image.Resampling.BILINEAR) as scaled, Image.new('RGB',(side,side),fill) as box:
                box.paste(scaled,((side-w)//2,(side-h)//2))
                return np.array(box,dtype=np.uint8)
    y = [r['target'] for r in dev]; sources = [r['domain'] for r in dev]; groups = [r['group'] for r in dev]
    result = {}
    previous = root.parent / 'artifacts/kannmu_culling_int8.onnx'
    public = root / 'baselines/public.onnx'
    if sha(previous) != EVA_SHA or sha(public) != PUBLIC_SHA:
        raise ValueError('Pinned comparison weights mismatch')
    cached = checked_pixels(dev, lambda x: old_pixels(x,252,(123,117,104)))
    result['prior_eva'] = numbers(y, infer(session(previous, 3), cached), sources, groups)
    cached = checked_pixels(dev, lambda x: old_pixels(x,288,(124,116,104)))
    note = load(root / 'baselines/public.json')
    z = infer(session(public), cached, 'rgb_u8_nhwc','logit')
    cal = note['calibration']
    result['published_mobilenet'] = numbers(y, 100 / (1 + np.exp(-z * cal['slope']-cal['intercept'])), sources, groups)
    return result


def check_signature(path):
    m = onnx.load(path)
    onnx.checker.check_model(m)
    def fields(i):
        t = i.type.tensor_type
        return i.name, t.elem_type, [d.dim_param if d.HasField('dim_param') else d.dim_value for d in t.shape.dim]
    expected_i = ('input', onnx.TensorProto.UINT8, ['N',SIDE,SIDE,3])
    expected_o = ('score', onnx.TensorProto.FLOAT, ['N'])
    if list(map(fields, m.graph.input)) != [expected_i] or list(map(fields, m.graph.output)) != [expected_o]:
        raise ValueError('Strict single uint8 scoring tensor contract changed')


def export_candidate(root, scratch, model_id, dev, dev_pixels, training):
    note_path = root / 'artifacts/training' / (model_id + '.json')
    check = load(note_path)
    weights = note_path.with_suffix('.pt')
    if sha(weights) != check['checkpoint_sha256']:
        raise ValueError('Cannot choose from modified training metadata')
    chosen = torch.load(weights, weights_only=True,map_location='cpu')
    net = PhotoRank().eval()
    net.load_state_dict(chosen['model'])
    model = ScoringGraph(net, chosen['contribution']).eval()
    params = sum(p.numel() for name,p in net.named_parameters() if chosen['contribution'] or not name.startswith('quality.'))
    name = scratch / f'{model_id}.fp32.onnx'
    with torch.inference_mode():
        torch.onnx.export(model, (torch.zeros(1, SIDE,SIDE,3, dtype=torch.uint8),), name,
                          input_names=['input'],output_names=['score'],dynamic_axes={'input':{0:'N'},'score':{0:'N'}},
                          opset_version=17,do_constant_folding=True,dynamo=False,external_data=False)
    raw = session(name)
    m, scores = qa_model(raw, dev, dev_pixels)
    expected = []
    with torch.inference_mode():
        for p in dev_pixels[::5]:
            expected.append(float(model(torch.from_numpy(p[None,...]))[0]))
    nice = np.asarray(expected)
    fp_diff = float(np.abs(nice - scores[::5]).max())
    if fp_diff > .01:
        raise ValueError(f'Torch/FP32 ONNX numerical mismatch: {fp_diff}')
    table = {'fp32': {'file': str(name), 'stats': m, 'bytes': name.stat().st_size, 'torch_max_delta': fp_diff}}
    artifact = scratch / f'{model_id}.qdq.onnx'
    reader = Stream(training)
    quantize_static(name, artifact, reader, quant_format=QuantFormat.QDQ, activation_type=QuantType.QUInt8,
                    weight_type=QuantType.QInt8, per_channel=True, op_types_to_quantize=['Conv'],
                    extra_options={'ActivationSymmetric': False, 'WeightSymmetric': True})
    q = session(artifact)
    qm, p = qa_model(q, dev, dev_pixels)
    errors = abs(p - scores)
    q_rho = float(spearmanr(p, scores).statistic)
    delta = m['macro_spearman'] - qm['macro_spearman']
    # Not the old technical gate; a model-release risk screen grounded in score reproducibility.
    acceptable = np.isfinite(q_rho) and q_rho >= .985 and float(np.quantile(errors,.95)) <= 1.5 and delta <= .012
    table['qdq'] = {'file': str(artifact),'stats': qm,'bytes': artifact.stat().st_size,'vs_onnx_fp32_rank': q_rho, 'score_abs_p50_p95_max': np.quantile(errors,[.5,.95,1]).tolist(),
                    'macro_rho_loss': delta,'numerically_acceptable': bool(acceptable)}
    selected = 'qdq' if acceptable else 'fp32'
    # Output actual single-host Python runtime figures for characterization only; verified browser is separate.
    for key in ('fp32','qdq'):
        backend = session(table[key]['file'])
        for p in dev_pixels[:3]: infer(backend,[p])
        times = []
        for p in dev_pixels[:24]:
            t = time.perf_counter()
            infer(backend,[p]); times.append((time.perf_counter()-t)*1000)
        table[key]['diagnostic_ort_cpu_ms'] = np.quantile(times,[.5,.95,1]).tolist()
    q_bias = table['qdq']['diagnostic_ort_cpu_ms'][0] / table['fp32']['diagnostic_ort_cpu_ms'][0]
    if selected == 'qdq' and q_bias > 1.12:
        selected = 'fp32'
    return {'training': check['selected']['metrics'], 'epoch': chosen['epoch'], 'quality_contribution': chosen['contribution'],
            'learned_parameters': params,'checkpoint_path': str(weights),'checkpoint_sha256': sha(weights),
            'edition': selected,'comparison': table}


def experiment(root):
    out = root / 'artifacts'
    output = out / 'model.json'
    if output.exists():
        loaded = load(output)
        if sha(out/'kannmu_culling.onnx') != loaded['onnx_sha256'] or sha(out/'student.pt') != loaded['checkpoint_sha256']:
            raise ValueError('Cannot reuse model with changed file hashes')
        print('Reused existing selected candidate', flush=True)
        return
    records, cohort = admitted_supervision(root)
    dev = [r for r in records if r['split']=='dev' and r['axis']=='appeal']
    train = [r for r in records if r['split']=='train' and r['axis']=='appeal']
    scratch = out / 'export_comparisons'; scratch.mkdir(mode=0o700,exist_ok=True)
    source = root.parent / 'manifests/manifest_train.jsonl'
    source_audit = load(source.with_name('dataset_audit.json'))
    if source_audit['manifest_train_sha256'] != sha(source) or any(source_audit['blind_sha256_intersections'].values()):
        raise ValueError('Invalid photo-only quantization source')
    excluded = {d['sha256'] for d in records}
    unique = {r['sha256']:r for r in rows(source) if r['sha256'] not in excluded}
    calib = random.Random(9191).sample(list(unique.values()),196) + random.Random(8137).sample(train,min(60,len(train)))
    save_json(scratch/'calibration_members.json',[{k:r[k] for k in ('id','sha256','domain')} for r in calib])
    cal = checked_pixels(calib, prepare)
    dev_cache = checked_pixels(dev, prepare)
    models = {k:export_candidate(root,scratch,k,dev,dev_cache,cal) for k in ('direct','distilled')}
    prior = old_contracts(root, dev)
    def key(k):
        x = models[k]; m = x['comparison'][x['edition']]['stats']
        return m['macro_spearman'], m['macro_strong_pair'] if m['macro_strong_pair'] is not None else -1, -x['comparison'][x['edition']]['bytes']
    winner = max(models, key=key)
    config = models[winner]
    source = Path(config['comparison'][config['edition']]['file'])
    check_signature(source)
    graph = out / 'kannmu_culling.onnx'
    shutil.copyfile(source, graph.with_suffix('.next'))
    graph.with_suffix('.next').replace(graph)
    checkpoint = out / 'student.pt'
    shutil.copyfile(config['checkpoint_path'], checkpoint.with_suffix('.next'))
    checkpoint.with_suffix('.next').replace(checkpoint)
    summary = {'mode':winner,'variant':config['edition'],'chosen_for':'equal-weight within-source human appeal dev Spearman, then strong comparisons, then bytes',
               'candidates':models,'private_baselines':prior,'calibration_jpegs': len(calib),'authentic_dev_n':len(dev),
               'member_sha256':cohort['manifest_sha256'],'created_utc':utc(),'onnx_sha256':sha(graph)}
    save_json(out/'selection.json', summary)
    save_json(output, {'schema':'culling-practical-model/1','phase':'candidate','file':graph.name,'onnx_sha256':sha(graph),
                       'bytes':graph.stat().st_size,'checkpoint_file':checkpoint.name,'checkpoint_sha256':sha(checkpoint),
                       'selection_sha256':sha(out/'selection.json'),'side':SIDE,'padding_rgb':PAD,'model':winner,'format':config['edition'],
                       'parameters':config['learned_parameters'],'quality_contribution':config['quality_contribution'],
                       'trained_at_utc':utc()})
    print({'mode': winner, 'format': config['edition'], 'dev': key(winner), 'comparison_models': prior}, flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    args = parser.parse_args()
    os.umask(0o077)
    torch.set_num_threads(2)
    root = require_root(args.root)
    if (root/'qa/stage_b_once.json').exists() or (root/'qa/release_lock.json').exists():
        raise ValueError('No candidate selection after final model seal')
    experiment(root)
