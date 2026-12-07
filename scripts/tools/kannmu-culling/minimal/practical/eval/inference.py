"""Frozen ONNX CPU inference; each original is predicted once per model."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from io import BytesIO
from pathlib import Path
import math
import sys
import types

import numpy as np
from PIL import Image, ImageCms, ImageOps, features
from scipy.special import expit

from integrity import (CAND_SIDE, CANDIDATE, EVA_ONNX, EVA_PIXELS, PHOTO_MODULE,
                       PUBLIC_CALIBRATION, PUBLIC_ONNX, Frozen)
from references import load_photo_bytes

ORT_INTRA_THREADS = 4
DECODE_WORKERS = 4
CANDIDATE_BATCH = 16
DECODE_CHUNK = 16


def _locked_module(frozen, key, name):
    actual = types.ModuleType(name)
    actual.__file__ = str(frozen.root / key)
    sys.modules[name] = actual
    try:
        exec(compile(frozen.read(key), actual.__file__, 'exec'), actual.__dict__)
    except BaseException:
        del sys.modules[name]
        raise
    return actual


def _published_geometry(w, h, side=288):
    """Equivalent geometry to the deployed fitPhoto in the archived public source."""
    if max(w, h) <= side:
        return w, h
    aspect = w / h
    if w <= h:
        x = side * aspect
        a, b = math.floor(x), math.ceil(x)
        best = a if abs(aspect - a / side) <= abs(aspect - b / side) else b
        return max(1, best), side
    x = side / aspect
    a, b = math.floor(x), math.ceil(x)
    best = a if a == 0 or abs(aspect - side / a) <= abs(aspect - side / b) else b
    return side, max(1, best)


def _published_view(oriented_rgb):
    # Python reference, not a byte claim about Chromium's native Canvas kernel.
    side = 288
    w, h = _published_geometry(*oriented_rgb.size, side)
    with oriented_rgb.resize((w, h), Image.Resampling.BILINEAR) as content, Image.new('RGB', (side, side), (124, 116, 104)) as canvas:
        canvas.paste(content, ((side - w) // 2, (side - h) // 2))
        return np.array(canvas, copy=True, dtype=np.uint8)


def _legacy_rgb(legacy, raw):
    """Use frozen decode; narrowly adapt grayscale decoded samples to valid RGB ICC."""
    try:
        return legacy.decode_rgb(raw), False
    except ImageCms.PyCMSError:
        with Image.open(BytesIO(raw)) as opened:
            badge = opened.info.get('icc_profile')
            if opened.mode not in {'1', 'L', 'LA'} or not isinstance(badge, bytes) or not badge:
                raise
            profile = ImageCms.ImageCmsProfile(BytesIO(badge))
            if profile.profile.xcolor_space.strip() != 'RGB':
                raise
            opened.load()  # still full decode; no skipping or synthetic replacement
            with ImageOps.exif_transpose(opened) as corrected:
                flat = legacy._flatten_on_white(corrected, opened.format)
                try:
                    with flat.convert('RGB') as channels:
                        result = ImageCms.profileToProfile(channels, profile, ImageCms.createProfile('sRGB'),
                                                           outputMode='RGB', renderingIntent=ImageCms.Intent.RELATIVE_COLORIMETRIC)
                finally:
                    if flat is not corrected:
                        flat.close()
            result.info.clear()
            return result, True


def _check_view(view, side):
    if not isinstance(view, np.ndarray) or view.dtype != np.uint8 or view.shape != (side, side, 3):
        raise ValueError(f'Pixel preparation violated the uint8 HWC({side},{side},3) contract')
    return np.ascontiguousarray(view)


@dataclass(frozen=True)
class Model:
    session: object
    input_key: str
    output_key: str
    side: int
    batch: int
    output_is_logit: bool = False

    def run_rank(self, views):
        if not 1 <= len(views) <= self.batch:
            raise ValueError('Model evaluated with an unapproved batch size')
        x = np.stack([_check_view(a, self.side) for a in views])
        (out,) = self.session.run([self.output_key], {self.input_key: x})
        if out.dtype != np.float32 or out.shape != (len(views),) or not np.isfinite(out).all():
            raise ValueError('Model output is not one finite float32 value per photograph')
        if not self.output_is_logit and np.any((out < 0.) | (out > 100.)):
            raise ValueError('Graph score is outside the 0–100 declaration')
        return out.astype(np.float64)

    def display(self, ranks):
        if not self.output_is_logit:
            return np.asarray(ranks, dtype=np.float64)
        return 100 * expit(PUBLIC_CALIBRATION['slope'] * ranks + PUBLIC_CALIBRATION['intercept'])


def _validate_session(session, side, input_key, output_key, dynamic):
    inputs, outputs = session.get_inputs(), session.get_outputs()
    if len(inputs) != 1 or len(outputs) != 1 or session.get_providers() != ['CPUExecutionProvider']:
        raise ValueError('Expected one input, one output, and only the local native CPU provider')
    x, y = inputs[0], outputs[0]
    if (x.name != input_key or y.name != output_key or x.type != 'tensor(uint8)' or y.type != 'tensor(float)'
            or len(x.shape) != 4 or tuple(x.shape[1:]) != (side, side, 3) or len(y.shape) != 1):
        raise ValueError(f'Bad uint8 NHWC → scalar float32 ONNX graph for side {side}')
    if dynamic:
        if not isinstance(x.shape[0], str) or not x.shape[0] or x.shape[0] != y.shape[0]:
            raise ValueError('Require matching symbolic input/output batch dimensions')
    elif x.shape[0] != 1 or y.shape[0] != 1:
        raise ValueError('Published side-288 model contract changed')


def create_models(frozen: Frozen):
    """Load exact model bytes and compare synthetic singleton/batch before reservation."""
    import onnx
    import onnxruntime as ort

    photographic = _locked_module(frozen, PHOTO_MODULE, '_locked_practical_photo')
    legacy = _locked_module(frozen, EVA_PIXELS, '_locked_eva02_pixel_reference')
    if (not callable(photographic.prepare) or not callable(legacy.prepare_rgb) or not callable(legacy.decode_rgb)
            or not callable(legacy._flatten_on_white)):
        raise ValueError('Bad locked Python reference interface')

    def session(file, side, inp, out, dynamic, max_batch, logit=False):
        raw = frozen.read(file)
        graph = onnx.load_model_from_string(raw)
        if (graph.functions or graph.training_info or any(t.data_location == onnx.TensorProto.EXTERNAL for t in graph.graph.initializer)
                or any(n.op_type in {'If', 'Loop', 'Scan'} for n in graph.graph.node)):
            raise ValueError('Evaluation requires self-contained, feed-forward locked ONNX bytes')
        quantizes_per_batch = any(n.op_type.startswith('DynamicQuantize') for n in graph.graph.node)
        batch = 1 if quantizes_per_batch else max_batch
        opts = ort.SessionOptions()
        opts.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
        opts.inter_op_num_threads = 1
        opts.intra_op_num_threads = ORT_INTRA_THREADS
        runtime = ort.InferenceSession(raw, sess_options=opts, providers=['CPUExecutionProvider'])
        _validate_session(runtime, side, inp, out, dynamic)
        model = Model(runtime, inp, out, side, batch, logit)
        rng = np.random.default_rng(43537)
        synthetic = rng.integers(0, 256, (batch, side, side, 3), dtype=np.uint8)
        actual = model.run_rank(synthetic)
        if batch > 1:
            singleton = [model.run_rank([im])[0] for im in synthetic]
            if np.max(np.abs(actual - singleton)) > 1.e-4:
                raise ValueError('Fixed candidate batch changed predictions relative to singleton synthetic check')
        return model

    models = {
        'candidate': session(CANDIDATE, CAND_SIDE, 'input', 'score', True, CANDIDATE_BATCH),
        'eva02': session(EVA_ONNX, 252, 'input', 'score', True, 1),
        'published': session(PUBLIC_ONNX, 288, 'rgb_u8_nhwc', 'logit', False, 1, True),
    }
    if models['eva02'].batch != 1:
        raise ValueError('Dynamic QUInt8 baseline must be singleton')
    # Smoke the Python codec with encoded bytes, before the one-shot run is allocated.
    with Image.new('RGB', (43, 61), '#678ab0') as pattern, BytesIO() as raw:
        pattern.save(raw, format='JPEG')
        _check_view(photographic.prepare(raw.getvalue(), side=CAND_SIDE, faster_decode=frozen.faster_decode), CAND_SIDE)

    def get_views(raw):
        candidate = _check_view(photographic.prepare(raw, side=CAND_SIDE, faster_decode=frozen.faster_decode), CAND_SIDE)
        image, fallback = _legacy_rgb(legacy, raw)
        with image:
            eva = _check_view(legacy.prepare_rgb(image, 'BILINEAR'), 252)
            public = _check_view(_published_view(image), 288)
        return {'candidate': candidate, 'eva02': eva, 'published': public}, fallback

    runtime_info = {
        'onnxruntime_version': ort.__version__, 'onnx_version': onnx.__version__,
        'pillow_version': Image.__version__, 'pillow_jpeg_codec': features.version_codec('jpg'),
        'pillow_littlecms2': features.version_module('littlecms2'), 'numpy_version': np.__version__,
        'provider': 'CPUExecutionProvider', 'ort_threads': ORT_INTRA_THREADS, 'decode_workers': DECODE_WORKERS,
        'batches': {name: model.batch for name, model in models.items()},
        'candidate_python': {'side': CAND_SIDE, 'faster_decode': frozen.faster_decode, 'browser_codec_lock_mode': frozen.codec_mode},
        'eva02_python': 'Original full-decode Pillow BILINEAR, 252, (123,117,104); dynamic INT8 singleton',
        'published_python': 'Original published graph and display map, exact 288 fit/pad geometry, full-decode sRGB Pillow BILINEAR in place of native Canvas. Unrounded logits used for rank.',
        'legacy_grayscale_profile_fallback': 'Only after the original Pillow transform rejects a gray RGB ICC mismatch: replicate gray to RGB, preserve EXIF/white-compositing, then transform the same valid ICC profile to sRGB. Any other profile or decoding error fails closed.',
    }
    return models, get_views, runtime_info


def evaluate_photos(home: Path, rows, models, get_views):
    """Read/verify each input file once and run each immutable model on each tensor once."""
    def get_ready(row):
        return get_views(load_photo_bytes(home, row))

    predictions = {name: [] for name in models}
    grayscale_fallbacks = 0
    with ThreadPoolExecutor(max_workers=DECODE_WORKERS) as decoders:
        for index in range(0, len(rows), DECODE_CHUNK):
            checked = list(decoders.map(get_ready, rows[index : index + DECODE_CHUNK]))
            page = [v for v, _ in checked]
            grayscale_fallbacks += sum(fallback for _, fallback in checked)
            for name, model in models.items():
                for i in range(0, len(page), model.batch):
                    predictions[name].extend(model.run_rank([row[name] for row in page[i : i + model.batch]]))
    if any(len(v) != len(rows) for v in predictions.values()):
        raise RuntimeError('No model may skip, filter or finish fewer original images')
    return {name: np.asarray(rank) for name, rank in predictions.items()}, grayscale_fallbacks
