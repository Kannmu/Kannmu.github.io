"""Serve a built Astro site on loopback for browser checks."""

import argparse
from urllib.parse import urlsplit
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class SiteHandler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    # Windows file associations can otherwise serve modules as text/plain.
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".json": "application/json",
        ".webp": "image/webp",
    }

    def do_GET(self):
        if urlsplit(self.path).path == '/site-locale':
            body = b'{"language":"en"}'
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            super().do_GET()


class SiteServer(ThreadingHTTPServer):
    request_queue_size = 64

    def handle_error(self, request, client_address):
        import sys
        if not isinstance(sys.exception(), (ConnectionError, TimeoutError)):
            super().handle_error(request, client_address)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--port", type=int, default=4188)
    args = parser.parse_args()
    if not (args.directory / "index.html").is_file():
        parser.error(f"No built site at {args.directory}")
    handler = partial(SiteHandler, directory=args.directory.resolve())
    with SiteServer(("127.0.0.1", args.port), handler) as server:
        print(f"Serving {args.directory} at http://127.0.0.1:{server.server_port}", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
