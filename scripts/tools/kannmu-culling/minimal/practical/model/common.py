"""Private practical experiment helpers (training code never imports blind loaders)."""
from __future__ import annotations

from hashlib import file_digest
import json
from pathlib import Path
import socket
import time

SEED = 43537
PRETRAIN_TAG = 'mobilenetv4_conv_small.e2400_r224_in1k'
PRETRAIN_SHA256 = '7a7102ec18f62bbfb555b6fe829bbb5af749516b84174926c29ffdfdfc03aec4'


def require_root(input_path):
    p = Path(input_path).resolve(strict=True)
    expected = Path.home() / 'Work/KannmuCulling/aesthetic-minimal/practical'
    if socket.gethostname() != 'NiuLab-Zero' or p != expected or p.stat().st_mode & 0o077:
        raise ValueError('Run the private owner-only practical experiment on NiuLab-Zero')
    return p


def sha(path):
    with Path(path).open('rb') as f:
        return file_digest(f, 'sha256').hexdigest()


def load(path):
    return json.loads(Path(path).read_text(encoding='UTF-8-sig'))


def rows(path):
    with Path(path).open(encoding='UTF-8-sig') as f:
        return [json.loads(x) for x in f if x.strip()]


def save_json(path, value):
    path = Path(path)
    temp = path.with_suffix(path.suffix + '.tmp')
    temp.write_text(json.dumps(value, indent=2, allow_nan=False, ensure_ascii=False) + '\n', encoding='UTF-8')
    temp.replace(path)


def utc():
    return time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())


def pretrained(root):
    path = root / 'pretrained' / (PRETRAIN_TAG + '.safetensors')
    if sha(path) != PRETRAIN_SHA256:
        raise ValueError('Unverified student backbone weights')
    return path


def admissible(row):
    if (row['split'] not in ('train', 'dev') or row['axis'] not in ('appeal', 'quality')
            or not 0 <= float(row['target']) <= 1 or len(row['sha256']) != 64
            or not Path(row['path']).is_absolute()):
        raise ValueError('Invalid supervision row')
    return row


def private_input_path(root, record):
    path = Path(record['path']).resolve(strict=True)
    if not (path.is_relative_to(Path.home() / 'Work') or path.is_relative_to(Path.home() / 'Temp')):
        raise ValueError('Not a Niu-Lab research path')
    return path
