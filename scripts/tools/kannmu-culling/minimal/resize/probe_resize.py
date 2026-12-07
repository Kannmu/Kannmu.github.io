#!/usr/bin/env python3
"""One-time §1.2 native resize lock, using synthetic and pinned positive-only JPEGs."""
import argparse
import ctypes as c
from ctypes.util import find_library
from importlib import import_module
from hashlib import sha256
from io import BytesIO
import json
from math import fsum
import os
from pathlib import Path
import random
import socket
import statistics
import subprocess
import sys
import tempfile
from time import perf_counter_ns

import numpy as np
import PIL
from PIL import Image, features

from pixel_reference import KERNELS, PADDING, SIDE, decode_rgb, fit_geometry, prepare_rgb


SEED, PER_BUCKET = 43537, 2
QUALITIES = ('medium', 'high')
BUDGET = {'median_ms': 160.0, 'p95_ms': 240.0, 'max_ms': 300.0}


class xyY(c.Structure):
    _fields_ = [('x', c.c_double), ('y', c.c_double), ('Y', c.c_double)]


class Triple(c.Structure):
    _fields_ = [('red', xyY), ('green', xyY), ('blue', xyY)]


def p3_profile():
    """D65/P3 primaries, gamma 2.2; local synthetic profile, not a downloaded fixture."""
    lib = c.CDLL(find_library('lcms2'))
    lib.cmsBuildGamma.argtypes, lib.cmsBuildGamma.restype = [c.c_void_p, c.c_double], c.c_void_p
    lib.cmsFreeToneCurve.argtypes = [c.c_void_p]
    lib.cmsCreateRGBProfile.argtypes = [c.POINTER(xyY), c.POINTER(Triple), c.POINTER(c.c_void_p)]
    lib.cmsCreateRGBProfile.restype = c.c_void_p
    lib.cmsSaveProfileToMem.argtypes = [c.c_void_p, c.c_void_p, c.POINTER(c.c_uint32)]
    lib.cmsSaveProfileToMem.restype = c.c_int
    lib.cmsCloseProfile.argtypes, lib.cmsCloseProfile.restype = [c.c_void_p], c.c_int
    gamma = lib.cmsBuildGamma(None, 2.2)
    if not gamma:
        raise RuntimeError('Cannot generate synthetic ICC tone curve')
    try:
        white = xyY(.3127, .3290, 1.)
        primaries = Triple(xyY(.680, .320, 1.), xyY(.265, .690, 1.), xyY(.150, .060, 1.))
        profile = lib.cmsCreateRGBProfile(c.byref(white), c.byref(primaries), (c.c_void_p * 3)(gamma, gamma, gamma))
        if not profile:
            raise RuntimeError('Cannot generate synthetic wide-gamut ICC profile')
        try:
            size = c.c_uint32()
            if not lib.cmsSaveProfileToMem(profile, None, c.byref(size)):
                raise RuntimeError('Cannot size synthetic ICC profile')
            value = c.create_string_buffer(size.value)
            if not lib.cmsSaveProfileToMem(profile, value, c.byref(size)):
                raise RuntimeError('Cannot serialize synthetic ICC profile')
            return value.raw[:size.value]
        finally:
            lib.cmsCloseProfile(profile)
    finally:
        lib.cmsFreeToneCurve(gamma)


