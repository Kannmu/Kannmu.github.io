#!/usr/bin/env python3
"""Validate one vector motif per catalog entry and reject screenshot-based card art."""
import json
import subprocess
from pathlib import Path
import yaml

REPO = Path(__file__).resolve().parents[3]
PUBLIC = REPO / "public"
DATA = REPO / "src/data/site"

def read(section):
    if section == "tools":
        return json.loads((DATA / "tools.json").read_text(encoding="utf-8"))["tools"]
    return yaml.safe_load((DATA / f"{section}.yml").read_text(encoding="utf-8"))[section]

def main():
    catalogs = {section: read(section) for section in ("tools", "games", "gyms")}
    registry = json.loads((DATA / "directory_illustrations.json").read_text(encoding="utf-8"))
    expected = {section: {entry["id"] for entry in entries} for section, entries in catalogs.items()}
    if expected["tools"] & expected["games"]:
        raise SystemExit(f"Tool and Game IDs must remain disjoint: {sorted(expected['tools'] & expected['games'])}")
    for section, ids in expected.items():
        actual = set(registry.get(section, {}))
        if actual != ids:
            raise SystemExit(f"{section}: missing={sorted(ids - actual)}, orphan={sorted(actual - ids)}")
    for section, motifs in registry.items():
        for entry_id, motif in motifs.items():
            if not isinstance(motif, str) or not motif:
                raise SystemExit(f"{section}/{entry_id}: register one motif name")
    result = subprocess.run([
        "node", "--input-type=module", "-e",
        "import {catalogMotifs} from './src/lib/directory-illustrations.mjs'; console.log(JSON.stringify(catalogMotifs))",
    ], cwd=REPO, check=True, capture_output=True, text=True)
    valid = set(json.loads(result.stdout.strip().splitlines()[-1]))
    bad = [(section, entry_id, motif) for section, items in registry.items()
           for entry_id, motif in items.items() if motif not in valid]
    if bad:
        raise SystemExit(f"Unknown vector motifs: {bad}")
    stale = [path.relative_to(REPO).as_posix() for path in (PUBLIC / "img/catalog").rglob("*")
             if path.is_file() and path.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp", ".avif"}]
    if stale:
        raise SystemExit(f"Raster directory artwork is no longer used; remove it: {stale[:12]}")
    print(f"Catalog illustrations passed: {sum(map(len, expected.values()))} entries, {len(valid)} shared vector motifs; no screenshot assets.")

if __name__ == "__main__":
    main()
