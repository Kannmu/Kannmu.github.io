"""Capture fixed-camera Infinite Castle render views to PNG files."""

from __future__ import annotations

import argparse
import base64
import importlib.util
import json
import math
import os
import re
import secrets
import shutil
import struct
import subprocess
import sys
import tempfile
import threading
import time
from contextlib import contextmanager
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlencode, urlsplit

DEFAULT_BASE = "https://kannmu.top"
GAME_ROOT = "/games/infinite-castle/"
MAX_PIXELS = 2_073_600
MAX_DIMENSION = 16_384
ID_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
WINDOWS_RESERVED = {"con", "prn", "aux", "nul", *(f"com{i}" for i in range(1, 10)), *(f"lpt{i}" for i in range(1, 10))}
POINTER_LOCK_GUARD = """
Object.defineProperty(Element.prototype, 'requestPointerLock', { configurable: true, value() {
  throw new DOMException('Pointer lock blocked by Infinite Castle capture CLI', 'NotAllowedError');
}});
"""


class CaptureError(Exception):
    """A user-facing CLI error with a concise message."""


class JsonArgumentParser(argparse.ArgumentParser):
    def error(self, message: str) -> None:
        self.print_usage(sys.stderr)
        print(f"error: {message}", file=sys.stderr, flush=True)
        print(json.dumps({"ok": False, "error": message}, ensure_ascii=False), flush=True)
        raise SystemExit(2)


def parse_size(value: str) -> tuple[int, int]:
    match = re.fullmatch(r"\s*(\d+)\s*[xX]\s*(\d+)\s*", value)
    if not match:
        raise argparse.ArgumentTypeError("size must be WIDTHxHEIGHT, for example 1280x720")
    width, height = map(int, match.groups())
    if width < 1 or height < 1 or width > MAX_DIMENSION or height > MAX_DIMENSION:
        raise argparse.ArgumentTypeError(f"dimensions must be between 1 and {MAX_DIMENSION}")
    if width * height > MAX_PIXELS:
        raise argparse.ArgumentTypeError(f"size may not exceed {MAX_PIXELS:,} pixels")
    return width, height


def parse_pose(values: list[float] | tuple[float, ...]) -> dict[str, float]:
    if len(values) != 5 or not all(math.isfinite(value) for value in values):
        raise CaptureError("pose requires five finite values: X Y Z YAW PITCH (radians)")
    x, y, z, yaw, pitch = values
    if any(abs(value) > 1_000_000 for value in (x, y, z)):
        raise CaptureError("pose position values must be within +/-1,000,000")
    if abs(pitch) > math.pi / 2:
        raise CaptureError("pose pitch must be within +/- pi/2 radians")
    return {"x": x, "y": y, "z": z, "yaw": yaw, "pitch": pitch}


def validate_seed(value: Any) -> str:
    if not isinstance(value, str):
        raise CaptureError("seed must be a string")
    seed = value.strip()
    if not seed:
        raise CaptureError("seed must not be empty")
    if len(seed) > 48:
        raise CaptureError("seed must be at most 48 characters")
    return seed


def validate_mode_ids(value: Any) -> list[str]:
    if not isinstance(value, list) or not value:
        raise CaptureError("capture API returned no mode IDs")
    modes: list[str] = []
    seen: set[str] = set()
    for mode in value:
        if not isinstance(mode, str) or not ID_PATTERN.fullmatch(mode):
            raise CaptureError(f"capture API returned an unsafe mode ID: {mode!r}")
        if mode in WINDOWS_RESERVED:
            raise CaptureError(f"capture API returned a reserved filename mode ID: {mode!r}")
        if mode in seen:
            raise CaptureError(f"capture API returned duplicate mode ID: {mode}")
        seen.add(mode)
        modes.append(mode)
    return modes


def parse_modes(value: str) -> list[str]:
    if value.strip().lower() == "all":
        return ["*"]
    modes = [part.strip() for part in value.split(",")]
    if not modes or any(not mode for mode in modes):
        raise argparse.ArgumentTypeError("modes must be comma-separated IDs without empty entries")
    if len(set(modes)) != len(modes):
        raise argparse.ArgumentTypeError("modes must not contain duplicates")
    for mode in modes:
        if not ID_PATTERN.fullmatch(mode) or mode in WINDOWS_RESERVED:
            raise argparse.ArgumentTypeError(f"invalid mode ID: {mode!r}")
    return modes


