#!/usr/bin/env python3
"""Seal full nonblind acceptance, or execute the one permitted blind pass."""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import importlib
import json
from pathlib import Path
import os
import sys

import numpy as np
from scipy.stats import rankdata

for folder in ('model', 'resize', 'data'):
    sys.path.insert(0, str(Path(__file__).parent.parent / folder))
from contract import require_niu, put_json, sha256, utc, verified_resize_lock  # noqa: E402
from pixel_reference import decode_rgb, prepare_rgb  # noqa: E402
from sha_overlap import AVT, AVT_LIST, AVT_LOCK, COMMONS, EXCLUDED, KONIQ_IMAGES, PINS, cohort_sha  # noqa: E402
from stage_a import gate, score_metrics  # noqa: E402

MODEL_GATES = {'M1', 'M2', 'M3', 'M4', 'S1', 'S2', 'S3', 'Q1', 'P1'}
WEB_GATES = {'P2', 'P3', 'L1', 'L2', 'L3'}
ONCE = 'qa/stage_b_once.json'
LOCK = 'qa/release_lock.json'
SOURCE_FILES = {'model_final_ema.pt', 'kannmu_culling_fp32.onnx', 'kannmu_culling_int8.onnx', 'export_audit.json', 'train_summary.json'}
KONIQ_TRUTH = KONIQ_IMAGES.parent / 'train-manifest.jsonl'
KONIQ_TRUTH_SHA = 'bf1e009bf3a8e4eae0aadbc80686294e584720bc4276bdcf1a1a86ad025561a1'


def load(path: Path):
    return json.loads(path.read_text(encoding='UTF-8-sig'))


def require_pinned(path: Path, expected: str) -> Path:
    if not path.is_file() or path.is_symlink() or sha256(path) != expected:
        raise ValueError(f'Cannot verify pinned {path.name} bytes')
    return path


def rows(path):
    with path.open(encoding='UTF-8-sig') as file:
        return [json.loads(s) for s in file if s.strip()]


def required_passes(report, expected):
    report_gates = report['gates']
    if set(report_gates) != expected or not all(g['status'] == 'PASS' and g['pass'] is True
                                                and isinstance(g['measured'], dict) for g in report_gates.values()):
        return False
    m = {key: value['measured'] for key, value in report_gates.items()}
    if expected == MODEL_GATES:
        return (0 < m['M1']['bytes'] <= 8_000_000 and 0 < m['M2']['learned_parameters'] <= 6_000_000
                and m['M3']['signature_matches'] is True and (m['M3']['input_count'], m['M3']['output_count']) == (1, 1)
                and m['M4']['actual_unique_unsplash_inputs'] == 24_997 and m['M4']['patch_relative_l2_change'] >= .01
                and m['M4']['all_epoch_coverage'] is True
                and all(m[key]['n'] == 300 and m[key]['mae'] <= mae and m[key]['spearman'] >= rho
                        for key, mae, rho in (('S1', 3., .920), ('S2', 2., .960), ('S3', 1.5, .980)))
                and m['Q1']['n'] == 300 and m['Q1']['strict_drop_fraction'] >= .85 and m['Q1']['mean_drop'] >= 4.
                and m['P1']['n'] == 200 and m['P1']['spearman'] >= .992 and m['P1']['max_abs_delta'] <= 2.)
    p2, p3, l1, l2, l3 = (m[k] for k in ('P2', 'P3', 'L1', 'L2', 'L3'))
    return (p2['n'] == 50 and p2['spearman'] >= .99 and p2['max_absolute_score_delta'] <= 2.5
            and p3['max_absolute_score_delta'] == 0. and p3['order_agreement'] == 1.
            and p3['page_file_isolation'] is True and p3['native_cdp'] is True
            and all(x['n_measured'] == 58 and x['n_prespecified'] == 58 and x['n_failed'] == 0
                    and x['runtime']['backend'] == 'wasm' and x['runtime']['numThreads'] == 1
                    and x['runtime']['proxy'] is False and x['runtime']['executionProviders'] == ['wasm'] for x in (l1, l2))
            and l1['milliseconds']['median'] <= 160 and l1['milliseconds']['p95'] <= 240 and l1['milliseconds']['max'] <= 300
            and l2['milliseconds']['median'] <= 120 and l2['milliseconds']['p95'] <= 170
            and l3['n'] == 1001 and l3['csv_exported_rows'] == 1001 and l3['crashes'] == 0 and l3['nested'] is True
            and l3['bounded_memory_no_observed_leak'] is True and l3['full_descending_sort'] is True)


