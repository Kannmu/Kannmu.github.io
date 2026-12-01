"""Evaluate, lock, and export trained snapshot models offline."""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
import statistics
import time

import numpy as np
import torch

from snap_data import SIDE, decode, proxy, sha, write_json
from snap_model import Camera, choose, load_checkpoint


def read_lines(path):
    return [json.loads(line) for line in path.read_text(encoding='utf8').splitlines() if line.strip()]


def fingerprint(path):
    return sha(path.read_bytes())


def verification(manifest, model):
    return {'manifest_sha256': fingerprint(manifest), 'checkpoint_sha256': fingerprint(model)}


def lock(args):
    payload = verification(args.manifest,args.checkpoint)
    payload.update({'gate_threshold':args.threshold, 'protocol':args.protocol,
                    'turn_margin':args.turn_margin,
                    'model_source_sha256': fingerprint(Path(__file__).with_name('snap_model.py')),
                    'evaluation_source_sha256': fingerprint(Path(__file__))})
    with args.output.open('x',encoding='utf8') as file:
        file.write(json.dumps(payload,indent=2,allow_nan=False)+'\n')


def verified_rows(path, permit_test=False):
    root = path.parent.resolve()
    ids, seen = set(), set()
    for row in read_lines(path):
        if row['id'] in ids or row['sha256'] in seen:
            raise ValueError(f'duplicate input: {row["id"]}')
        ids.add(row['id']); seen.add(row['sha256'])
        if row['split'] == 'test' and not permit_test:
            raise ValueError('test photos require the matching freeze record')
        file = (root/row['path']).resolve()
        if not file.is_relative_to(root) or fingerprint(file) != row['sha256']:
            raise ValueError(f'invalid input content: {file}')
        yield row, decode(file)


@torch.inference_mode()
def predict(args):
    threshold = args.threshold
    turn_margin = args.turn_margin
    if args.lock:
        frozen = json.loads(args.lock.read_text(encoding='utf8'))
        if any(frozen[k] != v for k,v in verification(args.manifest,args.checkpoint).items()):
            raise ValueError('test manifest or checkpoint differs from freeze record')
        expected = {'model_source_sha256': fingerprint(Path(__file__).with_name('snap_model.py')),
                    'evaluation_source_sha256': fingerprint(Path(__file__))}
        if any(frozen[k] != v for k,v in expected.items()):
            raise ValueError('model or evaluation code differs from freeze record')
        threshold = frozen['gate_threshold']
        turn_margin = frozen['turn_margin']
    device = args.device
    model, checkpoint = load_checkpoint(args.checkpoint,device)

    def flush(batch):
        items, pixels, ratios = zip(*batch)
        pic = torch.from_numpy(np.stack(pixels)).to(device).permute(0,3,1,2).float().div(255)
        aspect = torch.tensor(ratios, device=device, dtype=torch.float32)
        values = model(pic.contiguous(memory_format=torch.channels_last),aspect[:,None].log())
        q, r, g, s = [v.cpu().numpy() for v in values[:4]]
        turns = values[4].cpu().numpy() if values[4] is not None else [None]*len(batch)
        for i,(row,ratio) in enumerate(zip(items,ratios)):
            choices = choose(q[i],r[i],g[i],s[i],ratio,threshold,turns[i],turn_margin)
            yield {'id':row['id'],'sha256':row['sha256'],'split':row['split'],
                   'turn_logits':turns[i].tolist() if turns[i] is not None else None,
                   'gate':float(g[i]),'gate_threshold':threshold,'choices':choices,
                   'checkpoint_sha256': model_digest,'epoch':checkpoint['epoch']}

    pending = []
    model_digest = fingerprint(args.checkpoint)
    torch.set_num_threads(2)
    with args.output.open('x',encoding='utf8') as output:
        for row, rgb in verified_rows(args.manifest,bool(args.lock)):
            pending.append((row,proxy(rgb),rgb.shape[1]/rgb.shape[0]))
            if len(pending) >= 32:
                for result in flush(pending):
                    output.write(json.dumps(result,allow_nan=False)+'\n')
                pending.clear()
        if pending:
            for result in flush(pending):
                output.write(json.dumps(result,allow_nan=False)+'\n')


def controlled(args):
    from snap_train import DEVICE, load_cache, validate
    model, checkpoint = load_checkpoint(args.checkpoint,DEVICE)
    if args.split == 'test':
        if not args.lock:
            raise ValueError('test requires a checkpoint freeze record')
        frozen = json.loads(args.lock.read_text(encoding='utf8'))
        if frozen['checkpoint_sha256'] != fingerprint(args.checkpoint):
            raise ValueError('checkpoint differs from freeze record')
    weak = load_cache(args.cache,'unsplash-'+args.split)
    human = load_cache(args.cache,'gaic-'+args.split)
    data = validate(model,weak,human,Camera(DEVICE),whole=True)
    write_json(args.output,{'checkpoint_sha256':fingerprint(args.checkpoint),'epoch':checkpoint['epoch'],
                            'split':args.split,**data})