def validate_report_pose(value: Any) -> dict[str, float]:
    if not isinstance(value, dict):
        raise CaptureError("report pose must be an object")
    try:
        pose_values = [float(value[key]) for key in ("x", "y", "z", "yaw", "pitch")]
    except (KeyError, TypeError, ValueError, OverflowError) as error:
        raise CaptureError("report pose must contain numeric x, y, z, yaw, and pitch") from error
    return parse_pose(pose_values)


def load_report(path: Path) -> dict[str, Any]:
    try:
        document = json.loads(path.read_text(encoding="utf-8"))
    except OSError as error:
        raise CaptureError(f"cannot read report {path}: {error}") from error
    except (UnicodeError, json.JSONDecodeError) as error:
        raise CaptureError(f"report is not valid UTF-8 JSON: {path}") from error
    if not isinstance(document, dict) or document.get("version") != 1:
        raise CaptureError("report must be a version 1 JSON object")
    if document.get("game") not in (None, "infinite-castle"):
        raise CaptureError("report game must be infinite-castle")
    validate_seed(document.get("seed"))
    if document.get("entry") not in ("default", "well"):
        raise CaptureError("report entry must be 'default' or 'well'")
    validate_report_pose(document.get("pose"))

    viewport: tuple[int, int] | None = None
    if document.get("game") == "infinite-castle":
        raw_viewport = document.get("viewport")
        if (not isinstance(raw_viewport, list) or len(raw_viewport) != 2
                or any(type(item) is not int for item in raw_viewport)):
            raise CaptureError("capture manifest viewport must be [width, height]")
        try:
            viewport = parse_size(f"{raw_viewport[0]}x{raw_viewport[1]}")
        except argparse.ArgumentTypeError as error:
            raise CaptureError(f"invalid manifest viewport: {error}") from error
        validate_manifest_frames(document.get("frames"), None)
    else:
        render = document.get("render")
        if isinstance(render, dict) and isinstance(render.get("viewport"), list):
            raw_viewport = render["viewport"]
            if (len(raw_viewport) == 2 and all(type(item) is int for item in raw_viewport)):
                try:
                    viewport = parse_size(f"{raw_viewport[0]}x{raw_viewport[1]}")
                except argparse.ArgumentTypeError:
                    viewport = None
    return {"seed": validate_seed(document["seed"]), "entry": document["entry"],
            "pose": validate_report_pose(document["pose"]), "viewport": viewport,
            "modes": ([frame["mode"] for frame in document["frames"]]
                      if document.get("game") == "infinite-castle" else None),
            "frame_sizes": ({frame["mode"]: (frame["width"], frame["height"])
                             for frame in document.get("frames", [])}
                            if document.get("game") == "infinite-castle" else {})}


def validate_manifest_frames(value: Any, expected: list[str] | None) -> list[dict[str, Any]]:
    if not isinstance(value, list) or not value:
        raise CaptureError("capture manifest frames must be a non-empty array")
    frames: list[dict[str, Any]] = []
    seen_modes: set[str] = set()
    seen_names: set[str] = set()
    for frame in value:
        if not isinstance(frame, dict):
            raise CaptureError("capture manifest contains a malformed frame")
        mode = frame.get("mode")
        if not isinstance(mode, str) or mode not in validate_mode_ids([mode]):
            raise CaptureError("capture manifest contains an unsafe frame mode")
        filename = frame.get("filename")
        if filename != f"{mode}.png":
            raise CaptureError(f"capture manifest filename must be {mode}.png")
        if mode in seen_modes or filename in seen_names:
            raise CaptureError(f"capture manifest contains duplicate frame output: {filename}")
        seen_modes.add(mode)
        seen_names.add(filename)
        try:
            width, height = frame["width"], frame["height"]
            if type(width) is not int or type(height) is not int:
                raise argparse.ArgumentTypeError("dimensions must be integers")
            parse_size(f"{width}x{height}")
        except (KeyError, argparse.ArgumentTypeError, TypeError) as error:
            raise CaptureError(f"capture manifest has invalid dimensions for {filename}") from error
        frames.append({"mode": mode, "filename": filename, "width": width, "height": height})
    if expected is not None and [frame["mode"] for frame in frames] != expected:
        raise CaptureError("capture manifest frames do not match the requested mode order")
    return frames


