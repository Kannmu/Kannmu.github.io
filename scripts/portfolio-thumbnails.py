#!/usr/bin/env python3
"""Regenerate the portfolio WebP thumbnails from its manifest (requires Pillow)."""

import json
from pathlib import Path

from PIL import Image, ImageOps


DOCS = Path(__file__).resolve().parents[1] / 'docs'
PHOTOS = DOCS / 'img' / 'Backgrounds'
THUMB_WIDTH = 480


def main():
    manifest = json.loads((DOCS / '_data' / 'portfolio_photos.json').read_text(encoding='utf-8'))
    thumbnails = PHOTOS / 'thumbs'
    thumbnails.mkdir(exist_ok=True)
    for photo in manifest:
        source = PHOTOS / (photo['name'] + '.jpg')
        with Image.open(source) as original:
            image = ImageOps.exif_transpose(original)
            if image.size != (photo['width'], photo['height']):
                raise ValueError(f'Update the manifest dimensions for {source.name}: {image.size}')
            width = min(THUMB_WIDTH, image.width)
            height = round(image.height * width / image.width)
            preview = image.resize((width, height), Image.Resampling.LANCZOS)
            preview.save(thumbnails / (photo['id'] + '.webp'), quality=76, method=6,
                         icc_profile=image.info.get('icc_profile', b''))


if __name__ == '__main__':
    main()
