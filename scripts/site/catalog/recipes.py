"""Per-work sources, masks and crops. No app UI or capture runtime is published."""

import json
import math
from pathlib import Path

from artwork import LANCZOS, PLATE, exhibit, load, place, scene, tile, tone, webp
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

PUBLIC = Path(__file__).resolve().parents[3] / "public"
IMG = PUBLIC / "img"
PHOTO = IMG / "Photography"


def plant(x, y):
    image = load(IMG / "Tch/GenPlant/random-plants.webp").crop((x + 14, y + 13, x + 513, y + 512))
    red, green, *_ = image.split()
    # Separate the pedestal by chroma, the fine branches by luminance.
    alpha = ImageChops.lighter(
        green.point(lambda g: (235 - g) * 5),
        ImageChops.subtract(green, red).point(lambda diff: (31 - diff) * 15),
    )
    branches = (0, 0, image.width, 285)
    alpha.paste(green.crop(branches).point(lambda g: int((226 - g) * 4.2)), branches)
    alpha.paste(0, (0, image.height - 18, image.width, image.height))
    image.paste((143, 109, 66), branches)
    image.putalpha(alpha)
    return exhibit(tone(image, 0.63, 1.1, 0.98), size=(402, 255))


def porcelain():
    image = load(next((PUBLIC / "tools/met-chinese-art/thumbs").glob("42494-*")))
    mask = Image.new("L", image.size)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((71, 88, 512, 337), fill=255)
    # fmt: off
    draw.polygon(
        [
            (72, 226), (510, 226), (500, 276), (485, 314), (460, 343), (425, 371),
            (387, 392), (352, 403), (369, 442), (370, 461), (358, 480), (332, 495),
            (300, 502), (272, 501), (244, 492), (227, 478), (218, 461), (222, 437),
            (235, 406), (196, 394), (158, 377), (121, 345), (96, 307), (81, 269),
        ],
        fill=255,
    )
    # fmt: on
    image.putalpha(mask.filter(ImageFilter.GaussianBlur(1.7)))
    return exhibit(image)


def workshop(filename, outline):
    image = load(IMG / "Tch" / filename)
    mask = Image.new("L", image.size)
    ImageDraw.Draw(mask).polygon(outline, fill=255)
    image.putalpha(mask.filter(ImageFilter.GaussianBlur(1.3)))
    return exhibit(tone(image, 0.81, 1.26))


def layout():
    plate = place(tile(load(PHOTO / "Landscape/DSC5534.jpg"), 177, 228, 10), (126, 144))
    place(tile(load(PHOTO / "Landscape/DSC5507.jpg"), 221, 110, 10), (333, 85), plate)
    place(tile(load(PHOTO / "Landscape/DSC5505.jpg"), 221, 110, 10), (333, 203), plate)
    return tone(plate, 0.74)


def reframe():
    original = tile(load(PHOTO / "Creature/DSC4441.jpg").crop((0, 205, 1580, 1088)))
    framed = tone(original, 0.55, 1, 0.46)
    crop = (63, 23, 253, 207)
    framed.paste(original.crop(crop), (63, 23))
    draw = ImageDraw.Draw(framed)
    draw.rectangle(crop, outline="white", width=3)
    for x, y, i, j in [(63, 23, 1, 1), (253, 23, -1, 1), (63, 207, 1, -1), (253, 207, -1, -1)]:
        draw.line([(x + i * 26, y), (x, y), (x, y + j * 26)], fill="#ff8039", width=8)
    return place(framed)


def picks():
    plate = None
    for number, angle, center in [(5534, 11, (120, 153)), (5505, 0, (240, 136)), (5507, -11, (360, 153))]:
        image = tile(load(PHOTO / f"Landscape/DSC{number}.jpg"), 144, 184, 9)
        photo = ImageOps.expand(image, 6, "#fcfbf3").rotate(angle, Image.Resampling.BICUBIC, expand=True)
        plate = place(photo, center, plate)
    draw = ImageDraw.Draw(plate)
    draw.ellipse((371, 187, 438, 254), fill="#c14c12", outline="white", width=6)
    draw.line([(388, 218), (399, 230), (420, 207)], fill="white", width=7)
    return plate


def edit():
    image = tile(load(PHOTO / "Architecture/DSC5361.jpg"))
    box = (0, 0, 172, 228)
    image.paste(ImageOps.grayscale(image).convert("RGB").crop(box), (0, 0), image.getchannel("A").crop(box))
    draw = ImageDraw.Draw(image)
    draw.line((171, 0, 171, 228), fill="white", width=5)
    draw.ellipse((153, 96, 189, 132), fill="#e56725", outline="white", width=4)
    return place(image)