def ensure_available(output: Path, filenames: list[str]) -> None:
    conflicts = [name for name in filenames if (output / name).exists()]
    if conflicts:
        raise CaptureError("refusing to overwrite existing output: " + ", ".join(conflicts))


def save_exclusive(path: Path, content: bytes, created: list[Path]) -> None:
    try:
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o666)
    except FileExistsError as error:
        raise CaptureError(f"refusing to overwrite existing output: {path.name}") from error
    created.append(path)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())
    except BaseException:
        try:
            path.unlink()
            created.remove(path)
        except OSError:
            pass
        raise


def validate_png(data: bytes, width: int, height: int, mode: str) -> None:
    if len(data) < 24 or data[:8] != b"\x89PNG\r\n\x1a\n" or data[12:16] != b"IHDR":
        raise CaptureError(f"{mode} frame is not a valid PNG image")
    png_width, png_height = struct.unpack(">II", data[16:24])
    if (png_width, png_height) != (width, height):
        raise CaptureError(f"{mode} PNG dimensions do not match callback metadata")


def create_parser() -> argparse.ArgumentParser:
    parser = JsonArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, help="required local directory for PNGs and manifest.json")
    parser.add_argument("--base", help=f"site origin to capture (default: {DEFAULT_BASE})")
    parser.add_argument("--local", action="store_true", help="build docs into TEMP and serve them on loopback")
    parser.add_argument("--modes", type=parse_modes, help="comma-separated mode IDs; default: all API modes (capture reports replay their frame list; use 'all' to override)")
    parser.add_argument("--list-modes", action="store_true", help="print live API mode IDs as JSON and exit")
    parser.add_argument("--size", type=parse_size, metavar="WIDTHxHEIGHT", help="requested output dimensions")
    parser.add_argument("--seed", help="world seed (default: game's default seed)")
    parser.add_argument("--vista", choices=("default", "well"), help="entry view (default: report entry or default)")
    parser.add_argument("--report", type=Path, help="reuse seed, entry, pose, and capture-manifest dimensions from JSON")
    parser.add_argument("--pose", nargs=5, type=float, metavar=("X", "Y", "Z", "YAW", "PITCH"),
                        help="fixed camera pose; yaw and pitch are radians")
    parser.add_argument("--channel", choices=("chromium", "chrome", "msedge"), default="chromium",
                        help="Playwright browser channel (default: chromium)")
    parser.add_argument("--timeout", type=float, default=120, metavar="SECONDS",
                        help="startup and capture deadline (default: 120)")
    return parser


def validate_origin(value: str) -> str:
    parsed = urlsplit(value)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc or parsed.path not in ("", "/") or parsed.query or parsed.fragment:
        raise CaptureError("--base must be an HTTP(S) origin without a path, query, or fragment")
    return f"{parsed.scheme}://{parsed.netloc}"


def import_site_handler(repo: Path) -> type:
    source = repo / "scripts" / "site" / "preview" / "serve-site.py"
    spec = importlib.util.spec_from_file_location("kannmu_capture_site_server", source)
    if spec is None or spec.loader is None:
        raise CaptureError(f"cannot load local site handler: {source}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.SiteHandler


@contextmanager
def serve_site(directory: Path, repo: Path):
    handler = partial(import_site_handler(repo), directory=str(directory.resolve()))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    thread = threading.Thread(target=server.serve_forever, name="castle-capture-site", daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_port}"
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)


def build_local_site(repo: Path, destination: Path) -> None:
    command = ["jekyll", "build", "--source", str(repo / "docs"), "--destination", str(destination),
               "--disable-disk-cache"]
    if os.name == "nt":
        command = ["cmd.exe", "/d", "/c", "call", *command]
    print("Building current docs into a unique TEMP directory", file=sys.stderr, flush=True)
    result = subprocess.run(command, cwd=repo, text=True, capture_output=True, check=False)
    if result.returncode:
        details = (result.stderr or result.stdout).strip()
        raise CaptureError("Jekyll build failed" + (f":\n{details}" if details else ""))
    if not (destination / "index.html").is_file():
        raise CaptureError("Jekyll build did not produce the site root index.html")


