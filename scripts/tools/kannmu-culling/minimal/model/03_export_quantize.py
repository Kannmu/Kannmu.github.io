#!/usr/bin/env python3
"""Export the actual scalar graph and audit zero-calibration dynamic INT8."""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort
from onnxruntime.quantization import QuantType, quantize_dynamic
import timm
import torch

from contract import PAD, SIDE, put_json, require_niu, sha256, utc, zero_approximation
from network import PixelRanker
from pretrained import ensure


def cpu_session(source, threads=1):
    options = ort.SessionOptions()
    options.intra_op_num_threads = threads
    options.inter_op_num_threads = 1
    return ort.InferenceSession(source, sess_options=options, providers=['CPUExecutionProvider'])


def signature_matches(model):
    shape_ok = lambda vi, ty, dims: (vi.type.tensor_type.elem_type == ty and
        [(v.dim_param if v.HasField('dim_param') else v.dim_value) for v in vi.type.tensor_type.shape.dim] == dims)
    graph = model.graph
    return (len(graph.input) == len(graph.output) == 1 and graph.input[0].name == 'input' and graph.output[0].name == 'score'
            and shape_ok(graph.input[0], onnx.TensorProto.UINT8, ['N', SIDE, SIDE, 3])
            and shape_ok(graph.output[0], onnx.TensorProto.FLOAT, ['N']))


def normalization_output(graph):
    # Walk the standardization branch of the *actual* score graph before patch_embed.
    wire = 'input'
    for op in ('Cast', 'Transpose', 'Div', 'Sub', 'Div'):
        found = [n for n in graph.node if n.op_type == op and n.input and n.input[0] == wire]
        if len(found) != 1:
            raise ValueError(f'Cannot audit the unique normalization operator {op}')
        wire = found[0].output[0]
    return wire


def check_padding(path, model):
    note = zero_approximation()
    graph = onnx.shape_inference.infer_shapes(onnx.load(path))
    wire = normalization_output(graph.graph)
    branch = onnx.utils.Extractor(graph).extract_model(['input'], [wire])
    tensor = torch.tensor(PAD, dtype=torch.uint8).reshape(1, 1, 1, 3).expand(1, SIDE, SIDE, 3).contiguous()
    expected = model.normalize(tensor).detach().numpy()
    observed, = cpu_session(branch.SerializeToString()).run([wire], {'input': tensor.numpy()})
    analytic = np.asarray(note['z_analytic'], dtype=np.float64).reshape(1, 3, 1, 1)
    errors = {'onnx_vs_fp32_max_abs': float(np.abs(observed - expected).max()),
              'onnx_vs_analytic_max_abs': float(np.abs(observed.astype(np.float64) - analytic).max()),
              'fp32_vs_analytic_max_abs': float(np.abs(expected.astype(np.float64) - analytic).max())}
    if max(errors.values()) > 1e-5 or float(np.abs(observed).max()) > 0.005:
        raise ValueError(f'Padding pipeline differs numerically: {errors}')
    return note | errors | {'onnx_z': observed[0, :, 0, 0].tolist(), 'pytorch_z': expected[0, :, 0, 0].tolist(),
                            'max_error_limit': 1e-5, 'passed': True}


def compact_constants(model):
    """Share duplicate ONNX Constant tensors (notably the repeated RoPE tables).

    This is value-exact, uses only standard ONNX operators, and leaves each
    learned parameter and dynamic operation untouched.
    """
    graph = model.graph
    tables = {}
    aliases = {}
    kept = []
    for node in graph.node:
        if node.op_type == 'Constant' and len(node.output) == len(node.attribute) == 1:
            attr = node.attribute[0]
            if attr.name == 'value' and attr.type == onnx.AttributeProto.TENSOR:
                tensor = onnx.TensorProto()
                tensor.CopyFrom(attr.t)
                tensor.ClearField('name')
                value = tensor.SerializeToString(deterministic=True)
                original = tables.setdefault(value, node.output[0])
                if original != node.output[0]:
                    aliases[node.output[0]] = original
                    continue
        kept.append(node)
    if any(v.name in aliases for v in graph.output):
        raise ValueError('Refuse to alias an exterior ONNX output')
    for node in kept:
        for i, name in enumerate(node.input):
            if name in aliases:
                node.input[i] = aliases[name]
    del graph.node[:]
    graph.node.extend(kept)
    return len(aliases)