def tags():
    # Remove the ten labels from the original relationship diagram.
    image = load(IMG / "SteamData/Tag-Related.png")
    draw = ImageDraw.Draw(image)
    for i in range(10):
        x = round(370 + 316 * math.cos(i * math.pi / 5))
        y = round(401 + 332 * math.sin(i * math.pi / 5))
        color = image.getpixel((x, y - 16))
        draw.rectangle((x - 64, y - 12, x + 64, y + 12), fill=(234, 234, 242))
        draw.ellipse((x - 29, y - 29, x + 29, y + 29), fill=color)
    for x in (201, 490):
        draw.rectangle((x, 53, x + 50, 119), fill=(234, 234, 242))
    image = image.crop((23, 54, 718, 748))
    r, g, b, _ = image.split()
    image.putalpha(ImageChops.darker(r, ImageChops.darker(g, b)).point(lambda v: (226 - v) * 8))
    return exhibit(tone(image, 0.68), size=(402, 248))


def replay():
    # 13 consecutive sessions: OHLC and volume.
    bars = json.loads((PUBLIC / "games/t-sim/data/s/0.000002.json").read_text(encoding="utf8"))["daily"][2:15]
    low = min(b[3] for b in bars)
    high = max(b[2] for b in bars)
    volume = max(b[5] for b in bars)

    def y(price):
        return round(196 - (price - low) * 154 / (high - low))

    plate = Image.new("RGBA", PLATE)
    draw = ImageDraw.Draw(plate)
    draw.rounded_rectangle((36, 30, 444, 258), radius=16, fill="#29312f")
    for j in [77, 119, 161, 205]:
        draw.line((50, j, 430, j), fill="#404744", width=2)
    for i, (_, o, h, lo, c, v) in enumerate(bars):
        x = 60 + i * 30
        color = "#ef905a" if c >= o else "#a7c7ba"
        draw.line((x, y(h), x, y(lo)), fill=color, width=4)
        draw.rectangle((x - 8, min(y(o), y(c)), x + 8, max(y(o), y(c)) + 1), fill=color)
        draw.rectangle((x - 8, 244 - round(32 * v / volume), x + 8, 244), fill=color)
    return plate


def wheel(frame):
    disc = frame.crop((84, 84, 502, 502))
    mask = Image.new("L", disc.size)
    ImageDraw.Draw(mask).ellipse((1, 1, 416, 416), fill=255)
    disc.putalpha(mask)
    disc = tone(disc, 1.3, 1.15).resize((292, 213), LANCZOS)
    plate = place(tone(disc, 1, 1, 0.6), (240, 161))
    place(disc, (240, 145), plate)
    draw = ImageDraw.Draw(plate)
    draw.polygon([(222, 28), (258, 28), (240, 70)], fill="#984114")
    draw.polygon([(222, 27), (258, 27), (240, 62)], fill="#f47530")
    return plate


def dominoes(frame):
    image = frame.crop((22, 2, 429, 320))
    background = Image.new("RGBA", image.size, image.getpixel((0, 0)))
    r, g, b, _ = ImageChops.difference(image, background).split()
    image.putalpha(ImageChops.lighter(r, ImageChops.lighter(g, b)).point(lambda v: (v - 1) * 65))
    return exhibit(tone(image, 1.35, 1.65, 0.91))


