#!/usr/bin/env python3
"""Import local portfolio photos as private-state-tracked WebP derivatives."""

import argparse
import hashlib
import io
import json
import math
import os
import re
import shutil
import sys
import tempfile
from collections import Counter, defaultdict
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

from PIL import Image, ImageCms, ImageDraw, ImageOps


ROOT = Path(__file__).resolve().parents[3]
DEFAULT_LEGACY_IMAGES = ROOT / "public" / 'img' / 'Backgrounds'
FULL_EDGE = 2400
THUMB_EDGE = 720
PUBLIC_HEADERS = (b'/photos/*\n'
                  b'  Cache-Control: public, max-age=31536000, immutable\n'
                  b'  X-Content-Type-Options: nosniff\n'
                  b'\n'
                  b'/catalog.json\n'
                  b'  Cache-Control: no-cache\n'
                  b'  Access-Control-Allow-Origin: *\n'
                  b'  X-Content-Type-Options: nosniff\n')
PREVIOUS_PUBLIC_HEADERS = (b'/photos/*\n'
                           b'  Cache-Control: public, max-age=86400, immutable\n'
                           b'  X-Content-Type-Options: nosniff\n'
                           b'\n'
                           b'/catalog.json\n'
                           b'  Cache-Control: no-cache\n'
                           b'  Access-Control-Allow-Origin: *\n'
                           b'  X-Content-Type-Options: nosniff\n')
LEGACY_PUBLIC_HEADERS = (b'/photos/*\n'
                         b'  Cache-Control: public, max-age=31536000, immutable\n'
                         b'  X-Content-Type-Options: nosniff\n')
NEAR_DISTANCE = 5
CONTACT_COLUMNS = 5
CONTACT_ROWS = 12
TILE_SIZE = (210, 166)
QUALITY_STEPS = (86, 84, 82, 80, 78, 76, 74, 72, 70, 68, 66, 64, 62, 60)
SRGB_PROFILE = ImageCms.createProfile('sRGB')
DCT_BASIS = tuple(
    tuple((math.sqrt(1 / 32) if k == 0 else math.sqrt(2 / 32))
          * math.cos(math.pi * (2 * x + 1) * k / 64) for x in range(32))
    for k in range(8)
)


def file_sha256(path):
    digest = hashlib.sha256()
    with path.open('rb') as source:
        for block in iter(lambda: source.read(1024 * 1024), b''):
            digest.update(block)
    return digest.hexdigest()


def pixel_fingerprint(image):
    digest = hashlib.sha256()
    digest.update(f'{image.width}x{image.height}:RGB\0'.encode('ascii'))
    digest.update(image.tobytes())
    return digest.hexdigest()


def perceptual_hash(image):
    small = ImageOps.fit(image.convert('L'), (32, 32), method=Image.Resampling.LANCZOS)
    pixels = list(small.getdata())
    rows = [pixels[y * 32:(y + 1) * 32] for y in range(32)]
    vertical = [[sum(DCT_BASIS[v][x] * rows[y][x] for x in range(32))
                 for y in range(32)] for v in range(8)]
    coefficients = [sum(vertical[v][y] * DCT_BASIS[u][y] for y in range(32))
                    for v in range(8) for u in range(8)]
    median_source = sorted(coefficients[1:])
    median = (median_source[31] + median_source[32]) / 2
    value = 0
    for coefficient in coefficients:
        value = (value << 1) | int(coefficient > median)
    return value


def exif_year(image):
    try:
        exif = image.getexif()
        exif_ifd = exif.get_ifd(34665)
        value = exif_ifd.get(36867) or exif.get(36867)
        if not value:
            return None
        parsed = datetime.strptime(str(value), '%Y:%m:%d %H:%M:%S')
        if 1900 <= parsed.year <= datetime.now().year:
            return parsed.year
    except (TypeError, ValueError, OSError):
        return None
    return None


def open_normalized(path, preview_size=None):
    with Image.open(path) as original:
        if preview_size:
            original.draft('RGB', preview_size)
        original.load()
        year = exif_year(original)
        icc = original.info.get('icc_profile')
        image = ImageOps.exif_transpose(original)
    status = 'assumed-srgb'
    if icc:
        try:
            input_profile = ImageCms.ImageCmsProfile(io.BytesIO(icc))
            image = ImageCms.profileToProfile(image, input_profile, SRGB_PROFILE, outputMode='RGB')
            status = 'converted-to-srgb'
        except (ImageCms.PyCMSError, OSError, ValueError):
            status = 'invalid-icc-assumed-srgb'
    return image.convert('RGB') if image.mode != 'RGB' else image, year, status