def check_stage_a(root: Path):
    audit_paths = [root / 'qa' / name for name in ('stage_a_python.json', 'stage_a_browser.json', 'browser_fixtures.json')]
    py, browser, fixture = map(load, audit_paths)
    if not required_passes(py, MODEL_GATES) or not required_passes(browser, WEB_GATES):
        raise ValueError('Stage A must be precisely 14/14 measured PASS')
    if py['stage'] != 'A' or py['scope'] != 'python-model' or fixture['provenance'] != 'nonblind-stage-a':
        raise ValueError('Stage A candidate evidence required')
    staged_path = root / 'web-stage/stage.json'
    staged = load(staged_path)
    if staged['schema'] != 'culling-private-web-stage/1' or staged['mode'] != 'stage-a-candidate':
        raise ValueError('Cannot seal a diagnostic or nonprivate preview')
    if (browser['web_fingerprint_sha256'] != staged['fingerprint_sha256']
            or browser['artifact']['sha256'] != staged['artifact']['sha256']
            or browser['artifact']['ema_sha256'] != staged['artifact']['ema_sha256']
            or browser['fixtures_sha256'] != sha256(audit_paths[2])):
        raise ValueError('Chromium gates ran against a different private preview or fixture file')
    artifact = root / 'artifacts'
    export = load(artifact / 'export_audit.json')
    if (export['probe_only'] or export['int8']['sha256'] != py['int8_sha256']
            or export['int8']['sha256'] != staged['artifact']['sha256']
            or export['ema_sha256'] != py['ema_sha256']
            or export['ema_sha256'] != fixture['fp32_ema_sha256']
            or export['ema_sha256'] != staged['artifact']['ema_sha256']
            or sha256(artifact / 'export_audit.json') != staged['artifact']['audit_sha256']):
        raise ValueError('Different model between the phase-A checks and staged release')
    for k in ('fp32', 'int8'):
        f = require_pinned(artifact / export[k]['file'], export[k]['sha256'])
        if f.stat().st_size != export[k]['bytes'] or f.parent != artifact or f.name not in SOURCE_FILES:
            raise ValueError('Modified or misplaced ONNX graph')
    require_pinned(artifact / 'model_final_ema.pt', export['ema_sha256'])
    data = root / 'manifests/dataset_audit.json'
    data_audit = load(data)
    if (data_audit['manifest_train_sha256'] != py['manifest_train_sha256']
            or data_audit['blind_sha256_intersections'] != {'avt': 0, 'commons_test': 0, 'koniq10k': 0}):
        raise ValueError('SHA-only eligibility audit no longer matches the trained manifest')
    manifest = require_pinned(root / 'manifests/manifest_train.jsonl', py['manifest_train_sha256'])
    resize = require_pinned(root / 'preflight/resize_parity_lock.json', staged['resize_sha256'])
    if staged['resize_sha256'] != browser['resize_sha256']:
        raise ValueError('Resize differs across verification and the scored website')
    static = root / 'web-stage/site'
    if not staged['files']:
        raise ValueError('Missing web fingerprint inventory')
    web_files = []
    for relative, digest in staged['files'].items():
        p = static / relative
        if p.resolve(strict=True) != p or not p.is_relative_to(static):
            raise ValueError('Unexpected staged preview file location')
        web_files.append(require_pinned(p, digest))
    code = Path(__file__).resolve().parent.parent
    if code != root / 'code':
        raise ValueError('Use the private Niu-Lab code snapshot')
    web_code = root / 'preview-repo/scripts/tools/kannmu-culling/minimal/web'
    read_sets = (code, web_code, web_code.parent / 'resize')
    if not web_code.is_dir():
        raise ValueError('The private browser code snapshot is missing')
    code_files = sorted(p for directory in read_sets for p in directory.rglob('*')
                        if p.is_file() and p.suffix in {'.py', '.mjs', '.cjs', '.txt', '.sh', '.ps1'})
    paths = [data, manifest, resize, staged_path, *audit_paths, *(artifact / name for name in SOURCE_FILES), *web_files, *code_files]
    return {'version': 1, 'candidate_sha256': export['int8']['sha256'], 'ema_sha256': export['ema_sha256'],
            'web_fingerprint_sha256': staged['fingerprint_sha256'], 'phase_a_passed_gates': sorted(MODEL_GATES | WEB_GATES),
            'blind_image_membership': data_audit['blind_sha_only_receipt'],
            'file_inventory_sha256': {str(p.relative_to(root)): sha256(p) for p in sorted(set(paths))}}


