#!/usr/bin/env python3
"""Validate the shared directory-cover contract before publishing the site."""

import json
import struct
from pathlib import Path

import yaml

REPO = Path(__file__).resolve().parents[3]
DOCS = REPO / "public"
MAX_BYTES = 110 * 1024
EXPECTED_SIZE = (960, 540)


def load_catalog(section):
    path = DOCS.parent / "src/data/site" / ("tools.json" if section == "tools" else f"{section}.yml")
    data = json.loads(path.read_text(encoding="utf-8")) if section == "tools" else yaml.safe_load(path.read_text(encoding="utf-8"))
    return data[section]


def webp_size(path):
    raw = path.read_bytes()
    if len(raw) < 30 or raw[:4] != b"RIFF" or raw[8:12] != b"WEBP":
        return None
    chunk = raw[12:16]
    if chunk == b"VP8 ":
        if raw[23:26] != b"\x9d\x01\x2a":
            return None
        return (struct.unpack_from("<H", raw, 26)[0] & 0x3fff,
                struct.unpack_from("<H", raw, 28)[0] & 0x3fff)
    if chunk == b"VP8L" and raw[20] == 0x2f:
        bits = struct.unpack_from("<I", raw, 21)[0]
        return ((bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1)
    if chunk == b"VP8X":
        return (int.from_bytes(raw[24:27], "little") + 1,
                int.from_bytes(raw[27:30], "little") + 1)
    return None


def check_section(section, entries, covers):
    expected = set()
    for entry in entries:
        # Games that are also listed as tools deliberately reuse their tool cover.
        target_section = "tools" if section == "games" and entry.get("tool_id") else section
        expected.add((target_section, entry["id"]))
        copy = covers.get(target_section, {}).get(entry["id"])
        if not isinstance(copy, dict) or not all(str(copy.get(lang, "")).strip() for lang in ("en", "zh")):
            raise SystemExit(f"{section}/{entry['id']}: add English and Chinese cover alt text to src/data/site/directory_covers.json")

        path = DOCS / "img" / "catalog" / target_section / f"{entry['id']}.webp"
        if not path.is_file():
            raise SystemExit(f"{section}/{entry['id']}: missing {path.relative_to(REPO)}")
        if path.stat().st_size > MAX_BYTES:
            raise SystemExit(f"{path.relative_to(REPO)}: {path.stat().st_size} bytes exceeds {MAX_BYTES}-byte cover budget")
        dimensions = webp_size(path)
        if dimensions != EXPECTED_SIZE:
            raise SystemExit(f"{path.relative_to(REPO)}: expected 960x540 WebP, got {dimensions}")

    return expected


def main():
    covers = json.loads((DOCS.parent / "src/data/site" / "directory_covers.json").read_text(encoding="utf-8"))
    tools = load_catalog("tools")
    expected = check_section("tools", tools, covers)
    expected |= check_section("games", load_catalog("games"), covers)
    expected |= check_section("gyms", load_catalog("gyms"), covers)
    actual = {
        (section, path.stem)
        for section in ("tools", "games", "gyms")
        for path in (DOCS / "img" / "catalog" / section).glob("*.webp")
    }
    extras = actual - expected
    if extras:
        raise SystemExit(f"orphan directory covers: {sorted(extras)}")
    print(f"Directory covers passed: {len(tools)} tools, {len(load_catalog('games'))} games, {len(load_catalog('gyms'))} gyms; 960x540 WebP and <=110 KiB.")


if __name__ == "__main__":
    main()
