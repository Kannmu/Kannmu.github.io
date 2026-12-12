"""Catalog authoring contract. No network, app execution or output files in CI."""

import unittest
from io import BytesIO

from artwork import BUDGET, PLATE, SIZE, exhibit, scene, validate_plate, webp
from covers import ROOT, preview_routes
from PIL import Image, ImageDraw
from recipes import FRAMES, LOCAL, render


class CoverTests(unittest.TestCase):
    def assert_preview(self, data):
        self.assertLessEqual(len(data), BUDGET)
        with Image.open(BytesIO(data)) as image:
            self.assertEqual(
                (image.format, image.mode, image.size, image.n_frames), ("WEBP", "RGBA", SIZE, 1)
            )
            self.assertFalse({"exif", "xmp"} & image.info.keys())
            validate_plate(image)

    def test_registered_recipes_and_shipped_assets(self):
        self.assertFalse(LOCAL.keys() & FRAMES.keys())
        self.assertEqual(LOCAL.keys() | FRAMES.keys(), set(preview_routes()))
        for name in preview_routes():
            with self.subTest(name=name):
                self.assert_preview((ROOT / "src/assets/catalog" / f"{name}.webp").read_bytes())

    def test_render_all_repository_sources(self):
        # Codec versions and changing snapshots need not be byte-identical across runners.
        for name in LOCAL:
            with self.subTest(name=name):
                self.assert_preview(render(name))

    def test_frame_compositions_without_gpu(self):
        for name, (_, size, _) in FRAMES.items():
            with self.subTest(name=name):
                frame = Image.new("RGBA", size, "white")
                ImageDraw.Draw(frame).ellipse((40, 40, size[0] - 40, size[1] - 40), fill="grey")
                self.assert_preview(render(name, frame))
                with self.assertRaises(ValueError):
                    render(name, Image.new("RGBA", (1, 1)))

    def test_reject_empty_or_uncropped_plates(self):
        with self.assertRaises(ValueError):
            scene(Image.new("RGB", (90, 80)), (0, 0, 90, 81))
        with self.assertRaises(ValueError):
            scene(Image.new("RGBA", (90, 80)))
        for color in ("black", (0, 0, 0, 0)):
            with self.assertRaises(ValueError):
                exhibit(Image.new("RGBA", PLATE, color))
            with self.assertRaises(ValueError):
                webp(Image.new("RGBA", PLATE, color))


if __name__ == "__main__":
    unittest.main()