def output_dimensions(image, edge):
    scale = min(1.0, edge / max(image.size))
    return max(1, round(image.width * scale)), max(1, round(image.height * scale))


def save_variant(image, edge, source_size, stage_path):
    size = output_dimensions(image, edge)
    variant = image if size == image.size else image.resize(size, Image.Resampling.LANCZOS)
    chosen_quality = QUALITY_STEPS[-1]
    chosen_size = None
    for quality in QUALITY_STEPS:
        variant.save(stage_path, format='WEBP', quality=quality, method=6)
        encoded_size = stage_path.stat().st_size
        chosen_quality = quality
        chosen_size = encoded_size
        if encoded_size < source_size:
            break
    if chosen_size >= source_size:
        raise ValueError(f'WebP derivative is not smaller than source ({chosen_size} >= {source_size})')
    with Image.open(stage_path) as check:
        check.load()
        if check.size != size:
            raise ValueError(f'Encoded dimensions changed: expected {size}, got {check.size}')
        if check.info.keys() - {'loop', 'background', 'timestamp', 'duration'}:
            raise ValueError('Encoded WebP retained metadata')
    return {'sha256': file_sha256(stage_path), 'width': size[0], 'height': size[1],
            'bytes': chosen_size, 'quality': chosen_quality}


def collect_sources(legacy, legacy_dir, input_dirs):
    sources = []
    for entry in legacy:
        filename = entry['name']
        if Path(filename).suffix.lower() not in {'.jpg', '.jpeg'}:
            filename += '.jpg'
        source_path = legacy_dir / filename
        if not source_path.is_file():
            raise FileNotFoundError(f"Missing legacy portfolio image for {entry['id']}: {source_path}")
        sources.append({'path': source_path, 'kind': 'legacy', 'legacy_id': entry['id'],
                        'display': f"legacy:{filename}", 'expected': entry})
    for input_index, input_dir in enumerate(input_dirs, 1):
        label = 'batch' if len(input_dirs) == 1 else f'batch-{input_index}'
        candidates = sorted((path for path in input_dir.rglob('*')
                             if path.is_file() and path.suffix.lower() in {'.jpg', '.jpeg'}),
                            key=lambda path: (path.relative_to(input_dir).as_posix().casefold(),
                                              path.relative_to(input_dir).as_posix()))
        for path in candidates:
            sources.append({'path': path, 'kind': 'batch', 'legacy_id': None,
                            'display': f"{label}:{path.relative_to(input_dir).as_posix()}"})
    for number, source in enumerate(sources, 1):
        source['number'] = number
    return sources


def scan_sources(sources, old_assets):
    records = []
    malformed = []
    icc_statuses = Counter()
    raw_cache = {raw_sha: observation for asset in old_assets.values()
                 for raw_sha, observation in asset.get('observations', {}).items()}
    first_seen = {}
    for source in sources:
        path = source['path']
        try:
            raw_sha = file_sha256(path)
            observation = raw_cache.get(raw_sha)
            if observation is None:
                image, year, icc_status = open_normalized(path)
                observation = {'pixel_sha256': pixel_fingerprint(image), 'width': image.width,
                               'height': image.height, 'phash': perceptual_hash(image),
                               'year': year, 'icc_status': icc_status}
                raw_cache[raw_sha] = observation
                image.close()
            record = {**source, **observation, 'raw_sha256': raw_sha,
                      'raw_bytes': path.stat().st_size, 'raw_duplicate_of': first_seen.get(raw_sha)}
            first_seen.setdefault(raw_sha, source['number'])
            icc_statuses[observation['icc_status']] += 1
            records.append(record)
        except Exception as error:
            malformed.append({'number': source['number'], 'source': source['display'],
                              'error': f'{type(error).__name__}: {error}'})
    return records, malformed, icc_statuses, raw_cache


def group_records(records):
    groups = defaultdict(list)
    for record in records:
        groups[record['pixel_sha256']].append(record)
    return groups


def representative(group):
    return sorted(group, key=lambda item: (-item['raw_bytes'], item['raw_sha256'],
                                           item['display'].casefold()))[0]


