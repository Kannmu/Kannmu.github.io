#!/usr/bin/env python3
"""Bind the selected measured native browser codec to the practical preview and Python reference."""
from pathlib import Path
import argparse
import os
import sys

sys.path.insert(0,str(Path(__file__).parent.parent/'model'))
from common import load, require_root, save_json, sha  # noqa: E402
from photo import PAD, SIDE  # noqa: E402


def bind(root):
    p = root/'codec_lock.json'
    result = load(p)
    opts = result['options']
    if (result['schema'] != 'kannmu-culling-practical-codec-lock/1' or result['status'] != 'LOCKED_PREPROCESSING'
            or result['module'] != 'practical-preprocess.mjs' or opts['mode'] != 'native-webcodecs'
            or opts['side'] != SIDE or tuple(opts['padding']) != PAD or not result['use_guard']):
        raise ValueError('Measured browser codec lock differs from training/serving RGB geometry')
    module = root/'preview-repo/scripts/tools/kannmu-culling/minimal/practical/web/practical-preprocess.mjs'
    if sha(module) != result['source_sha256']:
        raise ValueError('Serving codec source does not match the measured, guarded module')
    out = root/'qa/codec_lock.json'
    issued = result | {'side':SIDE,'padding_rgb':list(PAD),'mode':opts['mode'],'canvas_quality':opts['canvasQuality'],
        'producer_sha256':sha(p),'python_reference':{'faster_decode':True,'preprocess_sha256':sha(root/'code/model/photo.py'),
                  'method':'Pillow/libjpeg-turbo conditional full-frame /8, EXIF transpose, LittleCMS to sRGB, BILINEAR','byte_exact_vs_browser':False}}
    if out.exists():
        if load(out)!=issued: raise ValueError('Codec QA lock exists with different bytes')
    else: save_json(out,issued)
    print(sha(out),flush=True)


if __name__ == '__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path)
    args=p.parse_args()
    os.umask(0o077)
    bind(require_root(args.root))
