#!/usr/bin/env python3
"""Seed the isolated resumable COCO acquisition without modifying sibling data."""
from __future__ import annotations

import argparse
from contextlib import ExitStack
import fcntl
import os
from pathlib import Path
import subprocess

from common import local_file, private_dir, require_private_root, sync_dir
from download_coco import download


def copy_snapshot(source: Path, destination: Path) -> Path:
    local_file(source)
    stage = destination.with_name(destination.name + '.seed')
    if stage.is_symlink():
        raise ValueError(f'not a regular private snapshot path: {stage}')
    subprocess.run(['cp', '--reflink=auto', '--sparse=always', '--', str(source), str(stage)], check=True)
    os.chmod(stage, 0o600)
    with stage.open('rb') as stream:
        os.fsync(stream.fileno())
    return stage


def acquire(root: Path, workers: int):
    data = private_dir(root / 'data')
    sibling = root.parent / 'aesthetic-end2end/data'
    with ExitStack() as stack:
        ours = stack.enter_context((data / '.minimal-acquisition.lock').open('a'))
        fcntl.flock(ours.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        origin_lock = sibling / '.train2017.lock'
        if origin_lock.is_file():
            previous = stack.enter_context(local_file(origin_lock).open('rb'))
            # Keep the sibling read locked until this download stops, so no
            # second range downloader is started against the same source.
            fcntl.flock(previous.fileno(), fcntl.LOCK_SH)
            if not (data / 'train2017.zip').exists() and not (data / 'train2017.zip.partial').exists():
                case = ('train2017.zip', 'train2017.source.json') if (sibling / 'train2017.zip').is_file() else (
                    'train2017.zip.partial', 'train2017.ranges.jsonl')
                primary, companion = case
                if (sibling / primary).is_file() and (sibling / companion).is_file():
                    archive = copy_snapshot(sibling / primary, data / primary)
                    ledger = copy_snapshot(sibling / companion, data / companion)
                    ledger.replace(data / companion)
                    archive.replace(data / primary)
                    sync_dir(data)
                    print(f'Non-destructive sparse snapshot from sibling cache: {primary}', flush=True)
        return download(data, workers)


def main():
    os.umask(0o077)
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('private_experiment', type=Path)
    cli.add_argument('--workers', type=int, default=12, choices=range(1, 13))
    args = cli.parse_args()
    acquire(require_private_root(args.private_experiment), args.workers)


if __name__ == '__main__':
    main()