def duplicate_analysis(groups, old_assets):
    exact = []
    representatives = []
    raw_sources = defaultdict(list)
    for pixel_sha, group in groups.items():
        rep = representative(group)
        representatives.append(rep)
        if len(group) > 1:
            exact.append({'pixel_sha256': pixel_sha, 'numbers': [item['number'] for item in group],
                          'sources': [item['display'] for item in group]})
    near = []
    ordered = sorted(representatives, key=lambda item: item['number'])
    for index, first in enumerate(ordered):
        for second in ordered[index + 1:]:
            distance = (first['phash'] ^ second['phash']).bit_count()
            if distance <= NEAR_DISTANCE:
                near.append({'first_number': first['number'], 'second_number': second['number'],
                             'first': first['display'], 'second': second['display'],
                             'distance': distance, 'first_pixel_sha256': first['pixel_sha256'],
                             'second_pixel_sha256': second['pixel_sha256']})
    current_pixels = set(groups)
    prior = []
    for asset in old_assets.values():
        if asset.get('pixel_sha256') in current_pixels or not isinstance(asset.get('phash'), str):
            continue
        try:
            old_hash = int(asset['phash'], 16)
        except ValueError:
            continue
        for record in representatives:
            distance = (record['phash'] ^ old_hash).bit_count()
            if distance <= NEAR_DISTANCE:
                prior.append({'first_number': record['number'], 'second_number': None,
                              'first': record['display'], 'second': f"prior:{asset['id']}",
                              'prior_asset_id': asset['id'], 'distance': distance,
                              'first_pixel_sha256': record['pixel_sha256'],
                              'second_pixel_sha256': asset['pixel_sha256']})
    return exact, near + prior, representatives


