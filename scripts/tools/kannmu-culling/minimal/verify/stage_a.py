#!/usr/bin/env python3
"""Stage A image gates only: no blind inventory, labels, or predictions."""
from __future__ import annotations

import argparse
from collections import Counter
from io import BytesIO
import importlib
import json
import os
from pathlib import Path
import random
import sys

import numpy as np
import onnx
from PIL import Image, ImageFilter, ImageOps
from scipy.stats import spearmanr
import timm
import torch

for folder in ('model', 'resize'):
    sys.path.insert(0, str(Path(__file__).parent.parent / folder))
from contract import SIDE, SEED, put_json, require_niu, sha256, train_rows, utc, verified_resize_lock  # noqa: E402
from network import PixelRanker  # noqa: E402
from pixel_reference import decode_rgb, prepare_rgb  # noqa: E402
from pretrained import ensure  # noqa: E402
export_module = importlib.import_module('03_export_quantize')


def gate(passed, measured, threshold):
    return {'status': 'PASS' if passed else 'FAIL', 'pass': bool(passed), 'measured': measured, 'threshold': threshold}


def score_metrics(x, y):
    rho = None if np.ptp(x) == 0 or np.ptp(y) == 0 else float(spearmanr(x, y).statistic)
    delta = np.asarray(y) - np.asarray(x)
    abs_delta = np.abs(delta)
    return {'n': len(delta), 'spearman': rho, 'mae': float(abs_delta.mean()), 'max_abs_delta': float(abs_delta.max()),
            'mean_signed_delta': float(delta.mean()), 'mean_drop': float(-delta.mean()), 'strict_drop_fraction': float((delta < 0).mean()),
            'p50_p90_p95_p99_abs_delta': np.quantile(abs_delta, [0.50, 0.90, 0.95, 0.99]).tolist()}


def frame(row):
    path = Path(row['path'])
    if sha256(path) != row['sha256']:
        raise ValueError(f'Input bytes no longer match frozen QA record {row["id"]}')
    return decode_rgb(path)


def jpeg_rgb(image, quality):
    with BytesIO() as raw:
        image.save(raw, 'JPEG', quality=quality)
        raw.seek(0)
        return decode_rgb(raw)


