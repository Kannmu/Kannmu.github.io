#!/usr/bin/env python3
"""Private event-driven orchestration; Phase B never starts unless A 14/14 passed."""
from __future__ import annotations

import argparse
import ctypes
from pathlib import Path
import fcntl
import json
import os
import select
import subprocess
import sys
import time

sys.path.insert(0, str(Path(__file__).parent.parent / 'model'))
from contract import require_niu  # noqa: E402


def wait_for_atomic_artifacts(paths: list[Path], timeout: float) -> None:
    """Block on actual Linux directory change notifications, not a polling loop."""
    libc = ctypes.CDLL(None, use_errno=True)
    initialize = libc.inotify_init1
    initialize.argtypes, initialize.restype = [ctypes.c_int], ctypes.c_int
    watch = libc.inotify_add_watch
    watch.argtypes, watch.restype = [ctypes.c_int, ctypes.c_char_p, ctypes.c_uint32], ctypes.c_int
    fd = initialize(os.O_CLOEXEC | os.O_NONBLOCK)
    if fd < 0:
        code = ctypes.get_errno()
        raise OSError(code, os.strerror(code))
    try:
        changes = 0x8 | 0x80 | 0x100  # CLOSE_WRITE, MOVED_TO, CREATE
        for folder in {p.parent for p in paths}:
            if watch(fd, os.fsencode(folder), changes) < 0:
                code = ctypes.get_errno()
                raise OSError(code, os.strerror(code), str(folder))
        deadline = time.monotonic() + timeout
        while missing := [p.name for p in paths if not p.is_file()]:
            dur = max(0, deadline - time.monotonic())
            if not select.select([fd], [], [], dur)[0]:
                raise TimeoutError(f'No ready evidence for {", ".join(missing)}')
            os.read(fd, 65536)
    finally:
        os.close(fd)


def run(root, timeout):
    out = root / 'logs'
    artifact = root / 'artifacts/export_audit.json'
    inventory = root / 'qa/original_inventory.json'
    blur = root / 'qa/q1_original_inventory.json'
    report = root / 'verification_report.json'
    base = Path(__file__).parent
    command = [sys.executable, '-B', str(base / '05_verify_release.py'), str(root)]
    stage_a = [sys.executable, '-B', str(base / 'stage_a.py'), str(root)]
    with (root / '.acceptance.lock').open('a') as lock:
        fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        if (root / 'qa/stage_b_once.json').exists():
            raise RuntimeError('No new experiment stage after the blind attempt opened')
        print('Waiting for fitted candidate and (nonblind) original JPEG inventory', flush=True)
        wait_for_atomic_artifacts([artifact, inventory], timeout)
        python_report = root / 'qa/stage_a_python.json'
        browser_report = root / 'qa/stage_a_browser.json'
        if python_report.exists() or browser_report.exists():
            raise ValueError('This automatic entry is for an initial run; use explicit Phase A recovery for existing reports')
        if not blur.exists():
            # Run the first group of model gates while fetching true Q1 originals.
            print('Starting early model gates without substitutes for original-file Q1', flush=True)
            with (out / 'stage-a-early.log').open('w', encoding='UTF-8') as log:
                subprocess.run(stage_a, stdout=log, stderr=subprocess.STDOUT, check=True)
            print('Early gates complete; waiting on actual Q1 originals before browser acceptance', flush=True)
            subprocess.run(command + ['report'], check=True)
            wait_for_atomic_artifacts([blur], timeout)
            with (out / 'stage-a-q1.log').open('w', encoding='UTF-8') as log:
                subprocess.run(stage_a + ['--q1-only'], stdout=log, stderr=subprocess.STDOUT, check=True)
            subprocess.run(command + ['browser'], check=False)
        else:
            subprocess.run(command + ['A'], check=False)
        snapshot = json.loads(report.read_text(encoding='UTF-8'))
        if snapshot['stage_a_pass_count'] != 14 or snapshot['failure_ids'] or snapshot['formal_gates_not_run'] != 4:
            print(json.dumps({'status': 'STOP_BEFORE_BLIND', 'measured_phase_a_passes': snapshot['stage_a_pass_count'],
                              'failed_gates': snapshot['failure_ids']}), flush=True)
            return 2
        subprocess.run(command + ['B'], check=True)
        return 0


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('private_experiment', type=Path)
    cli.add_argument('--dependency-timeout-seconds', type=int, default=5400)
    args = cli.parse_args()
    os.umask(0o077)
    if args.dependency_timeout_seconds < 1:
        cli.error('Timeout must be positive')
    sys.exit(run(require_niu(args.private_experiment), args.dependency_timeout_seconds))


if __name__ == '__main__':
    main()