# Keys are preview filenames without the extension; directory IDs live only in the registry.
# fmt: off
LOCAL = {
    "kuro": lambda: exhibit(load(PUBLIC / "js/kuro/poster.webp"), size=(300, 260)),
    "ladder-moon": lambda: scene(load(PUBLIC / "games/ladder-moon/cover.webp")),
    "paint-moon": lambda: scene(load(PUBLIC / "games/paint-moon/cover.webp")),
    "skyrim-interiors": lambda: scene(load(PUBLIC / "games/skyrim-interiors/poster.webp"), (0, 0, 1280, 716)),
    "desert-forest": lambda: scene(load(PUBLIC / "games/desert-forest/oasis.webp"), (0, 57, 960, 593)),
    "tidekeep": lambda: scene(load(PUBLIC / "games/tidekeep/poster.webp"), (96, 0, 2846, 1536)),
    "infinite-jazz": lambda: exhibit(load(PUBLIC / "tools/infinite-radio/piano.webp")),
    "infinite-radio": lambda: exhibit(load(PUBLIC / "tools/infinite-radio/drums.webp")),
    "specimen": lambda: plant(1070, 536),
    "porcelain": porcelain,
    "layout": layout,
    "reframe": reframe,
    "picks": picks,
    "edit": edit,
    "tags": tags,
    "replay": replay,
    "jump": lambda: scene(
        load(PUBLIC / "assets/stories/non-euclidean-dimension/cover-800.webp"),
        (289, 123, 767, 390),
        grade=(0.78, 1, 1.1),
    ),
    "bike": lambda: scene(
        load(IMG / "AIGCAssignment/enhanced-image (7)-vmake(3)-2.jpeg"), (0, 118, 581, 443), grade=(0.81,)
    ),
    "mel": lambda: scene(
        load(IMG / "Tch/Mel_Spec.png").crop((132, 40, 550, 379)).resize((418, 234)), grade=(0.76,)
    ),
    "screen-light": lambda: scene(load(IMG / "Tch/Screen_Light_20240302184706.jpg"), grade=(0.7,)),
    "landscape": lambda: scene(load(PHOTO / "Landscape/DSC4967.jpg"), grade=(0.83,)),
    "pcb": lambda: place(
        tile(tone(load(IMG / "Tch/PCB_STM32F407_1.png").crop((3, 37, 862, 589)), 0.35, 1.08, 0.88), 354, 228)
    ),
    "lamp": lambda: workshop(
        "Light_0.jpg",
        [
            (113, 381), (118, 372), (136, 373), (228, 342), (234, 334), (247, 333),
            (250, 341), (608, 499), (622, 494), (633, 500), (632, 523), (627, 526),
            (632, 541), (620, 614), (622, 634), (604, 660), (589, 747), (489, 850),
            (486, 861), (473, 863), (465, 847), (150, 600), (113, 397),
        ],
    ),
    "hub": lambda: workshop(
        "Hub_1.png",
        [
            (98, 421), (147, 409), (150, 413), (741, 198), (805, 173), (741, 104),
            (741, 73), (841, 37), (949, 138), (975, 143), (1117, 277), (1108, 324),
            (1024, 359), (971, 351), (921, 298), (870, 289), (831, 300), (826, 310),
            (705, 354), (695, 350), (687, 361), (629, 379), (621, 378), (620, 389),
            (490, 437), (479, 435), (470, 447), (419, 464), (402, 462), (400, 472),
            (258, 527), (248, 522), (240, 536), (189, 554), (132, 540), (101, 464),
            (107, 454),
        ],
    ),
    "motor": lambda: workshop(
        "Step_Motor_1.png",
        [
            (36, 323), (38, 285), (52, 249), (74, 216), (110, 184), (155, 160),
            (199, 143), (246, 133), (299, 132), (349, 138), (399, 153), (440, 176),
            (474, 208), (497, 251), (497, 386), (477, 432), (458, 468), (428, 501),
            (397, 526), (348, 550), (290, 567), (231, 567), (188, 557), (132, 533),
            (106, 511), (74, 479), (54, 425),
        ],
    ),
}
# fmt: on

# Canvas selector, reference dimensions and composition (CSS pixels at 960 x 650).
FRAMES = {
    "understill": ("#understill.ready", (960, 650), lambda im: scene(im, (0, 60, 960, 596))),
    "skyloom": ("#scroll", (960, 650), lambda im: scene(im, (156, 110, 933, 544))),
    "still-tide": ("#tide", (960, 650), lambda im: scene(im, (0, 57, 960, 593))),
    "white-vault": ("#vault", (960, 650), lambda im: scene(im, (0, 57, 960, 593))),
    "castle": ("#city", (960, 650), lambda im: scene(im, (0, 112, 915, 623), grade=(1.02, 1.19, 1.24))),
    "courts": ("#city", (960, 576), lambda im: scene(im, (68, 0, 892, 460), grade=(1, 1.16, 1.1))),
    "coast": (
        "#world-canvas",
        (960, 576),
        lambda im: scene(im, (30, 32, 895, 520), grade=(1.24, 1.34, 0.97)),
    ),
    "skylight": (
        ".sky-picture canvas",
        (960, 650),
        lambda im: scene(im, (12, 60, 951, 583), grade=(0.9, 1.55, 1.02)),
    ),
    "wheel": ("#kd-wheel", (586, 586), wheel),
    "dominoes": ("#tf-canvas", (434, 334), dominoes),
}


# Keep app-specific acquisition choices here rather than in the shared CLI.
LABEL_FREE = {"wheel"}


def render(name, frame=None):
    if name in FRAMES:
        _, size, compose = FRAMES[name]
        if frame is None or frame.size != size:
            raise ValueError(f"{name}: expected a clean {size} frame")
        return webp(compose(frame))
    plate = LOCAL[name]()
    return webp(plate, shadow=0, quality=90, method=4) if name == "replay" else webp(plate)