def save_contact_sheets(records, duplicate_pairs, review_dir, old_assets, output_dir,
                        private_assets=None):
    contact_dir = review_dir / 'contact-sheets'
    contact_dir.mkdir(parents=True, exist_ok=True)
    width = CONTACT_COLUMNS * TILE_SIZE[0]
    height = CONTACT_ROWS * TILE_SIZE[1]
    sheets = []
    mapping = []
    per_sheet = CONTACT_COLUMNS * CONTACT_ROWS
    for start in range(0, len(records), per_sheet):
        page_records = records[start:start + per_sheet]
        sheet_number = start // per_sheet + 1
        sheet = Image.new('RGB', (width, height), '#f2f2f2')
        draw = ImageDraw.Draw(sheet)
        for local_index, record in enumerate(page_records):
            column, row = local_index % CONTACT_COLUMNS, local_index // CONTACT_COLUMNS
            x, y = column * TILE_SIZE[0], row * TILE_SIZE[1]
            try:
                image, _, _ = open_normalized(record['path'], (420, 252))
                image.thumbnail((TILE_SIZE[0] - 12, 126), Image.Resampling.LANCZOS)
                sheet.paste(image, (x + (TILE_SIZE[0] - image.width) // 2, y + 4))
                image.close()
            except Exception:
                draw.rectangle((x + 8, y + 8, x + TILE_SIZE[0] - 8, y + 124), fill='#d0d0d0')
            label = f"#{record['number']:04d} {record['kind']}"
            draw.text((x + 5, y + 132), label, fill='#111111')
            draw.text((x + 5, y + 147), record.get('legacy_id') or record['display'][:28], fill='#333333')
            pixel_sha = record.get('pixel_sha256')
            mapping.append({'number': record['number'], 'kind': record['kind'],
                            'legacy_id': record.get('legacy_id'), 'source': record['display'],
                            'pixel_sha256': pixel_sha,
                            'asset_id': f'photo-{pixel_sha}' if pixel_sha else None})
        sheet_path = contact_dir / f'photos-{sheet_number:02d}.jpg'
        sheet.save(sheet_path, format='JPEG', quality=88, optimize=True)
        sheets.append(str(sheet_path))
    duplicate_sheets = []
    pair_mapping = []
    if duplicate_pairs:
        pair_capacity = 5
        for start in range(0, len(duplicate_pairs), pair_capacity):
            page_pairs = duplicate_pairs[start:start + pair_capacity]
            sheet = Image.new('RGB', (1300, 5 * 170), '#f2f2f2')
            draw = ImageDraw.Draw(sheet)
            number_lookup = {record['number']: record for record in records}
            for offset, pair in enumerate(page_pairs):
                row = offset
                x0, y0 = 0, row * 170
                for side, key, x in (('A', 'first_number', x0), ('B', 'second_number', 500)):
                    number = pair[key]
                    if number is None:
                        prior = old_assets[pair['prior_asset_id']]
                        image_path = output_dir / f"{prior['full']['sha256']}.webp"
                        if not image_path.exists() and private_assets:
                            image_path = private_assets / image_path.name
                        label = f"prior:{pair['prior_asset_id']}"
                    else:
                        record = number_lookup[number]
                        image_path = record['path']
                        label = f"#{number:04d} {record['display']}"
                    image, _, _ = open_normalized(image_path, (460, 276))
                    image.thumbnail((230, 138), Image.Resampling.LANCZOS)
                    sheet.paste(image, (x + 5, y0 + 3))
                    image.close()
                    draw.text((x + 242, y0 + 6), side, fill='#111111')
                    draw.text((x + 242, y0 + 24), label[:35], fill='#333333')
                match = 'exact pixels' if pair.get('exact_pixel_match') else f"pHash {pair['distance']}"
                draw.text((1005, y0 + 6), match, fill='#111111')
                draw.text((1005, y0 + 25), f"pair {start + offset + 1}", fill='#333333')
                pair_mapping.append({'pair': start + offset + 1, **pair})
            sheet_path = contact_dir / f'duplicate-pairs-{start // pair_capacity + 1:02d}.jpg'
            sheet.save(sheet_path, format='JPEG', quality=90, optimize=True)
            duplicate_sheets.append(str(sheet_path))
    (contact_dir / 'number-mapping.json').write_text(
        json.dumps(mapping, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    (contact_dir / 'duplicate-pair-mapping.json').write_text(
        json.dumps(pair_mapping, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return sheets, duplicate_sheets, str(contact_dir / 'number-mapping.json'), str(
        contact_dir / 'duplicate-pair-mapping.json')


def update_number_mapping(review_dir, legacy_rows, manifest, decisions):
    mapping_path = review_dir / 'contact-sheets' / 'number-mapping.json'
    if not mapping_path.is_file():
        return None
    mapping = json.loads(mapping_path.read_text(encoding='utf-8'))
    published = defaultdict(list)
    replacements = decisions.get('replace_legacy', {})
    for row in legacy_rows:
        published[row['asset_id']].append(row['id'])
        replacement = replacements.get(row['id'])
        if replacement and replacement != row['asset_id']:
            published[replacement].append(row['id'])
    for entry in manifest:
        if entry['id'].startswith('photo-'):
            published[entry['id']].append(entry['id'])
    for row in mapping:
        asset_id = row.get('asset_id')
        if asset_id is None and row.get('pixel_sha256'):
            asset_id = f"photo-{row['pixel_sha256']}"
            row['asset_id'] = asset_id
        row['public_ids'] = published.get(asset_id, [])
    write_atomic(mapping_path, (json.dumps(mapping, ensure_ascii=False, indent=2) + '\n').encode('utf-8'))
    return str(mapping_path)


def variant_public(variant):
    return {'path': f"/photos/{variant['sha256']}.webp", 'width': variant['width'],
            'height': variant['height']}


def public_entry(asset, item_id, alt=None):
    result = {'id': item_id}
    if asset.get('year'):
        result['year'] = asset['year']
    if isinstance(alt, dict):
        descriptions = {key: alt[key] for key in ('en', 'zh')
                        if isinstance(alt.get(key), str) and alt[key].strip()}
        if descriptions:
            result['alt'] = descriptions
    result['full'] = variant_public(asset['full'])
    result['thumb'] = variant_public(asset['thumb'])
    return result


def set_capture_year(asset):
    years = {observation['year'] for observation in asset['observations'].values()
             if observation['year'] is not None}
    if len(years) == 1:
        asset['year'] = years.pop()
    else:
        asset.pop('year', None)


def verify_output_file(path, expected_sha):
    if not path.is_file() or file_sha256(path) != expected_sha:
        raise ValueError(f'Existing content-addressed output is missing or corrupted: {path}')


def write_atomic(path, content):
    if path.is_file() and path.read_bytes() == content:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    handle, temp_name = tempfile.mkstemp(prefix=f'.{path.name}.', suffix='.tmp', dir=path.parent)
    try:
        with os.fdopen(handle, 'wb') as target:
            target.write(content)
            target.flush()
            os.fsync(target.fileno())
        os.replace(temp_name, path)
    finally:
        if os.path.exists(temp_name):
            os.unlink(temp_name)


def known_variants(assets):
    return {f"{asset[key]['sha256']}.webp" for asset in assets.values() for key in ('full', 'thumb')}


def check_upload_root(output_dir, known):
    """Never accept originals, private state, or unknown files in the upload root."""
    if not output_dir.parent.exists():
        return
    for item in output_dir.parent.iterdir():
        if not item.is_symlink():
            if item == output_dir and item.is_dir():
                for photo in item.iterdir():
                    if photo.is_symlink() or not photo.is_file() or photo.name not in known:
                        raise ValueError(f'Unexpected file in upload photo directory: {photo}')
                continue
            if item.name == '_headers' and item.is_file() and item.read_bytes() in (
                PUBLIC_HEADERS, PREVIOUS_PUBLIC_HEADERS, LEGACY_PUBLIC_HEADERS
            ):
                continue
            if item.name == 'catalog.json' and item.is_file():
                try:
                    catalog = json.loads(item.read_text(encoding='utf-8'))
                except (OSError, UnicodeError, json.JSONDecodeError) as error:
                    raise ValueError(f'Invalid public photo catalog: {item}') from error
                if isinstance(catalog, list) and all(
                    isinstance(entry, dict) and
                    all(isinstance(entry.get(key), dict) and
                        re.fullmatch(r'/photos/[0-9a-f]{64}\.webp', entry[key].get('path', ''))
                        for key in ('full', 'thumb'))
                    for entry in catalog
                ):
                    continue
                raise ValueError(f'Invalid public photo catalog: {item}')
        raise ValueError(f'Unexpected file or directory in upload root: {item}')


def publish_variants(manifest, assets, output_dir, private_assets, staged_assets):
    listed = {Path(entry[key]['path']).name for entry in manifest for key in ('full', 'thumb')}
    known = known_variants(assets)
    for filename in sorted(known):
        is_listed = filename in listed
        destination = (output_dir if is_listed else private_assets) / filename
        staged = staged_assets / filename
        alternate = (private_assets if is_listed else output_dir) / filename
        digest = destination.stem
        if destination.is_file():
            verify_output_file(destination, digest)
        elif staged.is_file() and is_listed:
            os.replace(staged, destination)
        else:
            source = staged if staged.is_file() else alternate
            verify_output_file(source, digest)
            write_atomic(destination, source.read_bytes())
    return sorted(known - listed)


@contextmanager
def state_lock(state_path):
    state_path.parent.mkdir(parents=True, exist_ok=True)
    lock_path = state_path.with_suffix(state_path.suffix + '.lock')
    with lock_path.open('a+b') as handle:
        if os.name == 'nt':
            import msvcrt
            if handle.tell() == 0 and handle.seek(0, os.SEEK_END) == 0:
                handle.write(b'0')
                handle.flush()
            handle.seek(0)
            try:
                msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
            except OSError as error:
                raise RuntimeError('Another importer is using this private state') from error
        else:
            import fcntl
            try:
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError as error:
                raise RuntimeError('Another importer is using this private state') from error
        yield


def apply_review(decisions, legacy_rows, assets):
    if not isinstance(decisions, dict) or set(decisions) - {'replace_legacy', 'exclude'}:
        raise ValueError('Review decisions support only replace_legacy and exclude')
    replacements = decisions.get('replace_legacy', {})
    exclusions = decisions.get('exclude', [])
    if not isinstance(replacements, dict) or not isinstance(exclusions, list):
        raise ValueError('replace_legacy must be an object and exclude must be an array')
    legacy_ids = {row['id'] for row in legacy_rows}
    if set(replacements) - legacy_ids:
        raise ValueError('Review replacements must name seeded legacy ids')
    legacy_ids = {row['id'] for row in legacy_rows}
    if any(not isinstance(asset_id, str) or asset_id not in assets
           for asset_id in replacements.values()):
        raise ValueError('Replacement targets must be known photo-… ids from the private mapping')
    if any(not isinstance(photo_id, str) or photo_id not in assets and photo_id not in legacy_ids
           for photo_id in exclusions):
        raise ValueError('Exclusions must name a known photo-… asset id or legacy id from the private mapping')
    excluded_legacy = set(exclusions) & legacy_ids
    hidden = (set(exclusions) - legacy_ids) | {row['asset_id'] for row in legacy_rows} | set(replacements.values())
    legacy_entries = [public_entry(assets[replacements.get(row['id'], row['asset_id'])],
                                   row['id'], row.get('alt')) for row in legacy_rows
                     if row['id'] not in excluded_legacy]
    new_entries = [public_entry(assets[asset_id], asset_id)
                   for asset_id in sorted(assets.keys() - hidden)]
    return legacy_entries + new_entries


def run_import(args):
    with state_lock(args.state):
        import_locked(args)


def import_locked(args):
    state_path = args.state
    state = json.loads(state_path.read_text(encoding='utf-8')) if state_path.is_file() else {
        'format': 1, 'assets': {}}
    if state.get('format') != 1 or not isinstance(state.get('assets'), dict):
        raise ValueError(f'Unsupported private state format: {state_path}')
    old_assets = state['assets']
    check_upload_root(args.output_dir, known_variants(old_assets))
    legacy_rows = state.get('legacy')
    legacy = (json.loads(args.legacy_manifest.read_text(encoding='utf-8'))
              if args.legacy_manifest and legacy_rows is None else [])
    if not isinstance(legacy, list) or any(
        not isinstance(entry, dict) or not (entry.get('id') and entry.get('name')) for entry in legacy
    ) or len({entry['id'] for entry in legacy}) != len(legacy):
        raise ValueError('Legacy seed must contain unique ids and original JPEG names')
    sources = collect_sources(legacy, args.legacy_images_dir, args.input_dir)
    if not sources and not old_assets:
        raise ValueError('No JPEGs to import or existing private state to replay')
    records, malformed, icc_statuses, observations = scan_sources(sources, old_assets)
    bad_legacy = [item for item in malformed if sources[item['number'] - 1]['kind'] == 'legacy']
    if bad_legacy or len(records) < len(legacy):
        args.review_dir.mkdir(parents=True, exist_ok=True)
        (args.review_dir / 'malformed.json').write_text(
            json.dumps(malformed, indent=2) + '\n', encoding='utf-8')
        raise ValueError(f'{len(bad_legacy)} malformed legacy images; no public output was committed')

    groups = group_records(records)
    exact, near, _ = duplicate_analysis(groups, old_assets)
    prior_exact = []
    for record in records:
        prior_id = f"photo-{record['pixel_sha256']}"
        if prior_id in old_assets:
            match = ('file-sha256' if record['raw_sha256'] in old_assets[prior_id]['raw_sha256']
                     else 'decoded-pixels')
            prior_exact.append({'number': record['number'], 'prior_asset_id': prior_id, 'match': match})

    args.output_dir.parent.mkdir(parents=True, exist_ok=True)
    args.output_dir.mkdir(parents=True, exist_ok=True)
    args.review_dir.mkdir(parents=True, exist_ok=True)
    stage_root = Path(tempfile.mkdtemp(prefix='.portfolio-photos-stage-',
                                      dir=args.output_dir.parent.parent))
    stage_assets = stage_root / 'assets'
    stage_assets.mkdir()
    assets = {key: dict(value) for key, value in old_assets.items()}
    private_assets = state_path.with_suffix('.unlisted')
    new_encoded = 0
    name_collisions = defaultdict(list)
    for record in records:
        name_collisions[Path(record['path']).name.casefold()].append(record['display'])

    try:
        for pixel_sha, group in sorted(groups.items()):
            item_id = f'photo-{pixel_sha}'
            current = representative(group)
            raw_shas = sorted({item['raw_sha256'] for item in group})
            source_names = sorted({item['display'] for item in group}, key=str.casefold)
            existing = assets.get(item_id)
            if existing and existing.get('pixel_sha256') == pixel_sha:
                asset = dict(existing)
                asset['raw_sha256'] = sorted(set(asset.get('raw_sha256', [])) | set(raw_shas))
                asset['sources'] = sorted(set(asset.get('sources', [])) | set(source_names),
                                          key=str.casefold)
                asset['observations'] = {**asset.get('observations', {}),
                                         **{raw_sha: observations[raw_sha] for raw_sha in raw_shas}}
                set_capture_year(asset)
                assets[item_id] = asset
                continue

            source_size = current['raw_bytes']
            image, _, icc_status = open_normalized(current['path'])
            full_stage = stage_assets / f'{item_id}-full.webp'
            thumb_stage = stage_assets / f'{item_id}-thumb.webp'
            full = save_variant(image, FULL_EDGE, source_size, full_stage)
            thumb = save_variant(image, THUMB_EDGE, source_size, thumb_stage)
            image.close()
            for staged_path, variant in ((full_stage, full), (thumb_stage, thumb)):
                named = args.output_dir / f"{variant['sha256']}.webp"
                if named.exists():
                    verify_output_file(named, variant['sha256'])
                    staged_path.unlink()
                else:
                    os.replace(staged_path, stage_assets / f"{variant['sha256']}.webp")
            record = {'id': item_id, 'pixel_sha256': pixel_sha, 'raw_sha256': raw_shas,
                      'sources': source_names, 'phash': f"{current['phash']:016x}",
                      'width': current['width'], 'height': current['height'],
                      'icc_status': icc_status, 'full': full, 'thumb': thumb,
                      'observations': {raw_sha: observations[raw_sha] for raw_sha in raw_shas}}
            set_capture_year(record)
            assets[item_id] = record
            new_encoded += 1

        if legacy_rows is None:
            legacy_by_id = {record['legacy_id']: record for record in records
                            if record.get('legacy_id')}
            legacy_rows = [{'id': entry['id'], 'alt': entry.get('alt'),
                            'asset_id': f"photo-{legacy_by_id[entry['id']]['pixel_sha256']}"}
                           for entry in legacy]
        decisions = (json.loads(args.review_decisions.read_text(encoding='utf-8'))
                     if args.review_decisions else state.get('review', {}))
        manifest = apply_review(decisions, legacy_rows, assets)
        if args.manifest.is_file():
            prior_manifest = json.loads(args.manifest.read_text(encoding='utf-8'))
            descriptions = {entry['id']: entry['alt'] for entry in prior_manifest
                            if isinstance(entry.get('alt'), dict)}
            for entry in manifest:
                if entry['id'] in descriptions:
                    description = descriptions[entry['id']]
                    entry['alt'] = {lang: description[lang].strip() for lang in ('en', 'zh')
                                    if isinstance(description.get(lang), str) and description[lang].strip()}
        if len({entry['id'] for entry in manifest}) != len(manifest):
            raise ValueError('Public manifest has duplicate ids')
        for entry in manifest:
            for variant_key in ('full', 'thumb'):
                path = entry[variant_key]['path']
                if not re.fullmatch(r'/photos/[0-9a-f]{64}\.webp', path):
                    raise ValueError(f'Unexpected public asset path: {path}')

        records_by_number = {record['number']: record for record in records}
        review_pairs = list(near)
        for duplicate_group in exact:
            numbers = duplicate_group['numbers']
            for number in numbers[1:]:
                first, second = records_by_number[numbers[0]], records_by_number[number]
                review_pairs.append({'first_number': first['number'],
                                     'second_number': second['number'],
                                     'first': first['display'], 'second': second['display'],
                                     'distance': 0, 'first_pixel_sha256': first['pixel_sha256'],
                                     'second_pixel_sha256': second['pixel_sha256'],
                                     'exact_pixel_match': True})
        sheets, duplicate_sheets, pair_mapping_path = [], [], None
        if records:
            sheets, duplicate_sheets, _, pair_mapping_path = save_contact_sheets(
                records, review_pairs, args.review_dir, old_assets, args.output_dir, private_assets)
        mapping_path = update_number_mapping(args.review_dir, legacy_rows, manifest, decisions)
        report = {
            'legacy_entries': len(legacy_rows),
            'legacy_dimension_mismatches': [record['legacy_id'] for record in records
                                            if 'expected' in record and
                                            (record['width'], record['height']) !=
                                            (record['expected'].get('width'), record['expected'].get('height'))],
            'batch_source_files': sum(source['kind'] == 'batch' for source in sources),
            'valid_source_files': len(records), 'malformed': malformed,
            'raw_sha256_duplicate_groups': sum(len(v) > 1 for v in
                                               _group_by(records, 'raw_sha256').values()),
            'decoded_pixel_duplicate_groups': len(exact),
            'exact_duplicate_groups': exact, 'likely_visual_matches': near,
            'previous_import_exact_matches': prior_exact,
            'new_pixel_assets_encoded_this_run': new_encoded,
            'known_pixel_assets_in_state': len(assets),
            'public_manifest_entries': len(manifest),
            'name_collisions_case_insensitive': {name: names for name, names in name_collisions.items()
                                                  if len(names) > 1},
            'icc_statuses': dict(icc_statuses),
            'contact_sheets': sheets, 'number_mapping': mapping_path,
            'duplicate_pair_sheets': duplicate_sheets,
            'duplicate_pair_mapping': pair_mapping_path,
            'output_directory': str(args.output_dir),
            'manifest_path': str(args.manifest), 'private_state_path': str(state_path),
        }
        state_bytes = (json.dumps({'format': 1, 'assets': assets, 'legacy': legacy_rows,
                                   'review': decisions}, ensure_ascii=False,
                                  sort_keys=True, indent=2) + '\n').encode('utf-8')
        manifest_bytes = (json.dumps(manifest, ensure_ascii=False, indent=2) + '\n').encode('utf-8')

        if not manifest:
            raise ValueError('Review decisions and inputs leave no photos to publish')
        unlisted = publish_variants(manifest, assets, args.output_dir, private_assets, stage_assets)
        write_atomic(args.output_dir.parent / '_headers', PUBLIC_HEADERS)
        write_atomic(args.output_dir.parent / 'catalog.json', manifest_bytes)
        write_atomic(state_path, state_bytes)
        write_atomic(args.manifest, manifest_bytes)
        for filename in unlisted:
            (args.output_dir / filename).unlink(missing_ok=True)
        report['variants'] = _variant_stats(manifest, args.output_dir)
        report_path = args.review_dir / 'import-report.json'
        write_atomic(report_path, (json.dumps(report, ensure_ascii=False, indent=2) + '\n').encode('utf-8'))
        print(json.dumps({'entries': len(manifest), 'newly_encoded': new_encoded,
                          'malformed': len(malformed), 'variants': report['variants'],
                          'report_path': str(report_path)}, indent=2))
    finally:
        shutil.rmtree(stage_root, ignore_errors=True)


def _group_by(records, key):
    groups = defaultdict(list)
    for record in records:
        groups[record[key]].append(record)
    return groups


def _variant_stats(manifest, output_dir):
    result = {}
    for key in ('full', 'thumb'):
        variants = {}
        for entry in manifest:
            variant = entry[key]
            variants[variant['path']] = (variant['width'], variant['height'])
        total_bytes = sum((output_dir / Path(path).name).stat().st_size for path in variants)
        result[key] = {'unique_files': len(variants),
                       'total_bytes': total_bytes,
                       'width_range': [min((v[0] for v in variants.values()), default=0),
                                       max((v[0] for v in variants.values()), default=0)],
                       'height_range': [min((v[1] for v in variants.values()), default=0),
                                        max((v[1] for v in variants.values()), default=0)]}
    return result


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input-dir', type=Path, action='append', default=[],
                        help='Batch input directory (repeatable; JPG/JPEG only)')
    parser.add_argument('--legacy-manifest', type=Path,
                        help='Optional one-time legacy seed containing the original JPEG names')
    parser.add_argument('--legacy-images-dir', type=Path, default=DEFAULT_LEGACY_IMAGES)
    parser.add_argument('--output-dir', type=Path, required=True,
                        help='photos directory under a dedicated direct upload root (for example public/photos)')
    parser.add_argument('--manifest', type=Path, required=True,
                        help='Separate public JSON manifest destination')
    parser.add_argument('--state', type=Path, required=True,
                        help='Private persistent JSON state, stored outside the repository')
    parser.add_argument('--review-dir', type=Path, required=True,
                        help='Private contact sheets, mappings, and import report')
    parser.add_argument('--review-decisions', type=Path,
                        help='Private JSON allowing replace_legacy (legacy id -> photo-... id) and '
                             'exclude (array of photo-... ids); saved in state for subsequent runs')
    args = parser.parse_args(argv)
    args.input_dir = [path.resolve() for path in args.input_dir]
    args.legacy_images_dir = args.legacy_images_dir.resolve()
    args.output_dir = args.output_dir.resolve()
    args.manifest = args.manifest.resolve()
    args.state = args.state.resolve()
    args.review_dir = args.review_dir.resolve()
    upload_root = args.output_dir.parent
    if args.output_dir.name != 'photos' or ROOT.is_relative_to(upload_root):
        parser.error('Use a dedicated photos directory, not a parent of the repository')
    paths = (upload_root, args.manifest, args.state, args.review_dir)
    if any(path.is_relative_to(ROOT) for path in paths):
        parser.error('Generated photos, manifest, state, and review files must be outside the repository')
    if any(path.is_relative_to(upload_root)
           for path in (args.manifest, args.state, args.review_dir)):
        parser.error('Keep the manifest, private state, and review files outside the direct-upload root')
    if args.state == args.manifest:
        parser.error('Use different paths for the private state and public manifest')
    for directory in args.input_dir:
        if not directory.is_dir():
            parser.error(f'Input directory does not exist: {directory}')
        if directory.is_relative_to(upload_root) or upload_root.is_relative_to(directory):
            parser.error('Input directories and the upload root must not overlap')
    return args


def main():
    try:
        run_import(parse_args())
    except Exception as error:
        print(f'portfolio photo import failed: {type(error).__name__}: {error}', file=sys.stderr)
        raise


if __name__ == '__main__':
    main()
