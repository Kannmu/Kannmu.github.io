"""Pillow reference for the locked native Kannmu Culling RGB preprocessing."""
from io import BytesIO
from operator import index
from pathlib import Path

import numpy as np
from PIL import Image, ImageCms, ImageOps


SIDE = 252
PADDING = (123, 117, 104)
KERNELS = ('BILINEAR', 'BICUBIC', 'LANCZOS', 'BOX')
_SRGB = ImageCms.createProfile('sRGB')


def fit_geometry(width, height):
    """Return (x, y, fitted width, fitted height), with half-up fit and floor centering."""
    width, height = index(width), index(height)
    if min(width, height) < 1:
        raise ValueError('Invalid photo dimensions')
    longest = max(width, height)
    w = max(1, (width * SIDE + longest // 2) // longest)
    h = max(1, (height * SIDE + longest // 2) // longest)
    return (SIDE - w) // 2, (SIDE - h) // 2, w, h


def _flatten_on_white(image, source_format):
    if image.mode.startswith('I;16') or (source_format == 'PNG' and image.mode == 'I'):
        # tRNS uses original 16-bit samples; do not clip to 8 bits with convert().
        samples = np.asarray(image, dtype=np.uint32)
        gray = ((samples + 128) // 257).astype(np.uint8)
        if 'transparency' in image.info:
            gray[samples == image.info['transparency']] = 255
        return Image.fromarray(gray)
    if image.mode in ('RGBa', 'La'):
        image = image.convert('RGBA' if image.mode == 'RGBa' else 'LA')
    if 'A' not in image.getbands() and 'transparency' not in image.info:
        return image.convert('L') if image.mode == '1' else image
    rgba = image.convert('RGBA')
    if image.mode in ('1', 'L', 'LA'):
        gray = Image.new('L', image.size, 255)
        gray.paste(rgba.getchannel('R'), mask=rgba.getchannel('A'))
        return gray
    rgb = Image.new('RGB', image.size, 'white')
    rgb.paste(rgba, mask=rgba.getchannel('A'))
    return rgb


def decode_rgb(source):
    """Completely decode (no JPEG DCT shrink), orient, flatten white, and convert ICC to sRGB."""
    if isinstance(source, (bytes, bytearray, memoryview)):
        source = BytesIO(source)
    with Image.open(source) as opened:
        opened.load()
        image = ImageOps.exif_transpose(opened)
        colors = _flatten_on_white(image, opened.format)
        if 'icc_profile' in image.info:
            icc = image.info['icc_profile']
            if not isinstance(icc, bytes) or not icc:
                raise ImageCms.PyCMSError('Embedded ICC profile is empty or unreadable')
            colors = ImageCms.profileToProfile(colors, BytesIO(icc), _SRGB, outputMode='RGB',
                                              renderingIntent=ImageCms.Intent.RELATIVE_COLORIMETRIC)
        elif colors.mode != 'RGB':
            colors = colors.convert('RGB')
        colors.info.clear()
    return colors


def prepare_rgb(image, resampling, *, box=None):
    """Return owned uint8 [252,252,3] RGB; box is for proportional training crops only."""
    if image.mode != 'RGB' or resampling not in KERNELS:
        raise ValueError('Expected decoded RGB and a known Pillow resampling kernel')
    x, y, w, h = fit_geometry(*image.size)
    resized = image.resize((w, h), resample=Image.Resampling[resampling], box=box, reducing_gap=None)
    canvas = Image.new('RGB', (SIDE, SIDE), PADDING)
    canvas.paste(resized, (x, y))
    return np.array(canvas, dtype=np.uint8)


def load_kernel(lock_file):
    """Require the §1.2 run's actual lock; never silently default a production kernel."""
    import json

    lock = json.loads(Path(lock_file).read_text(encoding='UTF-8'))
    if (lock.get('side') != SIDE or tuple(lock.get('padding_rgb', [])) != PADDING
            or lock.get('python_resampling') not in KERNELS or lock.get('canvas_quality') not in ('medium', 'high')):
        raise ValueError('Missing or inconsistent §1.2 resize parity lock')
    return lock['python_resampling']
