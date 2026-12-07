#!/usr/bin/env python3
"""One permitted evaluation on three frozen blind references and three locked models."""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import socket
import sys
import time

from integrity import (AUDIT_SHA, BROWSER_PROOF, CANDIDATE_MANIFEST, CHECKPOINT, CODEC, COUNTS,
                       EVA_SHA, PUBLIC_SHA, REPORT, RUN_MARKER, STAGE, Frozen, lexical_path,
                       load_frozen, require_host, sha_bytes, stop_if_reserved)

SCHEMA = 'kannmu-culling-practical-blind/1'
CAVEATS = {
    'selection': 'Weights, source, score transform, codec, staged browser and actual product proof were locked before blind access. No blind results can select, calibrate, tune or rerun a candidate.',
    'reference_independence': 'Verify the original exact-SHA byte-membership receipt and the selected practical supervision SHA/source-ID disjointness. This is not a guarantee against semantic near-duplicates or prior foundation-model exposure.',
    'avt': 'The new candidate is evaluated externally across source on AVT’s Pixabay cohort from the same rating study. This is not a new independent study or evidence of cross-study replication.',
    'commons': 'The fixed deduplicated Commons comparison uses its original binary editorial/source proxy, not a general aesthetic consensus.',
    'koniq10k': 'KonIQ evaluates technical-quality MOS (the complete 10,073-image archive), not aesthetic appeal.',
    'published_baseline': 'The historical public release had exposure to some original KonIQ or study sources. Its numbers are retrospective comparisons, not independently blind cross-domain estimates; the previously private EVA-02 is a comparison, not a candidate.',
    'python_vs_browser': 'Use real evaluated ONNX bytes. Python preprocessing is declared per model; historical published Canvas is approximated by full-decode Pillow at the exact published geometry. These are Python-score metrics, not browser-score-parity claims.',
    'uncertainty': 'Intervals are exploratory paired percentile scene/group bootstraps, conditional on clustered sampling and these cohorts; no multiple-comparison adjustment or decisive superiority claim.',
    'burst': 'No ground truth for choosing near-duplicate frames in a photo burst; do not generalize to that decision.',
    'old_thresholds': 'Previous acceptance numbers are not release gates for the unlocked protocol. This report does not select or publish a model.',
}


def utc():
    return datetime.now(timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z')


def exclusive_json(path: Path, payload) -> str:
    """Exclusively create mode-600 bytes, fsync both file and parent directory."""
    if path.parent.resolve(strict=True) != path.parent or path.parent.stat().st_mode & 0o077:
        raise ValueError('Terminal record directory must be canonical and owner-only')
    data = (json.dumps(payload, ensure_ascii=False, allow_nan=False, indent=2) + '\n').encode('utf-8')
    fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, 'wb') as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    parent = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        os.fsync(parent)
    finally:
        os.close(parent)
    return sha_bytes(data)


def run_reserved(frozen: Frozen, work):
    """Call the blind opener only after one durable exclusive record is installed."""
    root = frozen.root
    stop_if_reserved(root)
    started_utc = utc()
    marker = {'schema': SCHEMA, 'status': 'ALLOCATED_NEVER_RETRY', 'started_utc': started_utc,
              'release_lock_sha256': frozen.lock_sha256, 'model_sha256': frozen.model_sha256,
              'web_fingerprint_sha256': frozen.web_fingerprint_sha256}
    marker_sha = exclusive_json(lexical_path(root, RUN_MARKER), marker)
    packet = {'schema': SCHEMA, 'started_utc': started_utc, 'host': socket.gethostname(),
              'release_lock_sha256': frozen.lock_sha256, 'attempt_marker_sha256': marker_sha,
              'model_sha256': frozen.model_sha256, 'web_fingerprint_sha256': frozen.web_fingerprint_sha256}
    result = lexical_path(root, REPORT)
    start = time.monotonic()
    try:
        report = work(marker_sha)
        exclusive_json(result, {**packet, **report, 'status': 'COMPLETE_ONCE', 'finished_utc': utc(),
                                'elapsed_seconds_after_reservation': time.monotonic() - start})
    except BaseException as error:
        # Do not log paths/labels/scores or partial metrics to stdout on a failed attempt.
        if not result.exists() and not result.is_symlink():
            exclusive_json(result, {**packet, 'status': 'FAILED_INCOMPLETE_ONCE', 'finished_utc': utc(),
                                    'error_type': type(error).__name__, 'no_retry': True})
        raise