def exclusive(path: Path, value):
    with path.open('x', encoding='UTF-8') as file:
        json.dump(value, file, ensure_ascii=False, allow_nan=False, indent=2)
        file.write('\n')
        file.flush()
        os.fsync(file.fileno())


def seal(root):
    checked = check_stage_a(root)
    if (root / ONCE).exists():
        raise RuntimeError('The blind attempt has already started; cannot re-seal')
    if (root / LOCK).exists():
        saved = load(root / LOCK)
        if {k: v for k, v in saved.items() if k != 'sealed_at_utc'} != checked:
            raise ValueError('Existing release lock cannot be altered')
    else:
        exclusive(root / LOCK, checked | {'sealed_at_utc': utc()})
    print(f'Frozen 14/14 stage A results and release bytes: {sha256(root / LOCK)}', flush=True)


def blind_rows(root, lock):
    home = Path.home()
    exclusions = set(load(require_pinned(home / EXCLUDED, PINS[EXCLUDED])))
    avti = rows(require_pinned(home / AVT_LIST, PINS[AVT_LIST]))
    truth_hash = load(require_pinned(home / AVT_LOCK, PINS[AVT_LOCK]))['sha256']['sealed/test.jsonl']
    avty = {r['id']: float(r['mos']) for r in rows(require_pinned(home / AVT / 'sealed/test.jsonl', truth_hash))}
    common = rows(require_pinned(home / COMMONS, PINS[COMMONS]))
    koniq = rows(require_pinned(home / KONIQ_TRUTH, KONIQ_TRUTH_SHA))
    prepared = {
        'avt': [(r['id'], Path(r['path']), avty[r['id']], None) for r in avti if r['id'] not in exclusions],
        'commons_test': [(r['id'], Path(r['path']), int(r['y']), r['bytes_sha256']) for r in common if r['id'] not in exclusions],
        'koniq10k': [(r['metadata']['flickr_photo_id'], home / KONIQ_IMAGES / (r['metadata']['flickr_photo_id'] + '.jpg'),
                     float(r['metadata']['mos_raw_1_5']), r['metadata']['image_sha256']) for r in koniq],
    }
    truth_paths = {'avt': truth_hash, 'commons_test': PINS[COMMONS], 'koniq10k': KONIQ_TRUTH_SHA}
    for domain, corpus in prepared.items():
        pins = lock['blind_image_membership'][domain]
        if len(corpus) != pins['files'] or len(set(r[0] for r in corpus)) != pins['files']:
            raise ValueError(f'Wrong number of immutable blind IDs in {domain}')
        membership = []
        for ident, path, truth, known in corpus:
            if not path.is_relative_to(home) or not np.isfinite(truth):
                raise ValueError('Invalid blind file or target')
            digest = sha256(path)
            if known and known != digest:
                raise ValueError('Blind image bytes differ from the sealed source metadata')
            membership.append((ident, digest))
        if cohort_sha(membership) != pins['image_membership_sha256']:
            raise ValueError(f'Blind image bytes differ from the independently audited {domain} membership')
        prepared[domain] = [(ident, path, truth, digest) for (ident, path, truth, _), (_, digest) in zip(corpus, membership)]
    return prepared, truth_paths