def export(args):
    import onnx
    import onnxruntime as ort
    torch.set_num_threads(2)
    model, checkpoint = load_checkpoint(args.checkpoint,'cpu')
    gen = torch.Generator().manual_seed(20261201)
    rgb = torch.rand((1,3,SIDE,SIDE),generator=gen)
    aspect = torch.zeros((1,1))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    outputs = ['corners','log_ratios','edit_logit','candidate_logits']
    if model.orientation_enabled:
        outputs.append('turn_logits')
    torch.onnx.export(model,(rgb,aspect),str(args.output),input_names=['rgb','log_aspect'],
                      output_names=outputs,opset_version=17,dynamo=False)
    graph = onnx.load(str(args.output))
    onnx.checker.check_model(graph)
    max_error = [0.]*len(outputs)
    stats = {}
    batch = [torch.rand((1,3,SIDE,SIDE),generator=gen) for _ in range(20)]
    if args.dev_manifest:
        batch.extend(torch.from_numpy(proxy(image)[None]).permute(0,3,1,2).float()/255
                     for _,image in verified_rows(args.dev_manifest) if min(image.shape[:2]) >= 32)
    for threads in (1,2,4):
        options = ort.SessionOptions()
        options.intra_op_num_threads = threads
        options.inter_op_num_threads = 1
        session = ort.InferenceSession(str(args.output),options,providers=['CPUExecutionProvider'])
        samples = []
        for i,pic in enumerate(batch):
            ar = torch.tensor([[(-1+(i%9)/4)*.8]])
            values = {'rgb':pic.contiguous().numpy(),'log_aspect':ar.numpy()}
            with torch.inference_mode():
                official = model(pic,ar)
            predicted = session.run(outputs,values)
            for k,(a,b) in enumerate(zip(official,predicted)):
                max_error[k] = max(max_error[k],float(np.max(np.abs(a.numpy()-b))))
            for _ in range(5):
                start = time.perf_counter_ns()
                session.run(outputs,values)
                if i >= 5:
                    samples.append((time.perf_counter_ns()-start)/1e6)
        stats[str(threads)] = {'p50_ms':statistics.median(samples),
                               'p95_ms':float(np.percentile(samples,95)), 'runs':len(samples)}
    if max(max_error) >= .001:
        raise ValueError(f'ONNX parity regression: {max_error}')
    params = sum(p.numel() for p in model.parameters())
    params_seen, macs = [], []

    def record(layer, inputs, result):
        if isinstance(layer,torch.nn.Conv2d):
            macs.append(result.numel()*layer.in_channels//layer.groups*math.prod(layer.kernel_size))
        elif isinstance(layer,torch.nn.Linear):
            macs.append(result.numel()*layer.in_features)
        params_seen.append(layer)

    hooks = [module.register_forward_hook(record) for module in model.modules()
             if isinstance(module,(torch.nn.Linear,torch.nn.Conv2d))]
    with torch.inference_mode():
        model(rgb,aspect)
    for hook in hooks:
        hook.remove()
    write_json(args.report,{'checkpoint_sha256':fingerprint(args.checkpoint),'epoch':checkpoint['epoch'],
               'onnx_sha256':fingerprint(args.output),'onnx_bytes':args.output.stat().st_size,
               'parameters':params,'conv_linear_MACs':sum(macs),'input_size':SIDE,
               'graph_ops':sorted({op.op_type for op in graph.graph.node}),
               'parity_samples_per_setting':len(batch),'max_abs_error':dict(zip(outputs,max_error)),
               'warm_onnxruntime_cpu':stats,
               'timing_scope':'single-frame model graph execution. excludes image decode and final warp',
               'onnxruntime':ort.__version__})


def cli():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command',required=True)
    for command,run in (('predict',predict),('lock',lock),('controlled',controlled),('export',export)):
        sub = commands.add_parser(command)
        sub.set_defaults(run=run)
        sub.add_argument('checkpoint',type=Path)
        if command in ('predict','lock'):
            sub.add_argument('manifest',type=Path)
            sub.add_argument('--threshold',type=float,default=0.)
            sub.add_argument('--turn-margin',type=float,default=2.5)
        elif command == 'controlled':
            sub.add_argument('cache',type=Path)
            sub.add_argument('--split',choices=('val','test'),default='val')
        else:
            sub.add_argument('--dev-manifest',type=Path)
            sub.add_argument('--report',type=Path,required=True)
        sub.add_argument('output',type=Path)
        if command in ('predict','controlled'):
            sub.add_argument('--lock',type=Path)
        if command == 'predict':
            sub.add_argument('--device',default='cuda',choices=('cpu','cuda'))
        if command == 'lock':
            sub.add_argument('--protocol',required=True)
    args = parser.parse_args()
    args.run(args)


if __name__ == '__main__':
    cli()