def pattern(width, height, style):
    x, y = np.arange(width, dtype=np.uint32)[None, :], np.arange(height, dtype=np.uint32)[:, None]
    out = np.empty((height, width, 4 if style == 'alpha' else 3), dtype=np.uint8)
    if style == 'texture':
        out[:, :, 0] = (37*x + 61*y) % 256
        out[:, :, 1] = (93*x + 17*y + 9) % 256
        out[:, :, 2] = (77*x + 31*y + 27) % 256
    elif style == 'grid':
        out[:, :, 0] = ((x//3 + y//7) % 2)*211 + 24
        out[:, :, 1] = ((x//19 + y//13) % 2)*193 + 31
        out[:, :, 2] = ((x//71 + y//43) % 2)*189 + 42
    else:
        out[:, :, 0] = (41 + 155*x//width + 49*y//height + 7*((x//31+y//59) % 2)) % 256
        out[:, :, 1] = (31 + 96*x//width + 108*y//height + 11*((x//67+y//109) % 2)) % 256
        out[:, :, 2] = (33 + 110*x//width + 97*y//height + 13*((x//53+y//71) % 2)) % 256
        if style == 'alpha':
            out[:, :, 3] = 128*((x//127 + y//71) % 2) + 127*x//width
    return Image.fromarray(out)


def encode_pattern(width, height, style, fmt, **options):
    with BytesIO() as data:
        pattern(width, height, style).save(data, format=fmt, **options)
        return data.getvalue()


def synthetic():
    p3 = p3_profile()
    exif = Image.Exif()
    exif[274] = 6
    specs = [
        ('smooth_landscape', 1009, 613, 'smooth', 'PNG', {}),
        ('texture_portrait', 527, 908, 'texture', 'PNG', {}),
        ('square_multiscale_edges', 901, 901, 'grid', 'PNG', {}),
        ('thin_panorama', 1008, 17, 'texture', 'PNG', {}),
        ('wide_p3_png', 1327, 597, 'texture', 'PNG', {'icc_profile': p3}),
        ('p3_exif6_jpeg', 943, 1513, 'grid', 'JPEG', {'icc_profile': p3, 'exif': exif, 'quality': 92}),
        ('transparent_white_background', 801, 1223, 'alpha', 'PNG', {}),
        ('p3_transparent_white_background', 791, 1003, 'alpha', 'PNG', {'icc_profile': p3}),
        ('large_12mp_jpeg', 4032, 3024, 'smooth', 'JPEG', {'quality': 94}),
        ('large_24mp_portrait_jpeg', 4001, 6000, 'grid', 'JPEG', {'quality': 91}),
        ('untagged_no_resize', 252, 77, 'texture', 'PNG', {}),
        ('p3_exif6_no_resize_jpeg', 77, 252, 'texture', 'JPEG', {'icc_profile': p3, 'exif': exif, 'quality': 92}),
        ('tiny_upscale', 133, 87, 'grid', 'PNG', {}),
    ]
    for key, w, h, style, fmt, options in specs:
        yield key, 'synthetic', encode_pattern(w, h, style, fmt, **options), {}


def aspect_bucket(w, h):
    n = 100*w
    return 0 if n < 75*h else 1 if n < 92*h else 2 if n <= 108*h else 3 if n <= 138*h else 4


def archive_path(home, code, photo_id, row):
    filename = f'{photo_id}.jpg'
    path = Path(row['path_used'])
    approved = {home / directory / filename for directory in (
        code._UNSPLASH_PROXY, code._UNSPLASH_TEMP_RECOVERED, code._UNSPLASH_TEMP_REPAIR,
    )}
    if path not in approved:
        raise ValueError(f'Unrecognized positive-only archive path: {photo_id}')
    if path.parent == home / code._UNSPLASH_TEMP_RECOVERED:
        permanent = home / code._UNSPLASH_PERMANENT_RECOVERED / filename
        if permanent.is_file():
            path = permanent
    return code._local_file(path)


def positives(home, archive_code):
    # Only the historical adapter's pinned Unsplash-only positive inventory is read.
    # Its COCO/Commons/KonIQ/holdout entrypoints are never invoked.
    sys.path.insert(0, str(archive_code))
    try:
        code = import_module('existing_data')
    finally:
        sys.path.pop(0)
    if Path(code.__file__).resolve() != archive_code / 'existing_data.py':
        raise ValueError('Unexpected Unsplash provenance adapter')
    archived = code._unsplash_archived(home)
    order = sorted(archived)
    random.Random(SEED).shuffle(order)
    counts = [0]*5
    unique_sha = set()
    for photo_id in order:
        row = archived[photo_id]
        path = archive_path(home, code, photo_id, row)
        pinned_sha = code._match(code._SHA256, row.get('bytes_sha256'), 'positive archive SHA-256')
        if pinned_sha in unique_sha:
            continue
        # Read JPEG geometry only for skips; the byte SHA of every chosen JPEG is checked below.
        with Image.open(path, formats=['JPEG']) as header:
            w, h = header.size
            if header.getexif().get(274, 1) in (5, 6, 7, 8):
                w, h = h, w
        bucket = aspect_bucket(w, h)
        if counts[bucket] >= PER_BUCKET:
            continue
        raw = path.read_bytes()
        if sha256(raw).hexdigest() != pinned_sha:
            raise ValueError(f'Positive JPEG did not match pinned bytes: {photo_id}')
        counts[bucket] += 1
        unique_sha.add(pinned_sha)
        yield f'unsplash_{photo_id}', 'unsplash_lite_verified_archive', raw, {'photo_id': photo_id, 'aspect_bucket': bucket}
        if counts == [PER_BUCKET]*5:
            return
    raise RuntimeError(f'Unsplash test quotas were not met: {counts}')


def build_samples(scratch, home, archive_code):
    specimens = []
    for sources in (synthetic(), positives(home, archive_code)):
        for key, source, raw, extra in sources:
            with Image.open(BytesIO(raw)) as header:
                if header.format not in ('JPEG', 'PNG'):
                    raise ValueError(f'Unexpected image format {header.format}')
                info = {'mime': Image.MIME[header.format], 'encoded_size_px': list(header.size),
                        'orientation_exif': header.getexif().get(274, 1), 'embedded_icc': bool(header.info.get('icc_profile')),
                        'has_alpha': 'A' in header.getbands() or 'transparency' in header.info}
            path = scratch / f'{key}.encoded'
            path.write_bytes(raw)
            start = perf_counter_ns()
            image = decode_rgb(raw)
            decode_ms = (perf_counter_ns() - start) / 1e6
            with image:
                x, y, w, h = fit_geometry(*image.size)
                resize_ms = {}
                for name in KERNELS:
                    start = perf_counter_ns()
                    prepared = prepare_rgb(image, name)
                    resize_ms[name] = (perf_counter_ns() - start) / 1e6
                    (scratch / f'{key}.{name}.rgb').write_bytes(prepared.tobytes())
                specimens.append({'id': key, 'source': source, **extra, **info, 'file': path.name,
                                  'encoded_sha256': sha256(raw).hexdigest(), 'encoded_bytes': len(raw),
                                  'width': image.width, 'height': image.height, 'x': x, 'y': y,
                                  'fittedWidth': w, 'fittedHeight': h, 'pillow_decode_ms': decode_ms,
                                  'pillow_transform_ms': resize_ms})
    (scratch / 'warmup.encoded').write_bytes(encode_pattern(313, 509, 'smooth', 'JPEG', quality=91))
    manifest = scratch / 'samples.json'
    manifest.write_text(json.dumps(specimens), encoding='UTF-8')
    return manifest, specimens


def summary_ms(values):
    return {'samples': len(values), 'median_ms': statistics.median(values),
            'p95_ms': float(np.percentile(values, 95, method='linear')), 'max_ms': max(values)}


def cpu_name():
    for line in Path('/proc/cpuinfo').read_text(encoding='UTF-8').splitlines():
        if line.startswith('model name'):
            return line.split(':', 1)[1].strip()
    raise RuntimeError('Linux CPU model not found')


def summarize(browser, specimens, code_dir):
    chrome = browser['samples']
    if set(chrome) != {case['id'] for case in specimens}:
        raise ValueError('Chromium result did not cover all specified samples exactly once')
    for case in specimens:
        case.pop('file')
        case.update(chrome[case['id']])
    downsample = [case for case in specimens if max(case['width'], case['height']) > SIDE]
    public = [case for case in specimens if case['source'] == 'unsplash_lite_verified_archive']
    timings = {'unit': 'ms', 'scope': 'model-free; warm browser worker; read/decode full Blob + resize + RGB readback/pack; excludes transport, disk and model',
               'repeats_per_image_per_quality': browser['repeats_per_image_per_quality'],
               'excluded_warmup_calls_per_quality': browser['excluded_warmup_calls_per_quality'],
               'percentile_method': 'linear interpolation between ordered values',
               'preprocessing_only_budget_ms': BUDGET, 'chromium_by_quality': {}, 'pillow_by_kernel': {}}
    groups = {'all': specimens, 'downsample': downsample, 'unsplash': public}
    for quality in QUALITIES:
        timings['chromium_by_quality'][quality] = {
            name: summary_ms([t for case in cases for t in case['chromium_preprocess_ms'][quality]])
            for name, cases in groups.items()
        }
    for kernel in KERNELS:
        timings['pillow_by_kernel'][kernel] = {
            name: summary_ms([case['pillow_decode_ms'] + case['pillow_transform_ms'][kernel] for case in cases])
            for name, cases in groups.items()
        }
    combinations = []
    for kernel in KERNELS:
        for quality in QUALITIES:
            stats = {name: fsum(case['errors'][quality][kernel]['mean_absolute_byte_error'] for case in cases)/len(cases)
                     for name, cases in groups.items()}
            all_timing = timings['chromium_by_quality'][quality]['all']
            combinations.append({'python_resampling': kernel, 'canvas_quality': quality,
                                 'mean_absolute_pixel_error': stats, 'preprocess_budget_viable':
                                     all(all_timing[key] <= bound for key, bound in BUDGET.items())})
    winner = min((row for row in combinations if row['preprocess_budget_viable']),
                 key=lambda row: (row['mean_absolute_pixel_error']['downsample'],
                                  timings['chromium_by_quality'][row['canvas_quality']]['all']['median_ms'],
                                  row['python_resampling'], row['canvas_quality']), default=None)
    if winner is None:
        raise RuntimeError(f'No native combination fits the preprocessing-only ceilings: {timings}')
    return {'schema': 'culling-native-resize-lock/1', 'status': 'LOCKED', 'side': SIDE, 'padding_rgb': PADDING,
            'python_resampling': winner['python_resampling'], 'canvas_quality': winner['canvas_quality'],
            'seed': SEED, 'mean_absolute_pixel_error': winner['mean_absolute_pixel_error'], 'timings': timings,
            'samples': specimens, 'comparisons': combinations,
            'mae_method': 'Equal image weights; per-image mean over all 252*252*3 RGB input bytes, including common padding. Selection uses downsample cases only; native-size and upscale are controls.',
            'selection': 'Minimum downsample mean absolute byte error among qualities within preprocessing-only ceilings; tie by all-case measured median, then lexical names.',
            'provenance': {'host': socket.gethostname(), 'cpu': cpu_name(), 'chromium': browser['chromium_version'],
                           'chrome_launch_flags': browser['chrome_launch_flags'], 'pillow': PIL.__version__,
                           'pillow_littlecms': features.version('littlecms2'), 'numpy': np.__version__,
                           'archived_unsplash_selected_per_aspect_bucket': PER_BUCKET,
                           'positive_archive_adapter_sha256': sha256((code_dir / 'existing_data.py').read_bytes()).hexdigest()},
            'does_not_measure': ['P2 scores', 'L1 end-to-end inference', 'L2 model inference', 'other release gates'],
            'model_or_blind_assets_used': False}


def atomic_lock(output, record):
    # Do not replace a prior result, even if a concurrent invocation just finished.
    with tempfile.NamedTemporaryFile('w', encoding='UTF-8', dir=output.parent, delete=False) as handle:
        wrote = Path(handle.name)
        try:
            json.dump(record, handle, indent=2, allow_nan=False)
            handle.write('\n')
            handle.flush()
            os.fsync(handle.fileno())
            os.link(wrote, output)
        finally:
            wrote.unlink()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--home', default=Path.home(), type=Path)
    parser.add_argument('--archive-code', required=True, type=Path)
    parser.add_argument('--node', required=True, type=Path)
    parser.add_argument('--playwright', required=True, type=Path)
    parser.add_argument('--chromium', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    output = args.output.absolute()
    if output.name != 'resize_parity_lock.json' or output.parent.stat().st_mode & 0o077 or os.path.lexists(output):
        parser.error('Require a new resize_parity_lock.json under an existing private (0700) preflight directory')
    home, code_dir = args.home.resolve(strict=True), args.archive_code.resolve(strict=True)
    here = Path(__file__).absolute().parent
    with tempfile.TemporaryDirectory(prefix='resize-probe-', dir=output.parent) as temp:
        manifest, specimens = build_samples(Path(temp), home, code_dir)
        command = [str(x) for x in (args.node, here / 'resize-probe.mjs', args.playwright, args.chromium, manifest)]
        completed = subprocess.run(command, stdout=subprocess.PIPE, check=True, text=True, encoding='UTF-8')
        record = summarize(json.loads(completed.stdout), specimens, code_dir)
        atomic_lock(output, record)
    print(json.dumps({key: record[key] for key in ('python_resampling', 'canvas_quality', 'mean_absolute_pixel_error')}))
    print('Locked:', output)


if __name__ == '__main__':
    main()