def transform(image, gate_id):
    if gate_id == 'S1':
        width, height = image.size
        k = min(width // 4, height // 3)
        left, top = (width - 4 * k) // 2, (height - 3 * k) // 2
        with image.crop((left, top, left + 4 * k, top + 3 * k)) as crop:
            return jpeg_rgb(crop, 90)
    if gate_id == 'S2':
        return jpeg_rgb(image, 85)
    if gate_id == 'S3':
        return ImageOps.mirror(image)
    if gate_id == 'Q1':
        return image.filter(ImageFilter.GaussianBlur(radius=1.8))
    raise ValueError(gate_id)


def sample(rows, count, seed):
    once = {}
    for row in sorted(rows, key=lambda x: x['id']):
        once.setdefault(row['sha256'], row)
    return random.Random(seed).sample(list(once.values()), count)


def checked_models(root):
    out = root / 'artifacts'
    export = json.loads((out / 'export_audit.json').read_text(encoding='UTF-8'))
    train = json.loads((out / 'train_summary.json').read_text(encoding='UTF-8'))
    ema = out / 'model_final_ema.pt'
    ema_sha = sha256(ema)
    if export['probe_only'] or ema_sha != train['ema_sha256'] or ema_sha != export['ema_sha256'] or train['epochs_completed'] != 8:
        raise ValueError('Stage A requires the real final EMA of eight recorded epochs')
    for kind in ('fp32', 'int8'):
        graph = out / export[kind]['file']
        if graph.stat().st_size != export[kind]['bytes'] or sha256(graph) != export[kind]['sha256']:
            raise ValueError(f'Changed {kind} model')
    timm.layers.set_fused_attn(False)
    pytorch = PixelRanker().eval()
    pytorch.load_state_dict(torch.load(ema, weights_only=True, map_location='cpu'))
    return pytorch, train, export, out / export['int8']['file']


def fp32_scores(rows, model, kernel, int8_session=None):
    if not torch.cuda.is_available():
        raise RuntimeError('PyTorch FP32 QA must run on Niu CUDA')
    torch.set_float32_matmul_precision('highest')
    # cuBLAS highest does not configure cuDNN Conv; don't permit TF32 in FP32 reference scoring.
    torch.backends.cudnn.conv.fp32_precision = 'ieee'
    model = model.to('cuda')
    predictions, int8_scores = [], []
    with torch.inference_mode():
        for start in range(0, len(rows), 8):
            views = []
            for row in rows[start:start+8]:
                with frame(row) as image:
                    views.append(prepare_rgb(image, kernel))
            tensor = torch.from_numpy(np.stack(views)).to('cuda')
            result = model(tensor).cpu().numpy()
            if not np.isfinite(result).all() or np.any((result < 0) | (result > 100)):
                raise ValueError('Invalid final PyTorch scores')
            predictions.extend(result.tolist())
            if int8_session is not None:
                for rgb in views:
                    values, = int8_session.run(['score'], {'input': rgb[None, ...]})
                    if values.shape != (1,) or not 0 <= float(values[0]) <= 100:
                        raise ValueError('Invalid native Python INT8 parity decomposition score')
                    int8_scores.append(float(values[0]))
    return predictions if int8_session is None else (predictions, int8_scores)


def graph_and_train_gates(root, model, train, export, path, manifest_sha):
    g = onnx.load(path)
    onnx.checker.check_model(g)
    signature = export_module.signature_matches(g) and export['signature_matches'] and len(g.graph.output) == 1
    initial = PixelRanker(ensure(root)).eval().net.patch_embed.proj.weight.detach()
    patch = model.net.patch_embed.proj.weight.detach().cpu()
    change = float((patch - initial).double().norm() / initial.double().norm())
    unique = train['actual_unique_input_counts']['unsplash-lite/1']
    coverage = (train['input_lock']['manifest_sha256'] == manifest_sha
                and train['input_lock']['resize_lock_sha256'] == sha256(root / 'preflight/resize_parity_lock.json')
                and len(train['epoch_input_evidence']) == 8
                and all(ep['unique_train_ids'] == {'unsplash-lite': 24997, 'coco-casual': 25000}
                        for ep in train['epoch_input_evidence']))
    if not np.isclose(change, train['first_patch_embed_relative_l2_change'], atol=1e-8, rtol=0):
        raise ValueError('Final EMA first-layer movement does not match training evidence')
    return {'M1': gate(path.stat().st_size <= 8_000_000, {'bytes': path.stat().st_size}, {'maximum_bytes': 8_000_000}),
            'M2': gate(model.learned_parameters() == export['model_parameters'] <= 6_000_000,
                       {'learned_parameters': model.learned_parameters()}, {'maximum_parameters': 6_000_000}),
            'M3': gate(signature, {'signature_matches': signature, 'input_count': len(g.graph.input),
                                   'output_count': len(g.graph.output)}, {'signature_matches': True}),
            'M4': gate(coverage and unique == 24997 and change >= 0.01,
                       {'actual_unique_unsplash_inputs': unique, 'patch_relative_l2_change': change, 'all_epoch_coverage': coverage},
                       {'actual_unique_unsplash_inputs': 24997, 'minimum_patch_relative_l2_change': 0.01})}


def assert_qa_sha_only(root, records, name):
    import subprocess
    qa = root / 'qa'
    probes = {Path(r['path']).resolve(strict=True): r for r in records}
    if any(not p.is_relative_to(qa) or sha256(p) != r['sha256'] for p, r in probes.items()):
        raise ValueError('Original QA bytes moved or changed')
    candidates = qa / f'{name}_candidates_blind_sha_only.jsonl'
    candidates.write_text(''.join(json.dumps({'domain': 'qa-nonblind', 'path': str(p), 'sha256': r['sha256']}) + '\n'
                                  for p, r in sorted(probes.items())), encoding='UTF-8')
    receipt_path = qa / f'{name}_candidates_overlap.json'
    subprocess.run(['/usr/bin/python3', '-B', str(root / 'code/data/sha_overlap.py'), str(root),
                    str(candidates), str(receipt_path), '--qa'], check=True)
    receipt = json.loads(receipt_path.read_text(encoding='UTF-8'))
    if (receipt['candidate_manifest_sha256'] != sha256(candidates) or not receipt['candidate_encoded_bytes_rehashed']
            or receipt['intersections'] != {'avt': 0, 'commons_test': 0, 'koniq10k': 0}
            or receipt['rejected_candidate_sha256']):
        raise ValueError('QA fixtures are not strictly SHA-disjoint from blind tests')
    return receipt_path


def model_gates(root, rows, model, train, export, int8_path, manifest_sha, kernel, only_q1=False):
    limit = {'S1': (3.0, 0.920), 'S2': (2.0, 0.960), 'S3': (1.5, 0.980)}
    out = root / 'qa'
    out.mkdir(mode=0o700, exist_ok=True)
    report_path = out / 'stage_a_python.json'
    if only_q1:
        report = json.loads(report_path.read_text(encoding='UTF-8'))
        if report['int8_sha256'] != export['int8']['sha256'] or report['ema_sha256'] != export['ema_sha256']:
            raise ValueError('Q1 continuation must be on the identical Phase A candidate')
        results = report['gates']
    else:
        results = graph_and_train_gates(root, model, train, export, int8_path, manifest_sha)
    int8 = export_module.cpu_session(int8_path, threads=4)

    def score(rgb):
        # Dynamic input quantization depends on batch composition. Use N=1 as the browser does.
        values, = int8.run(['score'], {'input': rgb[None, ...]})
        x = float(values[0])
        if not 0 <= x <= 100:
            raise ValueError('Invalid final INT8 score')
        return x

    positives = [r for r in rows if r['label'] == 1]
    def result_report():
        return {'stage': 'A', 'scope': 'python-model', 'gates': results,
                'int8_sha256': export['int8']['sha256'], 'ema_sha256': export['ema_sha256'],
                'manifest_train_sha256': manifest_sha, 'recorded_utc': utc()}

    checks = [(3, 'Q1')] if only_q1 else list(enumerate(('S1', 'S2', 'S3', 'Q1')))
    for k, g in checks:
        subset = [r for r in positives if 3*r['width'] != 4*r['height']] if g == 'S1' else (rows if g == 'S3' else positives)
        if g == 'Q1':
            q1_inventory = out / 'q1_original_inventory.json'
            if not q1_inventory.is_file():
                results[g] = {'status': 'NOT_RUN', 'pass': None, 'measured': None,
                              'threshold': {'n': 300, 'gaussian_radius_px': 1.8, 'minimum_strict_drop_fraction': .85, 'minimum_mean_drop': 4.},
                              'reason': 'Original-file Q1 inventory missing; not using reduced training proxies'}
                continue
            picked = json.loads(q1_inventory.read_text(encoding='UTF-8'))['photos']
            if len(picked) != 300 or len({r['id'] for r in picked}) != 300 or len({r['sha256'] for r in picked}) != 300:
                raise ValueError('Q1 requires exactly 300 unmodified original files from distinct source photos')
            assert_qa_sha_only(root, picked, 'q1')
        else:
            picked = sample(subset, 300, SEED + 100 + k)
        pairs = []
        for row in picked:
            with frame(row) as im, transform(im, g) as modified:
                before_rgb = prepare_rgb(im, kernel)
                after_rgb = prepare_rgb(modified, kernel)
                before, after = score(before_rgb), score(after_rgb)
                pixel_mae = float(np.abs(before_rgb.astype(np.int16) - after_rgb).mean())
                pairs.append({'id': row['id'], 'original': before, 'transformed': after, 'delta': after - before,
                              'pixel_mae_rgb_uint8': pixel_mae, 'oriented_width': im.width, 'oriented_height': im.height,
                              'transformed_width': modified.width, 'transformed_height': modified.height,
                              'retained_area_fraction': (modified.width * modified.height) / (im.width * im.height)})
        metrics = score_metrics([r['original'] for r in pairs], [r['transformed'] for r in pairs])
        metrics['pixel_mae_p50_p95_max'] = np.quantile([r['pixel_mae_rgb_uint8'] for r in pairs], [.5, .95, 1]).tolist()
        metrics['identical_input_count'] = sum(r['pixel_mae_rgb_uint8'] == 0 for r in pairs)
        metrics['largest_score_changes'] = sorted(pairs, key=lambda row: -abs(row['delta']))[:8]
        if g in ('Q1', 'S1'):
            if g == 'Q1':
                measure = lambda r: r['oriented_width'] * r['oriented_height']
                segments = [('<2 MP', 0, 2e6), ('2–8 MP', 2e6, 8e6), ('8–24 MP', 8e6, 24e6), ('≥24 MP', 24e6, float('inf'))]
            else:
                measure = lambda r: r['retained_area_fraction']
                segments = [('<50% retained', 0, .50), ('50–75% retained', .50, .75), ('≥75% retained', .75, 1.01)]
            metrics['error_segments'] = {}
            for name, lo, hi in segments:
                part = [r for r in pairs if lo <= measure(r) < hi]
                if part:
                    metrics['error_segments'][name] = score_metrics([r['original'] for r in part], [r['transformed'] for r in part]) | {
                        'pixel_mae_mean': float(np.mean([r['pixel_mae_rgb_uint8'] for r in part]))}
        if g == 'Q1':
            results[g] = gate(metrics['strict_drop_fraction'] >= .85 and metrics['mean_drop'] >= 4., metrics,
                              {'n': 300, 'gaussian_radius_px': 1.8, 'minimum_strict_drop_fraction': .85, 'minimum_mean_drop': 4.})
        else:
            mae, rho = limit[g]
            results[g] = gate(metrics['mae'] <= mae and metrics['spearman'] is not None and metrics['spearman'] >= rho, metrics,
                              {'n': 300, 'maximum_mae': mae, 'minimum_spearman': rho})
        put_json(out / f'{g}_pairs.json', pairs)
        put_json(report_path, result_report())
        print(json.dumps({g: results[g]}, allow_nan=False), flush=True)
    if only_q1:
        put_json(report_path, result_report())
        return
    selected = []
    for y in (0, 1):
        for b in range(5):
            selected.extend(sample([r for r in rows if r['label'] == y and r['bucket'] == b], 20, SEED + 200 + 5*y + b))
    fp32 = fp32_scores(selected, model, kernel)
    int_scores = []
    for row in selected:
        with frame(row) as im:
            int_scores.append(score(prepare_rgb(im, kernel)))
    metrics = score_metrics(fp32, int_scores)
    results['P1'] = gate(metrics['spearman'] is not None and metrics['spearman'] >= .992 and metrics['max_abs_delta'] <= 2.0,
                         metrics, {'n': 200, 'minimum_spearman': .992, 'maximum_abs_delta': 2.0})
    put_json(out / 'P1_pairs.json', [{'id': row['id'], 'fp32': f, 'int8': q, 'delta': q-f}
                                     for row, f, q in zip(selected, fp32, int_scores)])
    put_json(report_path, result_report())
    print(json.dumps({'P1': results['P1']}, allow_nan=False), flush=True)


def browser_fixtures(root, rows, model, export, kernel, int8_path):
    qa = root / 'qa'
    inventory = json.loads((qa / 'original_inventory.json').read_text(encoding='UTF-8'))
    parity, latency, warmup = (inventory[k] for k in ('parity', 'latency', 'warmup'))
    if [len(parity), len(latency), len(warmup)] != [50, 58, 3]:
        raise ValueError('Original JPEG fixture counts are incomplete')
    if len({r['sha256'] for r in latency + warmup}) != 61:
        raise ValueError('Timed and warm-up input JPEGs must be distinct')
    receipt_path = assert_qa_sha_only(root, parity + latency + warmup, 'browser')
    refs, quant = fp32_scores(parity, model, kernel, int8_session=export_module.cpu_session(int8_path, threads=2))
    originals = [r for r in rows if r['label'] == 0]
    small_for_tool = [r for r in originals if Path(r['path']).stat().st_size <= 140 * 1024]
    webmcp = [{'id': f'mcp{i+1}', 'path': row['path'], 'sha256': row['sha256']}
              for i, row in enumerate(sample(small_for_tool, 5, SEED + 704))]
    nested = qa / 'browser-folder-1001'
    nested.mkdir(mode=0o700, exist_ok=True)
    folder = []
    for i, row in enumerate(sample(originals, 1001, SEED + 703)):
        source = Path(row['path'])
        rel = Path(f'album-{i % 7:02}') / f'part-{i % 19:02}' / (str(i) + '.jpg')
        dest = nested / rel
        dest.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
        if not dest.exists():
            os.link(source, dest)
        if sha256(dest) != row['sha256']:
            raise ValueError('Changed source file in browser album')
        folder.append({'path': rel.as_posix(), 'sha256': row['sha256']})
    result = {'provenance': 'nonblind-stage-a', 'fp32_ema_sha256': export['ema_sha256'],
              'original_inventory_sha256': sha256(qa / 'original_inventory.json'), 'sha_overlap_receipt_sha256': sha256(receipt_path),
              'parity': [r | {'python_score': x, 'python_int8_score': y} for r, x, y in zip(parity, refs, quant)],
              'latency': latency, 'warmup': warmup,
              'webmcp': webmcp, 'folder': {'root': str(nested), 'files': folder}}
    put_json(qa / 'browser_fixtures.json', result)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('private_experiment', type=Path)
    phase = cli.add_mutually_exclusive_group()
    phase.add_argument('--browser-fixtures', action='store_true', help='Only assemble the browser pack and reference scores')
    phase.add_argument('--q1-only', action='store_true', help='Append Q1 to existing Phase A on the identical frozen candidate')
    args = cli.parse_args()
    os.umask(0o077)
    root = require_niu(args.private_experiment)
    if (root / 'qa/stage_b_once.json').exists():
        raise ValueError('Phase A reports must never be regenerated after blind evaluation begins')
    kernel = verified_resize_lock(root)['python_resampling']
    rows, manifest_sha = train_rows(root)
    torch.set_num_threads(2)
    model, record, export, path = checked_models(root)
    if args.browser_fixtures:
        browser_fixtures(root, rows, model, export, kernel, path)
    else:
        model_gates(root, rows, model, record, export, path, manifest_sha, kernel, only_q1=args.q1_only)


if __name__ == '__main__':
    main()
