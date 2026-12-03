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
    parser.add_argument('--synthetic-only', action='store_true', help='Run shader regressions without loading disk geometry')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[2]
    assets = root / 'docs/games/strata-courts'
    with TemporaryDirectory(prefix='strata-courts-gpu-light-') as tmp:
        for src in [*assets.glob('gpu-light*'), assets / 'gpu-raster-wgsl.js', *assets.glob('kit-*.js'), Path(__file__).with_name('gpu-light-fixture.js')]:
            shutil.copyfile(src, Path(tmp) / src.name)
        if not args.synthetic_only:
            published = Path(tmp) / 'assets'
            published.mkdir()
            for archive in ('architecture.fkm', 'architecture.fks'):
                shutil.copyfile(assets / 'assets' / archive, published / archive)
        server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SilentHandler, directory=tmp))
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(channel=args.channel, headless=True, args=['--enable-unsafe-webgpu'])
                page = browser.new_page()
                page.goto(f'http://127.0.0.1:{server.server_port}/')
                run = "async options => (await import('./gpu-light-fixture.js')).run(options)"
                result = {
                    'mobile': page.evaluate(run, {'coarse': True, 'preferF16': True, 'publishedAssets': not args.synthetic_only}),
                    'desktop': page.evaluate(run, {'coarse': False, 'preferF16': False}),
                }
                print(json.dumps(result, indent=2))
                browser.close()
        finally:
            server.shutdown()
            server.server_close()
            thread.join()


if __name__ == '__main__':
    main()
