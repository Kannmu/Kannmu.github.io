#!/usr/bin/env python3
"""Check Auto ads coverage and reject manual AdSense markup in a static site artifact."""

import argparse
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

import yaml

REPO = Path(__file__).resolve().parents[3]
# Non-content screens, consent disclosures, private and immersive workspaces.
AD_FREE = {
    'games/skyrim-interiors/index.html', 'games/skyrim-interiors/zh/index.html',
    'games/tidekeep/index.html', 'games/tidekeep/zh/index.html',
    'games/understill/index.html', 'games/understill/zh/index.html',
    'games/still-tide/index.html', 'games/still-tide/zh/index.html',
    'games/ladder-moon/index.html', 'games/ladder-moon/zh/index.html',
    'games/desert-forest/index.html', 'games/desert-forest/zh/index.html',
    'games/skyloom/index.html', 'games/skyloom/zh/index.html',
    'games/white-vault/index.html', 'games/white-vault/zh/index.html',
    '404.html', 'zh/404.html', 'offline.html', 'zh/offline.html',
    'feed/index.html', 'zh/feed/index.html', 'gyms/wfc-spatial/runner.html',
    'privacy/index.html', 'zh/privacy/index.html',
    'games/strata-courts/index.html', 'games/strata-courts/zh/index.html',
    'games/tactile-field/index.html', 'games/tactile-field/zh/index.html',
    'tools/caupa-demo/index.html', 'tools/caupa-demo/zh/index.html',
    'tools/infinite-jazz/index.html', 'tools/infinite-jazz/zh/index.html',
    'tools/infinite-radio/index.html', 'tools/infinite-radio/zh/index.html',
    'tools/screen-recorder/index.html', 'tools/screen-recorder/zh/index.html',
    'tools/kannmu-stash/index.html', 'tools/kannmu-stash/zh/index.html',
}
RETIRED_ASSETS = ('css/ads.css', 'js/manual-ads.js')
MANUAL_MARKER = re.compile(r'\b(?:adsbygoogle|enable_page_level_ads)\b')


class AdMarkup(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.in_head = False
        self.in_inline_script = False
        self.redirect = False
        self.manual = False
        self.accounts = []
        self.runtimes = []
        self.online_marker = False
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        online_only, self.online_marker = self.online_marker, False
        if tag == 'head':
            self.in_head = True
        if tag == 'meta':
            if (attrs.get('http-equiv') or '').lower() == 'refresh':
                self.redirect = True
            if attrs.get('name') == 'google-adsense-account':
                self.accounts.append((self.in_head, attrs.get('content')))
        if tag == 'script':
            src = attrs.get('src') or ''
            self.in_inline_script = not src
            if urlsplit(src).path.endswith('/adsbygoogle.js'):
                self.runtimes.append((self.in_head, online_only, attrs))
        if ({'data-ad-slot', 'data-ad-client', 'data-manual-ad'} & attrs.keys()
                or 'adsbygoogle' in (attrs.get('class') or '').split()
                or any(urlsplit(attrs.get(key) or '').path.lstrip('/') in RETIRED_ASSETS for key in ('src', 'href'))):
            self.manual = True

    def handle_comment(self, data):
        self.online_marker = data == 'online-only'

    def handle_data(self, data):
        if data.strip():
            self.online_marker = False
        if self.in_inline_script and MANUAL_MARKER.search(data):
            self.manual = True

    def handle_endtag(self, tag):
        if tag == 'head':
            self.in_head = False
        if tag == 'script':
            self.in_inline_script = False


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('site', type=Path)
    parser.add_argument('--config', type=Path, action='append', default=[], help='Site config overrides used for this build.')
    args = parser.parse_args()
    config = yaml.safe_load((REPO / 'src/data/site.yml').read_text(encoding='utf-8'))
    for path in args.config:
        config.update(yaml.safe_load(path.read_text(encoding='utf-8')))
    publisher = config['adsense_publisher']
    if not re.fullmatch(r'ca-pub-\d{16}', publisher):
        parser.error('Invalid AdSense publisher ID')
    ads_line = f'google.com, {publisher.removeprefix("ca-")}, DIRECT'
    ads_txt = args.site / 'ads.txt'
    if not ads_txt.is_file() or not any(line.startswith(ads_line + ',') for line in ads_txt.read_text(encoding='utf-8').splitlines()):
        parser.error('ads.txt does not authorize the configured Google publisher')

    enabled = config.get('adsense_auto_ads') is True
    ad_src = f'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={publisher}'
    errors = [f'{asset}: retired manual-ad asset was published' for asset in RETIRED_ASSETS if (args.site / asset).exists()]
    total = eligible = 0
    for path in sorted(args.site.rglob('*.html')):
        total += 1
        route = path.relative_to(args.site).as_posix()
        doc = AdMarkup(path.read_text(encoding='utf-8-sig'))
        allowed = route not in AD_FREE and not doc.redirect
        eligible += allowed
        if doc.manual:
            errors.append(f'{route}: contains retired manual ad markup')
        if (allowed or doc.accounts) and doc.accounts != [(True, publisher)]:
            errors.append(f'{route}: expected exactly one matching publisher verification tag in <head>')
        if allowed and enabled:
            if len(doc.runtimes) != 1:
                errors.append(f'{route}: expected one Auto ads script, found {len(doc.runtimes)}')
                continue
            in_head, online_only, attrs = doc.runtimes[0]
            if not (in_head and online_only and attrs.get('src') == ad_src and 'async' in attrs
                    and attrs.get('crossorigin') == 'anonymous' and attrs.get('fetchpriority') == 'low'
                    and attrs.get('referrerpolicy') == 'strict-origin-when-cross-origin'
                    and attrs.get('type') in (None, 'text/javascript')):
                errors.append(f'{route}: invalid AdSense loader in <head>')
        elif doc.runtimes:
            errors.append(f'{route}: unexpected Auto ads loader in ad-free output')
    if not eligible:
        errors.append('No eligible HTML pages found')
    if errors:
        parser.exit(1, '\n'.join(errors) + '\n')
    print(f'Checked {total} HTML pages: {eligible if enabled else 0} Auto ads loaders, '
          f'{eligible} eligible pages, no manual ad units.')


if __name__ == '__main__':
    main()
