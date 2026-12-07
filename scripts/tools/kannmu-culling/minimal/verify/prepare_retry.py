#!/usr/bin/env python3
"""Preserve the complete first Phase A evidence before a fresh diagnostic retry."""
from __future__ import annotations

import argparse
import fcntl
import json
from pathlib import Path
import os
import sys

sys.path.insert(0, str(Path(__file__).parent.parent / 'model'))
from contract import require_niu, put_json, sha256, utc  # noqa: E402


NAMES = (
    'verification_report.json', 'VERIFICATION.md', 'qa/stage_a_python.json', 'qa/stage_a_browser.json',
    'qa/browser_fixtures.json', 'qa/P1_pairs.json', 'qa/S1_pairs.json', 'qa/S2_pairs.json', 'qa/S3_pairs.json',
    'qa/Q1_pairs.json', 'qa/train_stem_diagnosis.json', 'qa/failure_attribution.json',
    'logs/train.log', 'logs/export.log', 'web-stage/stage.json',
)


def load(p):
    return json.loads(p.read_text(encoding='UTF-8'))


def archive(root):
    qa = root / 'qa'
    with (root / '.acceptance.lock').open('a') as phase_lock, (root / '.fit.lock').open('a') as fit_lock:
        fcntl.flock(phase_lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        fcntl.flock(fit_lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        if any((qa / name).exists() for name in ('stage_b_once.json', 'release_lock.json', 'stage_b.json')):
            raise ValueError('Blind evaluation must be both unopened and unsealed before any retry')
        report = load(root / 'verification_report.json')
        if (report['blind_attempt_allocated'] or report['formal_gates_not_run'] != 4
                or report['gates']['M4']['status'] != 'FAIL' or report['gates']['P1']['status'] != 'FAIL'):
            raise ValueError('A complete Phase A with recorded M4/P1 failures is required for this targeted retry')
        diagnosis = load(qa / 'train_stem_diagnosis.json')
        artifact = root / 'artifacts'
        if (artifact.resolve(strict=True) != artifact or not artifact.is_dir()
                or diagnosis['locked_first_candidate_ema_sha256'] != sha256(artifact / 'model_final_ema.pt')
                or diagnosis['layer_changes']['stem']['raw'] >= .01):
            raise ValueError('Original failure is not bound to the diagnosed stem checkpoint')
        parent = qa / 'attempts'
        parent.mkdir(mode=0o700, exist_ok=True)
        if parent.resolve(strict=True) != parent:
            raise ValueError('Attempt archive is not the expected private directory')
        dest = parent / 'phase-a-first'
        dest.mkdir(mode=0o700)
        if dest.resolve(strict=True) != dest:
            raise ValueError('Unexpected attempt archive target')
        for name in NAMES:
            source = root / name
            if not source.exists():
                continue
            if source.resolve(strict=True) != source or not source.is_file():
                raise ValueError(f'Unexpected path in first-round evidence: {name}')
            target = dest / name
            target.parent.mkdir(mode=0o700, exist_ok=True, parents=True)
            if target.parent.resolve(strict=True) != target.parent or target.exists():
                raise ValueError('Refusing to overwrite attempt evidence')
            source.rename(target)
        original = dest / 'artifacts'
        if original.exists() or artifact.resolve(strict=True) != artifact:
            raise ValueError('Refusing to overwrite the previous private candidate')
        artifact.rename(original)
        result = {
            'first_attempt': str(dest.relative_to(root)), 'first_gates_report_sha256': sha256(dest / 'verification_report.json'),
            'first_model_ema_sha256': diagnosis['locked_first_candidate_ema_sha256'],
            'first_model_int8_sha256': report['sha256']['int8_onnx'],
            'first_failed_gates': report['failure_ids'], 'blind_attempt_allocated': False, 'recorded_utc': utc(),
            'retry_design': {
                'training': 'Fresh fixed 8 epochs from same official checkpoint/seed; scale only patch-projection group base LR by 3. No changes to block LLRD, training corpus, preprocessor, augmentation, BCE, EMA, image size, or architecture.',
                'quantization': 'Use dynamic QUInt8 per output channel for Transformer weights to reduce per-tensor range mismatch. Keep patch embedding and head FP32.',
                'browser': 'Probe image headers with a 16 KiB prefix and reuse its JPEG classification; preserve the 1 MiB validation fallback, original bytes and full native decode. No changed timing corpus, Canvas kernel, provider or admission caps.',
                'acceptance': 'All fourteen gates with same thresholds and same pre-specified original cohorts; no blind access.'},
        }
        put_json(parent / 'a1_retry_basis.json', result)
        print(json.dumps(result, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('private_experiment', type=Path)
    args = parser.parse_args()
    os.umask(0o077)
    archive(require_niu(args.private_experiment))