def locked_evaluation(frozen, models, get_views, runtime, marker_sha):
    from inference import evaluate_photos
    from metrics import BOOT_DRAWS, BOOT_SEED, MODELS, discrimination, evaluate
    from references import open_blind_corpora
    import numpy as np

    home, cohorts, truth_pins = open_blind_corpora(frozen, attempt_sha256=marker_sha)
    numbers = {}
    displays = {}
    result_hashes = {}
    legacy_fallback_counts = {}
    for key, name in (('E1', 'avt'), ('E2', 'commons_test'), ('E3', 'koniq10k')):
        photos = cohorts[name]
        if len(photos) != COUNTS[name]:
            raise ValueError('Final inference does not allow subset evaluation')
        ranks, legacy_fallback_counts[name] = evaluate_photos(home, photos, models, get_views)
        display = {k: m.display(ranks[k]) for k, m in models.items()}
        numbers[key] = evaluate(name, [p.target for p in photos], [p.group for p in photos], ranks)
        if name != 'koniq10k':
            displays[name] = display
        # Provide an audit digest without distributing any per-image labels or predictions.
        rows = [[p.id, *(float(ranks[k][i]) for k in MODELS), *(float(display[k][i]) for k in MODELS)]
                for i, p in enumerate(photos)]
        result_hashes[name] = sha_bytes(json.dumps(rows, separators=(',', ':'), allow_nan=False).encode('utf-8'))
    merged = {k: np.concatenate([displays['avt'][k], displays['commons_test'][k]]) for k in MODELS}
    if any(len(s) != 244 for s in merged.values()):
        raise ValueError('Discrimination is predeclared on exactly 175+69 images')
    numbers['Q2'] = {'n': 244, 'cohorts': ['avt', 'commons_test'], 'models': {k: discrimination(s) for k, s in merged.items()}}
    return {
        'protocol': {'model_selection_from_blind_allowed': False, 'retry_allowed': False, 'old_thresholds_enforced': False,
                     'bootstrap': {'seed': BOOT_SEED, 'requested_draws_per_cohort': BOOT_DRAWS, 'unit': 'original pinned scene/group',
                                   'paired_resamples': True, 'ci': '95% percentile', 'undefined_statistics': 'null'},
                     'prediction_digest_columns': ['id', *[f'rank_{k}' for k in MODELS], *[f'display_{k}' for k in MODELS]]},
        'models': {'candidate': {'onnx_sha256': frozen.model_sha256, 'manifest_sha256': frozen.files[CANDIDATE_MANIFEST],
                                 'checkpoint_sha256': frozen.files[CHECKPOINT]},
                   'eva02': {'onnx_sha256': EVA_SHA}, 'published': {'onnx_sha256': PUBLIC_SHA}},
        'runtime': {**runtime, 'legacy_valid_rgb_profile_on_grayscale_fallbacks_by_cohort': legacy_fallback_counts},
        'browser_version_in_locked_product_proof': frozen.browser_version,
        'source_sha256': {'dataset_audit': AUDIT_SHA, 'browser_proof': frozen.files[BROWSER_PROOF],
                          'web_stage': frozen.files[STAGE], 'codec_lock': frozen.files[CODEC], 'reference_label_sources': truth_pins},
        'candidate_lineage': frozen.lineage, 'original_reference_receipt': frozen.receipt, 'ordered_predictions_sha256': result_hashes,
        'metrics': numbers, 'caveats': CAVEATS,
    }


def main(argv=None):
    cmd = argparse.ArgumentParser(description=__doc__)
    cmd.add_argument('private_experiment', type=Path, help='Use $HOME/Work/KannmuCulling/aesthetic-minimal on Niu-Lab')
    mode = cmd.add_mutually_exclusive_group(required=True)
    mode.add_argument('--preflight', action='store_true', help='Verify real nonblind lock/model/proof and synthetic graph I/O; no blind files are opened')
    mode.add_argument('--authorize-blind-run', action='store_true', help='Use only with direct authorization; consumes the one attempt even if interrupted')
    cmd.add_argument('--expected-lock-sha256', required=True, help='Preauthorized SHA-256 of practical/qa/release_lock.json')
    args = cmd.parse_args(argv)
    os.umask(0o077)
    try:
        root = require_host(args.private_experiment)
        frozen = load_frozen(root, args.expected_lock_sha256)
        from inference import create_models

        models, get_views, runtime = create_models(frozen)  # sealed artifacts and synthetic bytes only
        if load_frozen(root, args.expected_lock_sha256) != frozen:
            raise ValueError('Release inventory changed during synthetic preflight')
        if args.preflight:
            print(json.dumps({'status': 'READY_NOT_RUN', 'release_lock_sha256': frozen.lock_sha256,
                              'model_sha256': frozen.model_sha256, 'web_fingerprint_sha256': frozen.web_fingerprint_sha256,
                              'inference_batches': runtime['batches'], 'blind_files_opened': False}), flush=True)
            return 0
        run_reserved(frozen, lambda mark: locked_evaluation(frozen, models, get_views, runtime, mark))
        print(json.dumps({'status': 'COMPLETE_ONCE', 'release_lock_sha256': frozen.lock_sha256,
                          'report': str(root / REPORT)}), flush=True)
        return 0
    except (Exception, KeyboardInterrupt) as error:
        if args.authorize_blind_run and 'root' in locals() and (root / RUN_MARKER).exists():
            print(f'Blind attempt cannot be repeated ({type(error).__name__}); examine the private terminal record.', file=sys.stderr)
        else:
            print(f'Blocked before any blind access: {error}', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
