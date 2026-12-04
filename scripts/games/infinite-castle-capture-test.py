"""Focused unit tests for Infinite Castle capture CLI validation and output policy."""

from __future__ import annotations

import importlib.util
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


SCRIPT = Path(__file__).with_name("infinite-castle-capture.py")
SPEC = importlib.util.spec_from_file_location("infinite_castle_capture", SCRIPT)
assert SPEC and SPEC.loader
CLI = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(CLI)


POSE = {"x": 1.0, "y": 2.0, "z": 3.0, "yaw": 0.25, "pitch": -0.4}


class CaptureCliValidationTests(unittest.TestCase):
    def test_modes_reject_duplicates_and_path_like_ids(self):
        with self.assertRaises(CLI.CaptureError):
            CLI.validate_mode_ids(["lit", "lit"])
        with self.assertRaises(CLI.argparse.ArgumentTypeError):
            CLI.parse_modes("lit,../manifest")

    def test_report_accepts_debug_and_capture_shapes(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "debug.json"
            path.write_text(json.dumps({"version": 1, "seed": "lantern-court", "entry": "default", "pose": POSE,
                                        "render": {"viewport": [1280, 720]}}), encoding="utf-8")
            report = CLI.load_report(path)
            self.assertEqual(report["viewport"], (1280, 720))

            path.write_text(json.dumps({"version": 1, "game": "infinite-castle", "seed": "lantern-court",
                                        "entry": "well", "pose": POSE, "viewport": [640, 480],
                                        "frames": [{"mode": "lit", "filename": "lit.png", "width": 640,
                                                    "height": 480}]}), encoding="utf-8")
            report = CLI.load_report(path)
            self.assertEqual(report["entry"], "well")
            self.assertEqual(report["viewport"], (640, 480))

    def test_capture_report_replays_frame_order_and_all_overrides(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "capture.json"
            path.write_text(json.dumps({"version": 1, "game": "infinite-castle", "seed": "lantern-court",
                                        "entry": "default", "pose": POSE, "viewport": [16, 8],
                                        "frames": [
                                            {"mode": "normals", "filename": "normals.png", "width": 16, "height": 8},
                                            {"mode": "lit", "filename": "lit.png", "width": 16, "height": 8},
                                        ]}), encoding="utf-8")
            args = CLI.create_parser().parse_args(["--out", directory, "--report", str(path)])
            self.assertEqual(args.report, path)
            report = CLI.load_report(path)
            self.assertEqual(report["modes"], ["normals", "lit"])
            all_args = CLI.create_parser().parse_args(["--out", directory, "--report", str(path), "--modes", "all"])
            self.assertEqual(all_args.modes, ["*"])

    def test_pose_rejects_out_of_range_pitch(self):
        with self.assertRaises(CLI.CaptureError):
            CLI.parse_pose([0, 0, 0, 0, 2])

        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "bad.json"
            path.write_text("{not json", encoding="utf-8")
            with self.assertRaises(CLI.CaptureError):
                CLI.load_report(path)
            with self.assertRaises(CLI.CaptureError):
                CLI.validate_manifest_frames([
                    {"mode": "lit", "filename": "lit.png", "width": 16, "height": 16},
                    {"mode": "lit", "filename": "lit.png", "width": 16, "height": 16},
                ], None)

    def test_exclusive_output_does_not_clobber(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "lit.png"
            path.write_bytes(b"keep")
            with self.assertRaises(CLI.CaptureError):
                CLI.ensure_available(Path(directory), ["lit.png"])
            with self.assertRaises(CLI.CaptureError):
                CLI.save_exclusive(path, b"replace", [])
            self.assertEqual(path.read_bytes(), b"keep")

    def test_cli_refuses_existing_manifest_before_browser_startup(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory)
            manifest = output / "manifest.json"
            manifest.write_text("keep", encoding="utf-8")
            result = subprocess.run([sys.executable, str(SCRIPT), "--out", str(output), "--base", "https://example.test"],
                                    capture_output=True, text=True, check=False)
            self.assertEqual(result.returncode, 2)
            self.assertIn("refusing to overwrite existing output: manifest.json", result.stderr)
            self.assertEqual(manifest.read_text(encoding="utf-8"), "keep")
            self.assertEqual(len([line for line in result.stdout.splitlines() if line.strip()]), 1)
            self.assertEqual(json.loads(result.stdout)["ok"], False)

    def test_png_validation_checks_dimensions(self):
        png = (b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\x0dIHDR" + (16).to_bytes(4, "big")
               + (8).to_bytes(4, "big"))
        CLI.validate_png(png, 16, 8, "lit")
        with self.assertRaises(CLI.CaptureError):
            CLI.validate_png(png, 8, 8, "lit")


if __name__ == "__main__":
    unittest.main()