def browser_ready(page: Any, timeout_ms: int) -> dict[str, Any]:
    return page.evaluate("""async ({timeoutMs}) => {
      const timeout = new Promise((_, reject) => setTimeout(
        () => reject(new Error(`Timed out waiting for castleCapture.ready() after ${timeoutMs} ms`)), timeoutMs));
      const apiPromise = (async () => {
        while (!globalThis.castleCapture) {
          await new Promise(resolve => requestAnimationFrame(resolve));
        }
        const api = globalThis.castleCapture;
        if (api.version !== 1 || typeof api.ready !== 'function' || typeof api.capture !== 'function' || !Array.isArray(api.modes)) {
          throw new Error('window.castleCapture does not match version 1');
        }
        const ready = await api.ready();
        return {apiVersion: api.version, modes: api.modes, ready};
      })();
      return await Promise.race([apiPromise, timeout]);
    }""", {"timeoutMs": timeout_ms})


def browser_modes(page: Any, timeout_ms: int) -> list[str]:
    data = page.evaluate("""async timeoutMs => {
      const end = performance.now() + timeoutMs;
      while (!globalThis.castleCapture && performance.now() < end) {
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
      const api = globalThis.castleCapture;
      if (!api) throw new Error(`Timed out waiting for window.castleCapture after ${timeoutMs} ms`);
      if (api.version !== 1 || !Array.isArray(api.modes)) throw new Error('window.castleCapture does not match version 1');
      return {version: api.version, modes: api.modes};
    }""", timeout_ms)
    return validate_mode_ids(data["modes"])


def make_capture_script(binding: str) -> str:
    return f"""async options => {{
      const api = globalThis.castleCapture;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(new DOMException(
        `Capture deadline expired after ${{options.timeoutMs}} ms`, 'TimeoutError')), options.timeoutMs);
      try {{
        return await api.capture({{ ...options.captureOptions, signal: controller.signal }}, async (frame, blob) => {{
          if (!(blob instanceof Blob) || blob.type !== 'image/png') throw new Error('capture callback must deliver image/png Blob');
          const bytes = new Uint8Array(await blob.arrayBuffer());
          let binary = '';
          const chunkSize = 0x8000;
          for (let offset = 0; offset < bytes.length; offset += chunkSize) {{
            binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
          }}
          await globalThis[{json.dumps(binding)}]({{
            mode: frame.mode, filename: frame.filename, width: frame.width, height: frame.height,
            data: btoa(binary),
          }});
        }});
      }} finally {{
        clearTimeout(timer);
      }}
    }}"""




def validate_ready(data: dict[str, Any]) -> tuple[list[str], str, str, dict[str, float]]:
    if data.get("apiVersion") != 1:
        raise CaptureError("window.castleCapture version must be 1")
    modes = validate_mode_ids(data.get("modes"))
    ready = data.get("ready")
    if not isinstance(ready, dict):
        raise CaptureError("castleCapture.ready() returned malformed metadata")
    seed = validate_seed(ready.get("seed"))
    entry = ready.get("entry")
    if entry not in ("default", "well"):
        raise CaptureError("castleCapture.ready() entry must be 'default' or 'well'")
    pose = validate_report_pose(ready.get("spawn"))
    return modes, seed, entry, pose


def validate_capture_manifest(manifest: Any, *, modes: list[str], seed: str, entry: str,
                              observed: dict[str, dict[str, Any]]) -> dict[str, Any]:
    if not isinstance(manifest, dict) or manifest.get("version") != 1 or manifest.get("game") != "infinite-castle":
        raise CaptureError("castleCapture.capture() returned a malformed version 1 manifest")
    if manifest.get("seed") != seed or manifest.get("entry") != entry:
        raise CaptureError("capture manifest seed or entry does not match the initialized game")
    pose = validate_report_pose(manifest.get("pose"))
    viewport = manifest.get("viewport")
    if (not isinstance(viewport, list) or len(viewport) != 2 or any(type(item) is not int for item in viewport)):
        raise CaptureError("capture manifest viewport must be [width, height]")
    try:
        parse_size(f"{viewport[0]}x{viewport[1]}")
    except argparse.ArgumentTypeError as error:
        raise CaptureError(f"invalid capture manifest viewport: {error}") from error
    frames = validate_manifest_frames(manifest.get("frames"), modes)
    if set(observed) != set(modes):
        missing = sorted(set(modes) - set(observed))
        raise CaptureError("capture ended without delivering frames: " + ", ".join(missing))
    for frame in frames:
        if observed.get(frame["mode"]) != frame:
            raise CaptureError(f"capture manifest disagrees with delivered frame {frame['mode']}")
    result = dict(manifest)
    result.update({"pose": pose, "viewport": viewport, "frames": frames})
    return result


