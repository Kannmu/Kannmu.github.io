#!/usr/bin/env python3
"""Independent image-byte SHA audit; never loads blind labels, pixels or models.

The only candidate-specific information returned to the sampler is a digest it
already selected if it intersects the immutable blind sets. This program never
writes per-image blind membership, paths, or hashes to the train directory.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import re

from common import (SHA256, file_sha, frozen_bytes, json_file, require_private_root,
                    train_rows)

WORK = Path('Work/KannmuCulling')
AVT = Path('Temp/kannmu-culling-aesthetic-20261207/data/avt/v1')
AVT_LIST = AVT / 'test_images.jsonl'
AVT_LOCK = AVT / 'split-lock.json'
COMMONS = WORK / 'full-20261207/cnn/ref-external-80/rows.jsonl'
COMMONS_SOURCE = Path('Temp/kannmu-culling-data-20261207/external-challenge-v1/manifest.jsonl')
EXCLUDED = WORK / 'e2e-20261207/overlap.private.json'
KONIQ_IMAGES = WORK / 'full-20261207/data/koniq10k/images'
PINS = {
    AVT_LIST: '6b5c6bee5a8fe691b57c99824844802fddc4492b9888063bafe45724c7c66e0d',
    AVT_LOCK: 'b9661b292d8b3bf2190c34fc9d87b42bc2770d3a4ea01585685dc85347fc3c0c',
    COMMONS: 'c7bef3e86cdeba797d70d070b09a34cb4051a3a7982e8d05b3b4b9e1f65a272d',
    COMMONS_SOURCE: 'feed42d81556ff1bc7215ed359b476e2b6a9b055e360b52ce5493d707202de69',
    EXCLUDED: 'f2bbaedbeaeb2e14dc18fb14b4aa76fe843a4921bab4ba3ae802e0413d11b1a8',
}
COUNTS = {'avt': 175, 'commons_test': 69, 'koniq10k': 10_073}
STRING = r'"(?:[^"\\]|\\.)*"'
TOKENS = re.compile(STRING + r'|[{}\[\]:,]')
STRING_VALUE = re.compile(r'\s*:\s*(' + STRING + ')')


def project(text: str, selected: frozenset[str]) -> tuple[set[str], dict[str, str]]:
    """Scan pinned JSON object syntax; decode requested strings and key names only.

    Skips every other scalar/array/object value; in particular this never
    parses legacy label fields, MOS, overlap reasons, or nested metadata.
    Uses no truth file, and checks pins before touching a membership projection.
    """
    depth, key_next, names, values = 0, False, set(), {}
    for match in TOKENS.finditer(text):
        token = match.group()
        if token in ('{', '['):
            if depth == 0:
                if token != '{' or names:
                    raise ValueError('expected one projected object')
                key_next = True
            depth += 1
        elif token in ('}', ']'):
            depth -= 1
        elif depth == 1:
            if token == ',':
                key_next = True
            elif token.startswith('"') and key_next:
                name = json.loads(token)
                if name in names:
                    raise ValueError('duplicate key in pinned membership projection')
                names.add(name)
                key_next = False
                if name in selected:
                    value = STRING_VALUE.match(text, match.end())
                    if value is None:
                        raise ValueError(f'not a string in pinned membership projection: {name}')
                    values[name] = json.loads(value[1])
    if depth or set(values) != selected:
        raise ValueError('incomplete pinned membership projection')
    return names, values


def rows(home: Path, relative: Path, *fields: str):
    text = frozen_bytes(home / relative, PINS[relative]).decode('UTF-8-sig')
    return [project(line, frozenset(fields))[1] for line in text.splitlines() if line.strip()]


def cohort_sha(rows: list[tuple[str, str]]) -> str:
    canonical = ''.join(f'{ident}\t{sha}\n' for ident, sha in sorted(rows))
    return hashlib.sha256(canonical.encode('UTF-8')).hexdigest()


def image_hash(home: Path, path: Path) -> str:
    if not path.is_relative_to(home) or path.suffix.lower() not in ('.jpg', '.jpeg', '.png', '.webp'):
        raise ValueError('invalid path in pinned blind reference membership')
    return file_sha(path)  # encoded file bytes only; no decoded pixels or metadata


def freeze_references(home: Path) -> dict[str, list[tuple[str, str]]]:
    # The lock itself contains provenance hashes, not labels. Use only its pin
    # and the pin on the image-only manifest; do not open AVT sealed/test.jsonl.
    if file_sha(home / AVT_LOCK) != PINS[AVT_LOCK]:
        raise ValueError('AVT fixed split lock changed')
    excluded, _ = project(frozen_bytes(home / EXCLUDED, PINS[EXCLUDED]).decode('UTF-8'), frozenset())
    if len(excluded) != 11:
        raise ValueError('expected exactly 11 prior immutable exclusions')
    avt = rows(home, AVT_LIST, 'id', 'path')
    commons = rows(home, COMMONS, 'id', 'path', 'bytes_sha256')
    commons_source = {item['source_id']: item['sha256'] for item in rows(home, COMMONS_SOURCE, 'source_id', 'sha256')}
    if (len(commons) != 80 or len(commons_source) != 80 or set(commons_source) != {item['id'] for item in commons}
            or {item['id'] for item in commons} & excluded != excluded):
        raise ValueError('Commons reference identity and prior fixed exclusion set disagree')
    result = {'avt': [], 'commons_test': [], 'koniq10k': []}
    for record in avt:
        if record['id'] not in excluded:
            result['avt'].append((record['id'], image_hash(home, Path(record['path']))))
    for record in commons:
        ident = record['id']
        if ident not in excluded:
            sha = image_hash(home, Path(record['path']))
            if sha != record['bytes_sha256'] or sha != commons_source[ident]:
                raise ValueError('retained Commons encoded bytes differ from both pinned identities')
            result['commons_test'].append((ident, sha))
    candidates = sorted((home / KONIQ_IMAGES).glob('*.jpg'))
    if any(not re.fullmatch(r'[1-9][0-9]*', path.stem) for path in candidates):
        raise ValueError('unexpected path in pinned KonIQ JPEG cache')
    for path in candidates:
        result['koniq10k'].append((path.stem, image_hash(home, path)))
    for domain, records in result.items():
        if len(records) != COUNTS[domain] or any(len(set(vals)) != COUNTS[domain] for vals in zip(*records)):
            raise ValueError(f'blind reference digest membership {domain} did not match fixed unique count')
    return result


def audit(candidate: Path, home: Path, *, qa_root: Path | None = None) -> dict:
    candidate_sha = file_sha(candidate)
    training = train_rows(candidate)
    allowed_domains = {'unsplash-lite', 'coco-casual'}
    if qa_root is not None:
        allowed_domains.add('qa-nonblind')
    if not training or any(row['domain'] not in allowed_domains or not SHA256.fullmatch(row['sha256']) for row in training):
        raise ValueError('invalid candidate domain or file hash in training/QA manifest')
    if qa_root is not None:
        approved = (qa_root, home / 'Work/LiveCrop/Datasets/Unsplash',
                    home / WORK / 'e2e-20261207/recovery', home / WORK / 'full-20261207/corpus/recovered',
                    home / 'Temp/kannmu-culling-full-20261207/corpus/recovered',
                    home / 'Temp/kannmu-culling-full-20261207/cnn/lite-repair-a/images')
        for row in training:
            path = Path(row['path'])
            if not any(path.is_relative_to(base) for base in approved) or image_hash(home, path) != row['sha256']:
                raise ValueError('QA candidate path or encoded bytes are not bound to allowed membership')
    if candidate_sha != file_sha(candidate):
        raise ValueError('candidate manifest modified during overlap preflight')
    selected = {row['sha256'] for row in training}
    references = freeze_references(home)
    intersections = {name: sorted(selected.intersection(sha for _, sha in records)) for name, records in references.items()}
    return dict(candidate_manifest_sha256=candidate_sha,
                intersections={name: len(matching) for name, matching in intersections.items()},
                rejected_candidate_sha256=sorted({sha for matching in intersections.values() for sha in matching}),
                references={name: dict(files=len(records), image_membership_sha256=cohort_sha(records))
                            for name, records in references.items()},
                source_pins={str(path): sha for path, sha in PINS.items()},
                candidate_encoded_bytes_rehashed=qa_root is not None,
                blind_input_access='image-byte SHA-256 and locked membership fields only')


def main():
    os.umask(0o077)
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('private_experiment', type=Path)
    cli.add_argument('candidate_manifest', type=Path)
    cli.add_argument('output_receipt', type=Path)
    cli.add_argument('--qa', action='store_true', help='allow qa-nonblind rows, with full-file SHA rehash and path checks')
    args = cli.parse_args()
    root = require_private_root(args.private_experiment)
    candidate = args.candidate_manifest.resolve(strict=True)
    output = args.output_receipt.resolve()
    if not all(path.is_relative_to(root) for path in (candidate, output)):
        raise ValueError('receipts and candidate manifests must remain private')
    result = audit(candidate, Path.home().resolve(strict=True), qa_root=root if args.qa else None)
    json_file(output, result)
    print('Independent SHA-only intersections:', result['intersections'], flush=True)


if __name__ == '__main__':
    main()
