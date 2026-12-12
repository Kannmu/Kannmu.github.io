"""Shared, offline catalog artwork. Compose at 480 x 288; export only the WebP."""

from io import BytesIO

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageOps

PLATE = (480, 288)
SIZE = (400, 240)
BUDGET = 40 * 1024
LANCZOS = Image.Resampling.LANCZOS


def load(path):
    with Image.open(path) as source:
        return ImageOps.exif_transpose(source).convert("RGBA")


def tone(image, saturation=1, contrast=1, light=1):
    image = ImageEnhance.Color(image).enhance(saturation)
    image = ImageEnhance.Contrast(image).enhance(contrast)
    return ImageEnhance.Brightness(image).enhance(light)


def place(image, center=(240, 144), plate=None):
    if plate is None:
        plate = Image.new("RGBA", PLATE)
    x, y = center
    plate.alpha_composite(image, (x - image.width // 2, y - image.height // 2))
    return plate


def tile(image, width=408, height=228, radius=16):
    """One rounded window. Custom compositions can position multiple tiles."""
    image = ImageOps.fit(image.convert("RGBA"), (width, height), method=LANCZOS)
    if not image.getchannel("A").getbbox():
        raise ValueError("Empty crop")
    bounds = (0, 0, width - 1, height - 1)
    mask = Image.new("L", image.size)
    ImageDraw.Draw(mask).rounded_rectangle(bounds, radius=radius, fill=255)
    image.putalpha(ImageChops.darker(mask, image.getchannel("A")))
    ImageDraw.Draw(image).rounded_rectangle(bounds, radius=radius, outline="#342e282b", width=1)
    return image


def scene(image, crop=None, *, grade=()):
    if crop is not None:
        x, y, right, bottom = crop
        if not (0 <= x < right <= image.width and 0 <= y < bottom <= image.height):
            raise ValueError(f"Crop {crop} outside source {image.size}")
        image = image.crop(crop)
    return place(tile(tone(image, *grade)))


def exhibit(image, *, size=(402, 242)):
    """Trim a masked object without stretching it or enlarging small sources."""
    image = image.convert("RGBA")
    bounds = image.getchannel("A").getbbox()
    if not bounds or image.getchannel("A").getextrema()[0] == 255:
        raise ValueError("Provide a visible object on transparent pixels")
    image = image.crop(bounds)
    image.thumbnail(size, LANCZOS)
    return place(image)


def validate_plate(image):
    # Ignore faint shadow and resampling tails when measuring the subject.
    box = image.getchannel("A").point(lambda x: 255 if x >= 128 else 0).getbbox()
    if not box:
        raise ValueError("Missing visible subject")
    left, top, right, bottom = box
    if min(left, top, image.width - right, image.height - bottom) < 8:
        raise ValueError("Leave at least 8 pixels around the subject")
    if max(right - left, bottom - top) < 120:
        raise ValueError("Subject too small to recognize on a card")


def webp(plate, *, shadow=45, quality=82, method=6):
    if plate.size != PLATE or plate.mode != "RGBA":
        raise ValueError(f"Expected an RGBA plate of size {PLATE}")
    if shadow:
        shade = Image.new("RGBA", PLATE)
        shade.paste((19, 16, 11, shadow), (0, 7, PLATE[0], PLATE[1] + 7), plate.getchannel("A"))
        plate = Image.alpha_composite(shade.filter(ImageFilter.GaussianBlur(6)), plate)
    image = plate.resize(SIZE, LANCZOS)
    validate_plate(image)
    for q in range(quality, 59, -4):
        buffer = BytesIO()
        image.save(buffer, "WEBP", quality=q, method=method)
        if buffer.tell() <= BUDGET:
            return buffer.getvalue()
    raise ValueError("Exceeds 40 KiB: simplify the composition")