def run(args: argparse.Namespace) -> dict[str, Any]:
    if args.local and args.base:
        raise CaptureError("--local and --base are mutually exclusive")
    if args.timeout <= 0 or not math.isfinite(args.timeout):
        raise CaptureError("--timeout must be a positive finite number")
    if not args.list_modes and args.out is None:
        raise CaptureError("--out is required unless --list-modes is used")

    report = load_report(args.report) if args.report else None
    seed_override = validate_seed(args.seed) if args.seed is not None else None
    pose_override = parse_pose(args.pose) if args.pose is not None else None
    selected_entry = args.vista or (report["entry"] if report else "default")
    explicit_modes = args.modes
    all_modes_override = explicit_modes == ["*"]
    if all_modes_override:
        explicit_modes = None
    default_modes = report["modes"] if report and report["modes"] and not all_modes_override else None
    requested_modes = explicit_modes if explicit_modes is not None else default_modes
    selected_seed = seed_override or (report["seed"] if report else None)
    selected_pose = pose_override or (report["pose"] if report else None)
    selected_size = args.size or (report["viewport"] if report else None)

    output: Path | None = None
    if not args.list_modes:
        output = args.out.expanduser().absolute()
        try:
            output.mkdir(parents=True, exist_ok=True)
        except OSError as error:
            raise CaptureError(f"cannot create output directory {output}: {error}") from error
        if not output.is_dir():
            raise CaptureError(f"output path is not a directory: {output}")
        ensure_available(output, ["manifest.json"])

    repo = Path(__file__).resolve().parents[3]
    local_temp = None
    if args.local:
        local_temp = tempfile.TemporaryDirectory(prefix="infinite-castle-capture-", dir=tempfile.gettempdir())
        build_dir = Path(local_temp.name) / "site"
        try:
            build_local_site(repo, build_dir)
            with serve_site(build_dir, repo) as origin:
                return run_browser(args, origin, output, selected_seed, selected_entry, selected_pose, selected_size, requested_modes)
        finally:
            local_temp.cleanup()
    origin = validate_origin(args.base or DEFAULT_BASE)
    return run_browser(args, origin, output, selected_seed, selected_entry, selected_pose, selected_size, requested_modes)


