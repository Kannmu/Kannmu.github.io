"""Full-frame RGB fitting for the private practical model; oriented geometry is not a feature."""
from __future__ import annotations

from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image, ImageCms, ImageOps

SIDE = 192
PAD = (124, 116, 104)
MEAN = (0.485, 0.456, 0.406)
STD = (0.229, 0.224, 0.225)
MAX_BYTES = 128 * 1024**2
MAX_PIXELS = 160_000_000
MAX_EDGE = 16_384
SRGB = ImageCms.createProfile('sRGB')


def geometry(w, h, side):
    longest = max(w, h)
    width = max(1, (w * side + longest // 2) // longest)
    height = max(1, (h * side + longest // 2) // longest)
    return ((side - width) // 2, (side - height) // 2, width, height)


def _scaled_decode(raw, w, h, orientation, side):
    """Use /8 only when it can supply the oriented output coverage, as in Chromium."""
    rotated = orientation in (5, 6, 7, 8)
    oriented_w, oriented_h = (h, w) if rotated else (w, h)
    _, _, final_w, final_h = geometry(oriented_w, oriented_h, side)
    ask_w, ask_h = (final_h, final_w) if rotated else (final_w, final_h)
    decoded_w, decoded_h = (w + 7) // 8, (h + 7) // 8
    if max(w, h) >= 8 * side and decoded_w >= ask_w and decoded_h >= ask_h and min(w, h) >= 8:
        raw.draft(raw.mode, (max(1, w // 8), max(1, h // 8)))
        if raw.size != (decoded_w, decoded_h):
            raise ValueError('JPEG decoder did not honor the selected full-frame DCT scale')


def view(source, side=SIDE, *, faster_decode=True, resample=Image.Resampling.BILINEAR):
    if isinstance(source, (bytes, bytearray, memoryview)):
        if len(source) > MAX_BYTES:
            raise ValueError('Photo exceeds private read limit')
        source = BytesIO(source)
    elif isinstance(source, (str, Path)) and Path(source).stat().st_size > MAX_BYTES:
        raise ValueError('Photo exceeds private read limit')
    with Image.open(source) as raw:
        w, h = raw.size
        if min(w, h) < 1 or max(w, h) > MAX_EDGE or w*h > MAX_PIXELS or getattr(raw, 'n_frames', 1) != 1:
            raise ValueError('Unsupported image size or animated input')
        orientation = int(raw.getexif().get(274, 1))
        oriented = (h, w) if orientation in (5, 6, 7, 8) else (w, h)
        badge = raw.info.get('icc_profile')
        if faster_decode and raw.format == 'JPEG' and raw.mode in ('RGB', 'L'):
            _scaled_decode(raw, w, h, orientation, side)
        raw.load()
        corrected = ImageOps.exif_transpose(raw)
        try:
            if badge:
                profile = ImageCms.ImageCmsProfile(BytesIO(badge))
                mode = profile.profile.xcolor_space.strip()
                if 'A' in corrected.getbands() or 'transparency' in corrected.info:
                    with corrected.convert('RGBA') as alpha_src:
                        palette = ImageCms.profileToProfile(alpha_src.convert('RGB' if mode == 'RGB' else 'L'),
                                                           profile, SRGB, outputMode='RGB', renderingIntent=1)
                        try:
                            palette.putalpha(alpha_src.getchannel('A'))
                            with Image.new('RGBA', palette.size, 'white') as background:
                                color = Image.alpha_composite(background, palette).convert('RGB')
                        finally:
                            palette.close()
                else:
                    desired = {'RGB': 'RGB', 'GRAY': 'L', 'CMYK': 'CMYK'}.get(mode)
                    if not desired:
                        raise ValueError(f'Unsupported ICC channel space {mode}')
                    with corrected.convert(desired) as converted:
                        color = ImageCms.profileToProfile(converted, profile, SRGB, outputMode='RGB', renderingIntent=1)
            elif 'A' in corrected.getbands() or 'transparency' in corrected.info:
                with corrected.convert('RGBA') as alpha_src, Image.new('RGBA', corrected.size, 'white') as bg:
                    color = Image.alpha_composite(bg, alpha_src).convert('RGB')
            else:
                color = corrected.convert('RGB')
            try:
                x, y, width, height = geometry(*oriented, side)
                scaled = color.resize((width, height), resample=resample, reducing_gap=None)
            finally:
                color.close()
        finally:
            corrected.close()
    return scaled, (x, y)


def letterbox(image, offset, side=SIDE, padding=PAD):
    with Image.new('RGB', (side, side), padding) as output:
        output.paste(image, offset)
        return np.array(output, dtype=np.uint8)


def prepare(source, side=SIDE, faster_decode=True):
    image, offset = view(source, side, faster_decode=faster_decode)
    with image:
        return letterbox(image, offset, side)
