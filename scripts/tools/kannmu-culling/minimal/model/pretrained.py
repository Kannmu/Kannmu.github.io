"""Fetch only the byte-identical official timm checkpoint, inside Niu-Lab."""
import argparse
import os
from pathlib import Path
import subprocess

from contract import require_niu, sha256, put_json

REVISION = 'e0a5e8afdf15429e356b1670af2850445a649f7a'
SHA = '35ed32c0ecf02e1bba40600f6ddbcd817e6b36a008dc894c1af2043af9cee7cb'
SIZE = 22_023_148
ROUTE = f'/timm/eva02_tiny_patch14_224.mim_in22k/resolve/{REVISION}/model.safetensors'
ORIGIN = 'https://huggingface.co' + ROUTE


def valid(path: Path) -> bool:
    return path.is_file() and not path.is_symlink() and path.stat().st_size == SIZE and sha256(path) == SHA


def ensure(root: Path, mirror=False) -> Path:
    directory = root / 'pretrained'
    directory.mkdir(exist_ok=True, mode=0o700)
    path = directory / 'model.safetensors'
    if path.exists():
        if not valid(path):
            raise ValueError('Existing pretrained artifact does not match the official pinned bytes')
        return path
    transport = 'https://hf-mirror.com' + ROUTE if mirror else ORIGIN
    partial = path.with_suffix('.partial')
    if not valid(partial):
        subprocess.run(['curl', '--fail', '--location', '--proto', '=https', '--proto-redir', '=https',
                        '--connect-timeout', '15', '--max-time', '180', '--retry', '2', '--continue-at', '-',
                        '--silent', '--show-error', '--output', str(partial), transport], check=True)
    if not valid(partial):
        raise ValueError('Official checkpoint SHA-256 or byte count mismatch')
    partial.replace(path)
    put_json(directory / 'provenance.json', {'url': ORIGIN, 'revision': REVISION, 'sha256': SHA,
                                             'bytes': SIZE, 'transport': transport})
    return path


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('private_experiment', type=Path)
    parser.add_argument('--mirror', action='store_true', help='Change transport only, not the pinned checkpoint')
    args = parser.parse_args()
    os.umask(0o077)
    print(ensure(require_niu(args.private_experiment), args.mirror), flush=True)