def run_browser(args: argparse.Namespace, origin: str, output: Path | None, seed: str | None,
                entry: str, pose: dict[str, float] | None, size: tuple[int, int] | None,
                requested_modes: list[str] | None) -> dict[str, Any]:
    from playwright.sync_api import sync_playwright

    root = origin.rstrip("/") + GAME_ROOT
    params: dict[str, str] = {"capture": "1", "no-pointer-lock": "1"}
    if seed is not None:
        params["seed"] = seed
    if entry == "well":
        params["vista"] = "well"
    url = root + "?" + urlencode(params)
    deadline = time.monotonic() + args.timeout
    remaining_ms = lambda: max(1, int((deadline - time.monotonic()) * 1000))
    flags = ["--enable-unsafe-webgpu"]
    created: list[Path] = []
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(channel=args.channel, headless=True, args=flags)
            try:
                context = browser.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1,
                                             service_workers="block")
                context.add_init_script(POINTER_LOCK_GUARD)
                page = context.new_page()
                page.goto(url, wait_until="domcontentloaded", timeout=remaining_ms())
                if args.list_modes:
                    modes = browser_modes(page, remaining_ms())
                    print(f"Discovered {len(modes)} mode IDs from window.castleCapture", file=sys.stderr, flush=True)
                    return {"ok": True, "modes": modes}

                modes = browser_modes(page, remaining_ms())
                chosen = requested_modes or modes
                unknown = [mode for mode in chosen if mode not in modes]
                if unknown:
                    raise CaptureError("unknown mode ID(s): " + ", ".join(unknown))
                ensure_available(output, [f"{mode}.png" for mode in chosen])

                startup = browser_ready(page, remaining_ms())
                api_modes, ready_seed, ready_entry, spawn = validate_ready(startup)
                if api_modes != modes:
                    raise CaptureError("capture mode IDs changed during initialization")
                if seed is not None and ready_seed != seed:
                    raise CaptureError(f"game initialized seed {ready_seed!r}, expected {seed!r}")
                if ready_entry != entry:
                    raise CaptureError(f"game initialized entry {ready_entry!r}, expected {entry!r}")
                final_pose = pose or spawn
                capture_options: dict[str, Any] = {"modes": chosen}
                if size is not None:
                    capture_options.update({"width": size[0], "height": size[1]})
                if pose is not None:
                    capture_options["pose"] = pose
                observed: dict[str, dict[str, Any]] = {}
                lock = threading.Lock()
                binding = "__castleCaptureFrame_" + secrets.token_hex(8)

                expected_location = urlsplit(root)

                def receive_frame(source: Any, frame: Any) -> dict[str, Any]:
                    source_page = source.get("page") if isinstance(source, dict) else None
                    source_frame = source.get("frame") if isinstance(source, dict) else None
                    current = urlsplit(source_page.url) if source_page is not None else None
                    if (source_page is None or source_frame is None or source_frame != source_page.main_frame or
                            current.scheme != expected_location.scheme or current.netloc != expected_location.netloc or
                            current.path != expected_location.path):
                        raise CaptureError("capture callback came from an unexpected page")
                    with lock:
                        mode = frame.get("mode")
                        if mode not in chosen:
                            raise CaptureError(f"capture callback returned unrequested mode: {mode!r}")
                        if mode in observed:
                            raise CaptureError(f"capture callback delivered duplicate mode: {mode}")
                        if frame.get("filename") != f"{mode}.png":
                            raise CaptureError(f"capture callback returned an unsafe filename for mode {mode}")
                        try:
                            width, height = frame["width"], frame["height"]
                            if type(width) is not int or type(height) is not int:
                                raise argparse.ArgumentTypeError("dimensions must be integers")
                            parse_size(f"{width}x{height}")
                            data = base64.b64decode(frame["data"], validate=True)
                        except (KeyError, ValueError, TypeError, argparse.ArgumentTypeError) as error:
                            raise CaptureError(f"capture callback returned invalid data for {mode}") from error
                        validate_png(data, width, height, mode)
                        descriptor = {"mode": mode, "filename": f"{mode}.png", "width": width, "height": height}
                        save_exclusive(output / descriptor["filename"], data, created)
                        observed[mode] = descriptor
                        print(f"Captured {len(observed)}/{len(chosen)}: {mode} ({width}x{height})",
                              file=sys.stderr, flush=True)
                        return {"saved": True}

                page.expose_binding(binding, receive_frame)
                result = page.evaluate(make_capture_script(binding), {
                    "captureOptions": capture_options,
                    "timeoutMs": remaining_ms(),
                })
                manifest = validate_capture_manifest(result, modes=chosen, seed=ready_seed, entry=ready_entry,
                                                     observed=observed)
                if manifest["pose"] != final_pose:
                    # The game may normalize yaw or pitch, so its manifest is authoritative.
                    final_pose = manifest["pose"]
                save_exclusive(output / "manifest.json",
                               (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode("utf-8"), created)
                return {"ok": True, "out": str(output), "manifest": manifest}
            finally:
                browser.close()
    except CaptureError:
        for path in reversed(created):
            try:
                path.unlink()
            except OSError:
                pass
        raise
    except BaseException:
        for path in reversed(created):
            try:
                path.unlink()
            except OSError:
                pass
        raise


def main(argv: list[str] | None = None) -> int:
    parser = create_parser()
    try:
        args = parser.parse_args(argv)
        result = run(args)
    except SystemExit as error:
        return int(error.code or 0)
    except CaptureError as error:
        print(f"error: {error}", file=sys.stderr, flush=True)
        print(json.dumps({"ok": False, "error": str(error)}, ensure_ascii=False), flush=True)
        return 2
    except KeyboardInterrupt:
        message = "capture interrupted"
        print(f"error: {message}", file=sys.stderr, flush=True)
        print(json.dumps({"ok": False, "error": message}), flush=True)
        return 130
    except Exception as error:
        message = f"capture failed: {error}"
        print(f"error: {message}", file=sys.stderr, flush=True)
        print(json.dumps({"ok": False, "error": message}, ensure_ascii=False), flush=True)
        return 1
    print(json.dumps(result, ensure_ascii=False, separators=(",", ":")), flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
