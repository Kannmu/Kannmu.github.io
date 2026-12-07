"""Frozen reference identity only. Opening data requires an allocated blind run."""
from __future__ import annotations

from dataclasses import dataclass
import math
from pathlib import Path
import re

from integrity import COUNTS, RUN_MARKER, Frozen, is_sha, json_strict, private_file, sha_bytes

# Mirrors the *structure and pins* maintained by minimal/data/sha_overlap.py
# and minimal/verify/stage_b.py. No historical predictions are inputs.
AVT = Path('Temp/kannmu-culling-aesthetic-20261207/data/avt/v1')
AVT_LIST = AVT / 'test_images.jsonl'
AVT_LOCK = AVT / 'split-lock.json'
AVT_TRUTH = AVT / 'sealed/test.jsonl'
COMMONS = Path('Work/KannmuCulling/full-20261207/cnn/ref-external-80/rows.jsonl')
COMMONS_SOURCE = Path('Temp/kannmu-culling-data-20261207/external-challenge-v1/manifest.jsonl')
EXCLUDED = Path('Work/KannmuCulling/e2e-20261207/overlap.private.json')
KONIQ_IMAGES = Path('Work/KannmuCulling/full-20261207/data/koniq10k/images')
KONIQ_TRUTH = KONIQ_IMAGES.parent / 'train-manifest.jsonl'
PINS = {
    AVT_LIST: '6b5c6bee5a8fe691b57c99824844802fddc4492b9888063bafe45724c7c66e0d',
    AVT_LOCK: 'b9661b292d8b3bf2190c34fc9d87b42bc2770d3a4ea01585685dc85347fc3c0c',
    COMMONS: 'c7bef3e86cdeba797d70d070b09a34cb4051a3a7982e8d05b3b4b9e1f65a272d',
    COMMONS_SOURCE: 'feed42d81556ff1bc7215ed359b476e2b6a9b055e360b52ce5493d707202de69',
    EXCLUDED: 'f2bbaedbeaeb2e14dc18fb14b4aa76fe843a4921bab4ba3ae802e0413d11b1a8',
    KONIQ_TRUTH: 'bf1e009bf3a8e4eae0aadbc80686294e584720bc4276bdcf1a1a86ad025561a1',
}
TOKENS = re.compile(r'"(?:[^"\\]|\\.)*"|[{}\[\],]')
STRING = r'"(?:[^"\\]|\\.)*"'
SOURCE_VALUES = ('source_id', 'sha256')
ID = re.compile(r'[A-Za-z0-9][A-Za-z0-9_.:-]*')


@dataclass(frozen=True)
class Photo:
    id: str
    path: Path
    group: str
    target: float
    encoded_sha256: str


def _reference_file(home, path):
    if not path.is_absolute() or not path.is_relative_to(home) or not path.is_file() or path.resolve(strict=True) != path:
        raise ValueError('Unapproved reference location or missing immutable file')
    return path


def _read_pinned(home, path, digest):
    raw = _reference_file(home, home / path).read_bytes()
    if not is_sha(digest) or sha_bytes(raw) != digest:
        raise ValueError(f'Original reference metadata SHA mismatch: {path.name}')
    return raw


def _index(rows, key):
    result = {}
    for r in rows:
        ident = r[key]
        if not isinstance(ident, str) or not ID.fullmatch(ident) or ident in result:
            raise ValueError('Malformed or repeated reference ID')
        result[ident] = r
    return result


def _top_keys(raw: bytes) -> dict[str, int]:
    """Return outer keys and their offsets, without decoding any value."""
    text = raw.decode('utf-8-sig')
    depth, key_next, out = 0, False, {}
    for m in TOKENS.finditer(text):
        token = m.group()
        if token in ('{', '['):
            if depth == 0:
                if token != '{' or out:
                    raise ValueError('Expected one pinned reference object')
                key_next = True
            depth += 1
        elif token in ('}', ']'):
            depth -= 1
        elif depth == 1:
            if token == ',':
                key_next = True
            elif token.startswith('"') and key_next:
                key = json_strict(token.encode())
                if key in out:
                    raise ValueError('Duplicate pinned reference key')
                out[key] = m.end()
                key_next = False
    if depth or not out:
        raise ValueError('Malformed pinned reference object')
    return out


def _source_projection(raw: bytes):
    text = raw.decode('utf-8-sig')
    values = {}
    for k, i in _top_keys(raw).items():
        if k not in SOURCE_VALUES:
            continue
        value = re.match(r'\s*:\s*(' + STRING + ')', text[i:])
        if not value:
            raise ValueError('Expected a string in pinned reference projection')
        values[k] = json_strict(value[1].encode())
    if set(values) != set(SOURCE_VALUES):
        raise ValueError('Incomplete prior Commons image-only provenance')
    return values


def _rows(raw):
    return [json_strict(line) for line in raw.splitlines() if line.strip()]


def cohort_sha(rows):
    """Same sorted ID-TAB-SHA-LF independent receipt format."""
    return sha_bytes(''.join(f'{photo.id}\t{photo.encoded_sha256}\n' for photo in sorted(rows, key=lambda x: x.id)).encode('utf-8'))


