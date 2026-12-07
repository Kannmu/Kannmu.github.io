"""Pillow version of the practical full-frame geometry and eligible 1/8 JPEG decode.

This controls resolution before RGB conversion and ICC handling. Canvas and
Pillow remain different interpolation/color implementations; model-level score
parity is a separate measurement, not promised by this reference.
"""
from __future__ import annotations

from io import BytesIO

from PIL import Image, ImageCms, ImageOps


DEFAULT_SIDE = 192
DEFAULT_PAD = (124, 116, 104)


def fit(w: int, h: int, side: int = DEFAULT_SIDE) -> tuple[int, int, int, int]:
    if min(w, h, side) < 1:
        raise ValueError('invalid photo geometry')
    longest = max(w, h)
    width = max(1, (w * side + longest // 2) // longest)
    height = max(1, (h * side + longest // 2) // longest)
    return (side - width) // 2, (side - height) // 2, width, height


def decode_fit(raw: Image.Image, side: int = DEFAULT_SIDE) -> tuple[tuple[int, int, int, int], bool]:
    """Compute geometry from original header and optionally apply libjpeg 1/8 draft.

    Call before load() / exif_transpose(). No photo-name, geometry or EXIF
    fields go to inference. Returns layout and whether 1/8 scaling was applied.
    Pillow only admits the conventional supported JPEG formats in this branch.
    """
    ow, oh = raw.size
    orientation = raw.getexif().get(274, 1)
    rotated = orientation in (5, 6, 7, 8)
    layout = fit(*( (oh, ow) if rotated else (ow, oh)), side)
    _, _, fw, fh = layout
    want_w, want_h = (fh, fw) if rotated else (fw, fh)
    target = ((ow + 7) // 8, (oh + 7) // 8)
    dct = (raw.format == 'JPEG' and raw.mode in ('RGB', 'L') and getattr(raw, 'bits', 8) == 8
           and getattr(raw, 'layers', 3) in (1, 3) and orientation in range(1, 9)
           and min(ow, oh) >= 8 and target[0] >= want_w and target[1] >= want_h
           and 16*want_w*want_h < ow*oh)
    if dct:
        # Pillow chooses its draft denominator using floor(width / hint).
        raw.draft(raw.mode, (ow // 8, oh // 8))
        if raw.size != target:
            raise ValueError(f'libjpeg did not produce the guarded 1/8 raster: {raw.size} instead of {target}')
    return layout, dct


def pillow_rgb(path, side: int = DEFAULT_SIDE, padding=DEFAULT_PAD) -> bytes:
    """Return packed square uint8 RGB bytes; no file changes."""
    with Image.open(path) as raw:
        where, _ = decode_fit(raw, side)
        raw.load()
        oriented = ImageOps.exif_transpose(raw)
        icc = oriented.info.get('icc_profile')
        if oriented.mode in ('RGBA', 'LA') or 'transparency' in oriented.info:
            base = Image.new('RGBA', oriented.size, (255, 255, 255, 255))
            base.alpha_composite(oriented.convert('RGBA'))
            if oriented.mode == 'LA':
                oriented = base.convert('L')
            else:
                oriented = base.convert('RGB')
        if icc:
            rgb = ImageCms.profileToProfile(oriented, BytesIO(icc), ImageCms.createProfile('sRGB'),
                                            renderingIntent=ImageCms.Intent.RELATIVE_COLORIMETRIC, outputMode='RGB')
        else:
            rgb = oriented.convert('RGB')
        x, y, w, h = where
        canvas = Image.new('RGB', (side, side), padding)
        canvas.paste(rgb.resize((w, h), Image.Resampling.BILINEAR), (x, y))
        return canvas.tobytes()