def predict(model, data, kernel):
    def view(r):
        raw = r[1].read_bytes()
        import hashlib
        if hashlib.sha256(raw).hexdigest() != r[3]:
            raise ValueError('Blind source changed within the one permitted pass')
        with decode_rgb(raw) as image:
            return prepare_rgb(image, kernel)

    output = []
    with ThreadPoolExecutor(max_workers=4) as decoders:
        for base in range(0, len(data), 64):
            subset = data[base:base+64]
            for rgb in decoders.map(view, subset):
                seq, = model.run(['score'], {'input': rgb[None, ...]})
                value = float(seq[0])
                if not 0 <= value <= 100:
                    raise ValueError('Blind score invalid')
                output.append(value)
            if (base // 64) % 8 == 0:
                print(f'Frozen blind run: {len(output)}/{len(data)} images', flush=True)
    return np.asarray(output)


def describe(scores):
    return {'n': len(scores), 'std': float(np.std(scores)), 'min': float(np.min(scores)), 'max': float(np.max(scores)),
            'p05_p25_p50_p75_p95': np.quantile(scores, [.05, .25, .50, .75, .95]).tolist()}


def spearman_measure(scores, targets):
    rho = score_metrics(scores, targets)['spearman']
    rank_abs = np.abs(rankdata(scores) - rankdata(targets))
    return {'n': len(scores), 'spearman': rho, 'abs_rank_error_p50_p95_max': np.quantile(rank_abs, [.50, .95, 1.]).tolist(),
            'score_distribution': describe(scores)}


def evaluate(root):
    if (root / ONCE).exists():
        raise RuntimeError('Blind test already started once; retry forbidden even after failure')
    lock_path = root / LOCK
    lock = load(lock_path)
    if check_stage_a(root) != {k: v for k, v in lock.items() if k != 'sealed_at_utc'}:
        raise ValueError('Frozen bytes diverged after stage-A sealing')
    export_module = importlib.import_module('03_export_quantize')
    model = export_module.cpu_session(root / 'artifacts/kannmu_culling_int8.onnx', threads=4)
    kernel = verified_resize_lock(root)['python_resampling']
    lock_sha = sha256(lock_path)
    exclusive(root / ONCE, {'lock_sha256': lock_sha, 'status': 'ATTEMPT_ALLOCATED', 'began_at_utc': utc()})
    out = root / 'qa/stage_b.json'
    evidence = {'stage': 'B', 'lock_sha256': lock_sha, 'int8_sha256': lock['candidate_sha256'], 'gates': {}}
    try:
        corpora, truth_sha = blind_rows(root, lock)
        evidence['truth_source_sha256'] = truth_sha
        predictions = {}
        for domain, corpus in corpora.items():
            target = np.asarray([r[2] for r in corpus])
            scores = predict(model, corpus, kernel)
            predictions[domain] = scores
            if domain in ('avt', 'koniq10k'):
                key, minimum = ('E1', .350) if domain == 'avt' else ('E3', .550)
                metrics = spearman_measure(scores, target)
                evidence['gates'][key] = gate(metrics['spearman'] is not None and metrics['spearman'] >= minimum,
                                              metrics, {'minimum_spearman': minimum, 'n': len(corpus)})
            else:
                if set(target.tolist()) != {0, 1}:
                    raise ValueError('Expected genuine binary Commons truth')
                pos, neg = target == 1, target == 0
                p, n = int(pos.sum()), int(neg.sum())
                auc = float((rankdata(scores)[pos].sum() - p * (p + 1) / 2) / (p * n))
                evidence['gates']['E2'] = gate(auc >= .855, {'n': len(corpus), 'roc_auc': auc,
                            'positive_score_distribution': describe(scores[pos]), 'negative_score_distribution': describe(scores[neg])},
                            {'minimum_roc_auc': .855, 'n': 69})
            exclusive(root / f'qa/blind_{domain}_predictions.json',
                      [{'id': row[0], 'score': float(s)} for row, s in zip(corpus, scores)])
        merged = np.concatenate([predictions['avt'], predictions['commons_test']])
        d = describe(merged)
        d['iqr'] = d['p05_p25_p50_p75_p95'][3] - d['p05_p25_p50_p75_p95'][1]
        d['saturated_fraction'] = float(np.mean((merged <= 2) | (merged >= 98)))
        evidence['gates']['Q2'] = gate(len(merged) == 244 and d['std'] >= 10. and d['iqr'] >= 12. and d['saturated_fraction'] < .10,
                                      d, {'n': 244, 'minimum_std': 10., 'minimum_iqr': 12., 'exclusive_maximum_saturated_fraction': .10})
    except BaseException as error:
        exclusive(out, evidence | {'status': 'FAILED_INCOMPLETE_ONCE', 'finished_utc': utc(), 'error_type': type(error).__name__,
                                   'error': str(error)})
        raise
    exclusive(out, evidence | {'status': 'COMPLETE_ONCE', 'finished_utc': utc()})
    print('Blind pass completed once; evidence frozen', flush=True)


def main():
    cmd = argparse.ArgumentParser(description=__doc__)
    cmd.add_argument('private_experiment', type=Path)
    cmd.add_argument('action', choices=('seal', 'evaluate'))
    args = cmd.parse_args()
    os.umask(0o077)
    root = require_niu(args.private_experiment)
    (seal if args.action == 'seal' else evaluate)(root)


if __name__ == '__main__':
    main()
