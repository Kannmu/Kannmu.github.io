#!/usr/bin/env python3
"""Probe the production Cache Rules and MCP transport without credentials."""

import json
import time
from urllib.request import Request, urlopen


ORIGIN = "https://kannmu.com"
OFFLINE = "application/vnd.kannmu.offline-html"


def fetch(path, *, origin=ORIGIN, accept="*/*", headers=None, message=None):
    headers = {"Accept": accept, "User-Agent": "Kannmu edge smoke/1", **(headers or {})}
    payload = None
    label = f"{path} [{accept}]"
    if message is not None:
        headers["Content-Type"] = "application/json"
        payload = json.dumps({"jsonrpc": "2.0", "id": 1, **message}).encode()
        label = f"{path} {message['method']} {message.get('params', {}).get('name', '')}"
    start = time.monotonic()
    with urlopen(Request(origin + path, data=payload, headers=headers), timeout=12) as response:
        ttfb = time.monotonic() - start
        body = response.read()
        fields = response.headers
        cache = fields.get("CF-Cache-Status", "-").upper()
        print(f"{origin}{label} {response.status} {cache} age={fields.get('Age', '-')} "
              f"TTFB={ttfb:.3f}s total={time.monotonic() - start:.3f}s", flush=True)
        assert response.status == 200, label
    return body, fields, cache


def warm(path, *media):
    for _ in range(3):
        body, headers, cache = fetch(path, accept=media[0] if media[0] == "text/html" else "*/*")
        assert headers.get_content_type().startswith(media), (path, headers.get_content_type())
        if cache == "HIT":
            return body, headers
    raise AssertionError(f"No edge HIT for {path}")


def uncached(headers, cache):
    assert "no-store" in headers.get("Cache-Control", ""), headers.get("Cache-Control")
    assert cache not in {"HIT", "STALE", "UPDATING", "REVALIDATED"}, cache


def main():
    for path in ("/", "/zh/", "/offline", "/tools/pholo/zh/"):
        _, headers = warm(path, "text/html")
        assert "max-age=0" in headers.get("Cache-Control", ""), path

    for media in ("text/markdown", "application/json", OFFLINE):
        body, headers, cache = fetch("/", accept=media)
        assert headers.get_content_type() == media, (media, headers.get_content_type())
        uncached(headers, cache)
        if media == "application/json":
            assert json.loads(body)["url"] == ORIGIN + "/"
        elif media == OFFLINE:
            assert b"<!doctype html" in body[:128].lower()
        else:
            assert headers.get("X-Markdown-Tokens", "").isdigit()

    body, headers, cache = fetch("/", accept="text/html", headers={"Sec-Fetch-Mode": "navigate"})
    assert cache == "HIT" and headers.get_content_type() == "text/html"
    assert b"<!doctype html" in body[:128].lower() and b"/apple-touch-icon.png" in body
    for request_headers in ({"Cookie": "edge_probe=yes"}, {"Authorization": "Bearer public-edge-probe"}):
        _, headers, cache = fetch("/", accept="text/html", headers=request_headers)
        assert headers.get_content_type() == "text/html"
        assert cache not in {"HIT", "STALE", "UPDATING", "REVALIDATED"}, cache
        assert not headers.get("CDN-Cache-Control"), headers.get("CDN-Cache-Control")
    _, headers, cache = fetch("/site-locale", accept="application/json")
    uncached(headers, cache)
    _, headers, cache = fetch("/sw.js")
    assert "no-cache" in headers.get("Cache-Control", "") and cache != "HIT"
    warm("/favicon.ico", "image/")
    icon, _ = warm("/apple-touch-icon.png", "image/png")
    alias, _ = warm("/apple-touch-icon-precomposed.png", "image/png")
    assert icon == alias and icon.startswith(b"\x89PNG\r\n\x1a\n")
    warm("/assets/fonts/archivo-latin-wdth-normal.woff2", "font/")
    warm("/js/site-sound.mjs", "application/javascript", "text/javascript")
    contact, _, _ = fetch("/contact/", accept="text/html")
    assert b'mailto:' in contact and b'/cdn-cgi/l/email-protection' not in contact

    probes = [
        {"method": "ping"}, {"method": "tools/list"},
        {"method": "tools/call", "params": {"name": "search_public_tools", "arguments": {"query": "camera", "limit": 2}}},
        {"method": "tools/call", "params": {"name": "search_paper_status", "arguments": {"query": "cancer", "limit": 2}}},
    ]
    for origin in (ORIGIN, "https://mcp.kannmu.com"):
        for message in probes:
            data, headers, cache = fetch("/mcp", origin=origin, accept="application/json, text/event-stream", message=message)
            result = json.loads(data)
            uncached(headers, cache)
            assert result.get("id") == 1 and "result" in result and not result["result"].get("isError"), result


if __name__ == "__main__":
    main()
