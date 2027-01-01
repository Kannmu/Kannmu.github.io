"""Serve deterministic, local gallery media in loopback browser regressions."""

import json
from pathlib import Path
import re
from urllib.parse import urlsplit

import yaml


ROOT = Path(__file__).resolve().parents[3]
SNAPSHOT = json.loads((ROOT / 'src/data/site/portfolio_photos.json').read_text(encoding='utf-8'))
IMAGE_FIXTURE = ROOT / 'tests/fixtures/gallery/photo.webp'
CONFIG = yaml.safe_load((ROOT / 'src/data/site.yml').read_text(encoding='utf-8'))
MEDIA_ORIGIN = CONFIG['photography_media_origin'].rstrip('/')
PHOTO_PATH = re.compile(r'/photos/[0-9a-f]{64}\.webp$')
CATALOG_URL = f'{MEDIA_ORIGIN}/catalog.json'


def is_loopback(base):
    return urlsplit(base).hostname in {'localhost', '127.0.0.1', '::1'}


def gallery_browser_args(base):
    # The rendered preconnect hint can otherwise open a socket without a routed request.
    return [f'--host-resolver-rules=MAP {urlsplit(MEDIA_ORIGIN).hostname} ~NOTFOUND'] if is_loopback(base) else []


class GalleryFixtures:
    """Fulfill only the configured R2 catalog and photo paths from local files."""

    def __init__(self, context, base, *, catalog=SNAPSHOT):
        self.catalog = catalog
        self.photo_paths = {
            variant['path']
            for entry in self.catalog
            for variant in (entry['full'], entry['thumb'])
        }
        self.unexpected = []
        if is_loopback(base):
            context.route(f'{MEDIA_ORIGIN}/**', self._route)

    def _route(self, route):
        request = route.request
        parsed = urlsplit(request.url)
        if request.method == 'GET' and request.url == CATALOG_URL and request.resource_type in {'fetch', 'xhr'}:
            route.fulfill(
                status=200,
                content_type='application/json',
                headers={'access-control-allow-origin': '*', 'cache-control': 'no-store'},
                body=json.dumps(self.catalog, ensure_ascii=False),
            )
            return
        if (request.method == 'GET' and not parsed.query and parsed.path in self.photo_paths
                and PHOTO_PATH.fullmatch(parsed.path) and request.resource_type in {'image', 'document'}):
            route.fulfill(
                status=200,
                path=str(IMAGE_FIXTURE),
                content_type='image/webp',
                headers={'access-control-allow-origin': '*', 'cache-control': 'no-store'},
            )
            return
        self.unexpected.append(f'{request.method} {request.url}')
        route.abort()

    def assert_clean(self):
        assert not self.unexpected, f'Unexpected gallery fixture requests: {self.unexpected}'


def assert_webp_response(response, url):
    assert response, f'No local gallery image response for {url}'
    content_type = response.headers.get('content-type', '').split(';')[0]
    assert response.ok and content_type == 'image/webp', (url, response.status, content_type)
