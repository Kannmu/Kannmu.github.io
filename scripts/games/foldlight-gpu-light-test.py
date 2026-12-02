"""Compile WGSL and read actual GPU outputs from an isolated localhost fixture."""
import argparse
import json
import shutil
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import sync_playwright


class SilentHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--channel', default='chrome')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[2]
    assets = root / 'docs/games/foldlight'
    with TemporaryDirectory(prefix='foldlight-gpu-light-') as tmp:
        for src in [*assets.glob('gpu-light*'), assets / 'kit-catalog.js', Path(__file__).with_name('gpu-light-fixture.js')]:
            shutil.copyfile(src, Path(tmp) / src.name)
        server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SilentHandler, directory=tmp))
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(channel=args.channel, headless=True, args=['--enable-unsafe-webgpu'])
                page = browser.new_page()
                page.goto(f'http://127.0.0.1:{server.server_port}/')
                result = page.evaluate("async () => (await import('./gpu-light-fixture.js')).run()")
                print(json.dumps(result, indent=2))
                browser.close()
        finally:
            server.shutdown()
            server.server_close()
            thread.join()


if __name__ == '__main__':
    main()