def export(model, out: Path, per_channel: bool):
    fp_path = out / 'kannmu_culling_fp32.onnx'
    pt = torch.full((1, SIDE, SIDE, 3), 127, dtype=torch.uint8)
    with torch.inference_mode():
        torch.onnx.export(model, (pt,), fp_path, input_names=['input'], output_names=['score'],
                          dynamic_axes={'input': {0: 'N'}, 'score': {0: 'N'}}, opset_version=17,
                          do_constant_folding=True, dynamo=False, external_data=False)
    fp = onnx.load(fp_path)
    merged_constants = compact_constants(fp)
    onnx.checker.check_model(fp)
    onnx.save(fp, fp_path)
    if not signature_matches(fp):
        raise ValueError('FP32 graph violates tensor contract')
    conv = [n for n in fp.graph.node if n.op_type == 'Conv']
    head = [n for n in fp.graph.node if n.op_type in {'MatMul', 'Gemm'} and '/head/' in n.name]
    if len(conv) != 1 or '/patch_embed/' not in conv[0].name or len(head) != 1:
        raise ValueError('Cannot identify exactly one patch_embed Conv and linear head')
    keep_head = head[0].name
    # ORT's integer-mode quantizer decomposes Gemm to MatMul + Add first.
    # Its generated MatMul alias is still the exact same protected linear head.
    quant_excludes = [conv[0].name, keep_head, *([keep_head + '_MatMul'] if head[0].op_type == 'Gemm' else [])]
    int_path = out / 'kannmu_culling_int8.onnx'
    quantize_dynamic(fp_path, int_path, weight_type=QuantType.QUInt8, per_channel=per_channel,
                     op_types_to_quantize=['MatMul', 'Gemm'], nodes_to_exclude=quant_excludes,
                     use_external_data_format=False)
    quant = onnx.load(int_path)
    onnx.checker.check_model(quant)
    if not signature_matches(quant):
        raise ValueError('Quantized graph violates tensor contract')
    initial = {t.name for t in fp.graph.initializer}
    q_init = {t.name: t for t in quant.graph.initializer}
    dense = [n for n in fp.graph.node if n.op_type in {'MatMul', 'Gemm'} and n.input[1] in initial and n.name != keep_head]
    leftover = [n.name for n in quant.graph.node if n.op_type in {'MatMul', 'Gemm'} and n.name in {m.name for m in dense}]
    remaining_denses = [n for n in quant.graph.node if n.op_type in {'Gemm', 'MatMul'} and len(n.input) > 1 and n.input[1] in q_init]
    fp_conv = next((n for n in quant.graph.node if n.name == conv[0].name and n.op_type == 'Conv'), None)
    if (len(dense) != 48 or leftover or fp_conv is None or len(remaining_denses) != 1
            or remaining_denses[0].name not in quant_excludes
            or q_init[remaining_denses[0].input[1]].data_type != onnx.TensorProto.FLOAT
            or q_init[fp_conv.input[1]].data_type != onnx.TensorProto.FLOAT):
        raise ValueError(f'Quantizer did not transform exactly 48 Transformer weights, leaving Conv and head FP32: {leftover}')
    for graph in (fp, quant):
        if any(t.data_location == onnx.TensorProto.EXTERNAL for t in graph.graph.initializer):
            raise ValueError('Unexpected external tensor data')
    padding = {'fp32': check_padding(fp_path, model), 'int8': check_padding(int_path, model)}
    rng = np.random.default_rng(43537)
    rgb = rng.integers(0, 256, (2, SIDE, SIDE, 3), dtype=np.uint8)
    sessions = {'fp32': cpu_session(fp_path), 'int8': cpu_session(int_path)}
    batch_smoke = {}
    for key, session in sessions.items():
        score, = session.run(['score'], {'input': rgb})
        if score.shape != (2,) or not np.isfinite(score).all() or np.any((score < 0) | (score > 100)):
            raise ValueError(f'{key} is not valid for batch size >1')
        batch_smoke[key] = score.tolist()
    return {
        'model_parameters': model.learned_parameters(), 'opset': 17, 'signature_matches': True,
        'mode': 'QUInt8 dynamic (no calibration set)', 'per_channel': per_channel,
        'merged_duplicate_constants': merged_constants,
        'kept_fp32_nodes': [fp_conv.name, remaining_denses[0].name], 'transformed_linear_weights': len(dense),
        'synthetic_dynamic_N2_scores': batch_smoke,
        'fp32': {'file': fp_path.name, 'bytes': fp_path.stat().st_size, 'sha256': sha256(fp_path)},
        'int8': {'file': int_path.name, 'bytes': int_path.stat().st_size, 'sha256': sha256(int_path)},
        'padding': padding, 'recorded_utc': utc(), 'onnx_version': onnx.__version__, 'ort_version': ort.__version__,
    }


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('private_experiment', type=Path)
    cli.add_argument('--probe', action='store_true', help='Use verified pretrained weights with untrained scalar head; not a release gate')
    cli.add_argument('--per-channel', action='store_true')
    args = cli.parse_args()
    os.umask(0o077)
    root = require_niu(args.private_experiment)
    torch.set_num_threads(1)
    timm.layers.set_fused_attn(False)
    torch.manual_seed(43537)
    if args.probe:
        out = root / 'preflight/export_probe'
        net = PixelRanker(ensure(root)).eval()
        weight_sha = None
    else:
        out = root / 'artifacts'
        weight = out / 'model_final_ema.pt'
        summary = json.loads((out / 'train_summary.json').read_text(encoding='utf-8'))
        weight_sha = sha256(weight)
        if summary['epochs_completed'] != 8 or summary['ema_sha256'] != weight_sha:
            raise ValueError('No fully verified final epoch 8 EMA')
        net = PixelRanker().eval()
        net.load_state_dict(torch.load(weight, map_location='cpu', weights_only=True))
    out.mkdir(mode=0o700, parents=True, exist_ok=True)
    report = export(net, out, args.per_channel) | {'probe_only': args.probe, 'ema_sha256': weight_sha}
    put_json(out / 'export_audit.json', report)
    print(json.dumps(report, indent=2), flush=True)


if __name__ == '__main__':
    main()