def _verify_membership(cohorts, receipt):
    if set(cohorts) != set(COUNTS) or set(receipt) != set(COUNTS):
        raise ValueError('No subset or alternative cohort permitted')
    for group, rows in cohorts.items():
        if (len(rows) != COUNTS[group] or len({r.id for r in rows}) != COUNTS[group]
                or len({r.encoded_sha256 for r in rows}) != COUNTS[group]
                or len({r.group for r in rows}) < 2 or receipt[group]['files'] != COUNTS[group]
                or cohort_sha(rows) != receipt[group]['image_membership_sha256']):
            raise ValueError(f'Unchanged original explicit membership is required: {group}')


def _photo(row_id, path, group, target, limits, digest):
    if (not isinstance(group, str) or not group or group != group.strip()
            or type(target) not in (int, float) or not math.isfinite(target) or not limits[0] <= target <= limits[1]
            or not is_sha(digest)):
        raise ValueError('Missing or invalid locked image group, target, or original SHA')
    return Photo(row_id, path, group, float(target), digest)


def open_blind_corpora(frozen: Frozen, *, attempt_sha256: str):
    """Open labels only after the persistent, matching, exclusive marker exists.

    Original expected image identities come from pinned manifests and the old
    independently hashed receipt. Actual encoded bytes are each rehashed on
    their only fetch, immediately before preparing/inferring all three models.
    """
    raw_attempt = private_file(frozen.root, RUN_MARKER).read_bytes()
    if sha_bytes(raw_attempt) != attempt_sha256:
        raise ValueError('Blind attempt marker changed before labels could be opened')
    attempt = json_strict(raw_attempt)
    if attempt['status'] != 'ALLOCATED_NEVER_RETRY' or attempt['release_lock_sha256'] != frozen.lock_sha256:
        raise ValueError('Persistent blind marker is not allocated to these exact bytes')
    home = Path.home().resolve(strict=True)
    exclusions = set(_top_keys(_read_pinned(home, EXCLUDED, PINS[EXCLUDED])))
    avt_idx = _index(_rows(_read_pinned(home, AVT_LIST, PINS[AVT_LIST])), 'id')
    common = _index(_rows(_read_pinned(home, COMMONS, PINS[COMMONS])), 'id')
    src_raw = _read_pinned(home, COMMONS_SOURCE, PINS[COMMONS_SOURCE])
    sources = _index([_source_projection(r) for r in src_raw.splitlines() if r.strip()], 'source_id')
    if len(exclusions) != 11 or len(common) != 80 or set(sources) != set(common) or not exclusions <= set(common):
        raise ValueError('Expected unchanged Commons deduplication membership, not another cohort')
    sealed = json_strict(_read_pinned(home, AVT_LOCK, PINS[AVT_LOCK]))['sha256']['sealed/test.jsonl']
    avt_truth = _index(_rows(_read_pinned(home, AVT_TRUTH, sealed)), 'id')
    koniq_truth = _index(_rows(_read_pinned(home, KONIQ_TRUTH, PINS[KONIQ_TRUTH])), 'id')
    if set(avt_truth) != set(avt_idx):
        raise ValueError('AVT image-only and sealed label membership must agree exactly')

    avt_rows = []
    for ident, row in sorted(avt_idx.items()):
        if ident in exclusions:
            continue
        label = avt_truth[ident]
        if (row['split'] != 'test' or row['domain'] != 'avt-pixabay_first50k'
                or any(row[k] != label[k] for k in ('path', 'domain', 'group', 'split'))):
            raise ValueError('Sealed AVT photos, groups or labels differ from the original held-out source')
        avt_rows.append(_photo(ident, Path(row['path']), row['group'], label['mos'], (0., 1.), label['metadata']['sha256']))

    common_rows = []
    for ident, row in sorted(common.items()):
        if ident in exclusions:
            continue
        y = row['y']
        if type(y) not in (int, float, bool) or y not in (0, 1) or sources[ident]['sha256'] != row['bytes_sha256']:
            raise ValueError('Invalid binary reference or changed Commons encoded image identity')
        common_rows.append(_photo(ident, Path(row['path']), row['group'], int(y), (0., 1.), row['bytes_sha256']))

    koniq_rows = []
    for ident, row in sorted(koniq_truth.items()):
        metadata = row['metadata']
        ident_photo = metadata['flickr_photo_id']
        if (not isinstance(ident_photo, str) or not re.fullmatch(r'[1-9][0-9]*', ident_photo)
                or ident != 'koniq10k:' + ident_photo or row['path'] != f'images/{ident_photo}.jpg'
                or not re.fullmatch(r'koniq10k:scene:[1-9][0-9]*', row['group'])):
            raise ValueError('Malformed original KonIQ study image/scene membership')
        koniq_rows.append(_photo(ident_photo, home / KONIQ_IMAGES / (ident_photo + '.jpg'), row['group'],
                                 metadata['mos_raw_1_5'], (1., 5.), metadata['image_sha256']))
    cohorts = {'avt': avt_rows, 'commons_test': common_rows, 'koniq10k': koniq_rows}
    _verify_membership(cohorts, frozen.receipt)
    truth_sha = {'avt': sealed, 'commons_test': PINS[COMMONS], 'koniq10k': PINS[KONIQ_TRUTH]}
    return home, cohorts, truth_sha


def load_photo_bytes(home: Path, photo: Photo):
    """Return exactly the bytes whose SHA is tied to the original receipt."""
    path = _reference_file(home, photo.path)
    if path.suffix.casefold() not in {'.jpg', '.jpeg', '.png', '.webp'}:
        raise ValueError('Original test image format not recognized')
    raw = path.read_bytes()
    if sha_bytes(raw) != photo.encoded_sha256:
        raise ValueError('Blind photo changed from independently verified membership')
    return raw
