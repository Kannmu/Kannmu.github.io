"""Render selected catalog previews into an explicit review directory."""

import argparse
import json
import re
from io import BytesIO
from pathlib import Path
from urllib.parse import urlsplit

from artwork import load
from PIL import ImageStat
from recipes import FRAMES, LABEL_FREE, LOCAL, render

ROOT = Path(__file__).resolve().parents[3]


def preview_routes():
    registry = json.loads((ROOT / "src/data/site/directory_illustrations.json").read_text(encoding="utf8"))
    return {
        art.removesuffix(".webp"): f"/{section}/{item}/"
        for section, items in registry.items()
        for item, art in items.items()
        if art.endswith(".webp")
    }


def capture(browser, origin, route, selector, *, suppress_labels=False):
    """Capture only the visible renderer on the local build, never a document screenshot."""
    page = browser.new_page(viewport={"width": 960, "height": 650}, service_workers="block")
    try:
        page.route(
            "**/*", lambda req: req.continue_() if req.request.url.startswith(origin + "/") else req.abort()
        )
        if suppress_labels:
            page.add_init_script("CanvasRenderingContext2D.prototype.fillText = function() {}")
        page.goto(origin + route, wait_until="domcontentloaded")
        canvas = page.locator(selector)
        canvas.wait_for(state="visible")
        page.wait_for_function("s => document.querySelector(s)?.width > 300", arg=selector)
        # Allow lighting and the camera to settle; hide UI without resizing the canvas.
        page.wait_for_timeout(3000)
        page.add_style_tag(
            content=f"body *{{visibility:hidden!important}} body {selector}{{visibility:visible!important}}"
        )
        frame = load(BytesIO(canvas.screenshot(timeout=12000)))
        if max(ImageStat.Stat(frame).stddev[:3]) < 3:
            raise ValueError(f"{route}: blank renderer; check GPU and camera")
        return frame
    finally:
        page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "names", nargs="*", help="Preview stems, e.g. layout wheel; omit for all available recipes"
    )
    parser.add_argument("--out", required=True, type=Path, help="Output directory for review")
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--origin", help="Loopback preview origin for live canvas captures")
    source.add_argument("--frames", type=Path, help="Use approved <name>.png frames instead of a browser")
    args = parser.parse_args()
    routes = preview_routes()
    names = args.names or sorted(routes if args.origin or args.frames else LOCAL)
    for name in names:
        if (
            not re.fullmatch(r"[a-z0-9-]+", name)
            or name not in routes
            or name not in (LOCAL.keys() | FRAMES.keys())
        ):
            parser.error(f"No registered recipe: {name}")
    live = FRAMES.keys() & set(names)
    frames = {}
    if live and args.frames:
        frames = {name: load(args.frames / f"{name}.png") for name in live}
    elif live:
        if not args.origin or urlsplit(args.origin).hostname not in {"localhost", "127.0.0.1", "::1"}:
            parser.error("Canvas previews require a local --origin or --frames")
        from playwright.sync_api import sync_playwright

        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel="chromium")
            for name in sorted(live):
                frames[name] = capture(
                    browser,
                    args.origin.rstrip("/"),
                    routes[name],
                    FRAMES[name][0],
                    suppress_labels=name in LABEL_FREE,
                )
            browser.close()
    results = {name: render(name, frames.get(name)) for name in names}
    args.out.mkdir(exist_ok=True, parents=True)
    for name, data in results.items():
        target = args.out / f"{name}.webp"
        target.write_bytes(data)
        print(f"{name}: {len(data)} bytes -> {target}")


if __name__ == "__main__":
    main()
