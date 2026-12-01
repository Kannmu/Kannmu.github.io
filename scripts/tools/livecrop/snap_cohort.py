"""Build fixed, CPU-only public snapshot DEV/TEST cohorts for Live Crop Lite.

Requires Pillow and requests; the mixed cohort also needs curl for bounded JPEG transfers.
Run DEV first, then TEST against the same --root.
Pass --vizwiz-only to build an independent 48/72 split without Flickr downloads.
The program freezes an existing manifest, fetches only selected ZIP members, and
uses public downloads listed below. JPEGs are copied byte-for-byte.
"""

import argparse
import base64
import collections
import concurrent.futures
import csv
import hashlib
import io
import json
import pathlib
import re
import shutil
import struct
import subprocess
import threading
import time
import zipfile
import zlib
from urllib.parse import urlsplit

import requests
from PIL import Image, ImageOps

VIZ = 'https://vizwiz.cs.colorado.edu/'
VIZ_IMAGES = VIZ + 'VizWiz_final/images/{}.zip'
VIZ_QUALITY = VIZ + 'VizWiz_final/image_quality/annotations.zip'
VIZ_VOTES = VIZ + 'VizWiz_all_answers/VizWiz_quality_issues_train_val_test.csv'
VIZ_SOURCE = 'https://vizwiz.org/tasks-and-datasets/image-quality-issues/'
VIZ_LICENSE_SOURCE = 'https://vizwiz.org/tasks-and-datasets/vqa/'
CC4 = 'https://creativecommons.org/licenses/by/4.0/'
OI = 'https://storage.googleapis.com/openimages/'
OI_IMAGES = OI + '2018_04/{0}/{0}-images-with-rotation.csv'
OI_LABELS = OI + 'v5/{}-annotations-human-imagelabels.csv'
OI_CLASSES = OI + '2018_04/class-descriptions.csv'
OI_S3 = 'https://open-images-dataset.s3.us-east-1.amazonaws.com/{}/{}.jpg'
OI_SOURCE = OI + 'web/download_v7.html'
SEED = 'livecrop-snap-v1-20261201'
VIZ_STRATA = ('framing', 'other_quality_flaw', 'no_flaw', 'other_task_capture')
OI_STRATA = {
    'indoor': {'Bedroom', 'Dining room', 'Living room', 'Kitchen', 'Room', 'Restaurant'},
    'pets': {'Dog', 'Cat', 'Pet'},
    'people': {'Person', 'Human'},
    'travel_outdoor': {'Travel', 'Vacation', 'Cityscape', 'Landmark', 'Tourism',
                       'Tourist attraction', 'Palace', 'Temple', 'Mountain', 'Beach', 'Castle'},
}
QUOTAS = {'dev': (12, 12), 'test': (18, 18)}
MAX_IMAGE_BYTES = 30 * 1024 * 1024
EDITED = re.compile(r'photoshop|lightroom|snapseed|gimp|affinity.photo|capture.one|luminar|'
                    r'paintshop|darktable|rawtherapee|pixelmator|silverfast|vuescan|epson.scan', re.I)
NONPHOTO = re.compile(r'\bscreenshot\b|\bscreen shot\b|\bscanned\b|\bmontage\b|\bcollage\b|'
                      r'\billustration\b|\bstock photo\b|\bscan of\b|\bposter\b|\bHDR\b', re.I)
HTTP = threading.local()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def rank(seed, split, source, stratum, image_id):
    return digest('\0'.join((seed, split, source, stratum, image_id)).encode())


def http(url, timeout=(8, 30), attempts=3, **kwargs):
    if not hasattr(HTTP, 'session'):
        HTTP.session = requests.Session()
        HTTP.session.headers.update({'User-Agent': 'LiveCropSnapshotCohort/1.0'})
    last = None
    for attempt in range(attempts):
        try:
            response = HTTP.session.get(url, timeout=timeout, **kwargs)
            if response.status_code not in {429, 500, 502, 503, 504}:
                return response
            last = requests.HTTPError(f'{response.status_code} for {url}')
            response.close()
        except (requests.ConnectionError, requests.Timeout) as error:
            last = error
        time.sleep(0.5 * (attempt + 1))
    raise last


def cache_file(root, name, url):
    path = root / '.cache' / name
    if not path.is_file():
        path.parent.mkdir(parents=True, exist_ok=True)
        temporary = path.with_suffix(path.suffix + '.tmp')
        with http(url, stream=True) as response:
            response.raise_for_status()
            with temporary.open('wb') as destination:
                shutil.copyfileobj(response.raw, destination)
        temporary.replace(path)
    return path


class RangeArchive(io.RawIOBase):
    """Seekable HTTP archive with a checked byte range for each selected JPEG."""

    def __init__(self, url):
        self.url = url
        self.position = 0
        with http(url, stream=True, headers={'Range': 'bytes=0-0', 'Accept-Encoding': 'identity'}) as response:
            content_range = response.headers.get('Content-Range', '')
            match = re.fullmatch(r'bytes 0-0/(\d+)', content_range)
            if response.status_code != 206 or not match:
                raise RuntimeError(f'Archive does not support byte ranges: {url} ({response.status_code})')
            self.size = int(match.group(1))
            self.etag = response.headers.get('ETag')

    def seekable(self):
        return True

    def tell(self):
        return self.position

    def seek(self, offset, whence=0):
        base = (0, self.position, self.size)[whence]
        self.position = max(0, base + offset)
        return self.position

    def read_range(self, start, length):
        stop = min(self.size, start + length)
        expected = f'bytes {start}-{stop - 1}/{self.size}'
        headers = {'Range': f'bytes={start}-{stop - 1}', 'Accept-Encoding': 'identity'}
        if self.etag and not self.etag.startswith('W/'):
            headers['If-Match'] = self.etag
        with http(self.url, stream=True, headers=headers) as response:
            if response.status_code != 206 or response.headers.get('Content-Range') != expected:
                raise RuntimeError(f'Unexpected archive response: {response.status_code} for {expected}')
            data = response.content
        if len(data) != stop - start:
            raise RuntimeError(f'Incomplete download for {expected}')
        return data

    def read(self, length=-1):
        remaining = max(0, self.size - self.position)
        length = remaining if length < 0 else min(length, remaining)
        if length == 0:
            return b''
        start = self.position
        self.position += length
        return self.read_range(start, length)


def read_zip_member(archive, member):
    if member.file_size > MAX_IMAGE_BYTES or member.compress_size > MAX_IMAGE_BYTES:
        raise ValueError('ZIP member exceeds image limit')
    # Local headers begin with a 30-byte binary record followed by the filename
    # and extra fields. Include a little extra room in the initial download so
    # ordinary archive members need just one request.
    start = member.header_offset
    window = archive.read_range(start, member.compress_size + 4096)
    signature, _, flags, method, _, _, _, _, _, name_size, extra_size = struct.unpack_from(
        '<4s5H3I2H', window)
    if signature != b'PK\x03\x04' or flags & 1 or method != member.compress_type:
        raise zipfile.BadZipFile(f'Invalid local ZIP header for {member.filename}')
    payload_start = 30 + name_size + extra_size
    payload_end = payload_start + member.compress_size
    if payload_end > len(window):
        window = archive.read_range(start, payload_end)
    payload = window[payload_start:payload_end]
    if method == zipfile.ZIP_DEFLATED:
        data = zlib.decompress(payload, -15)
    elif method == zipfile.ZIP_STORED:
        data = payload
    else:
        raise zipfile.BadZipFile(f'Unsupported ZIP method {method}')
    if len(data) != member.file_size or zlib.crc32(data) != member.CRC:
        raise zipfile.BadZipFile(f'ZIP member size or CRC mismatch for {member.filename}')
    return data


def read_viz_annotations(path, official_split):
    with zipfile.ZipFile(path) as data:
        return {pathlib.PurePosixPath(row['image']).name: row
                for row in json.loads(data.read(f'{official_split}.json'))}


def read_viz_test_votes(path, available):
    """Join legacy test IDs to the current files using the published test numbering."""
    votes = collections.defaultdict(collections.Counter)
    legacy_names = {}
    with path.open(encoding='utf-8-sig', newline='') as stream:
        for row in csv.DictReader(stream):
            if row['SPLIT'] != 'TEST':
                continue
            old_id = int(re.fullmatch(r'VizWiz_test_(\d+)\.jpg', row['IMG'])[1])
            new_name = f'VizWiz_test_{old_id - 20000:08d}.jpg'
            legacy_names[new_name] = row['IMG']
            result = votes[new_name]
            result['raters'] += 1
            for flaw in ('NON', 'BLR', 'BRT', 'DRK', 'OBS', 'FRM', 'ROT', 'OTH', 'REJECT'):
                result[flaw] += int(row[flaw])
    unknown, missing = set(votes) - available, available - set(votes)
    if unknown or len(missing) > len(available) // 20:
        raise RuntimeError(f'VizWiz test vote ID mismatch: {len(unknown)} unknown, {len(missing)} missing')
    return {name: {'flaws': {key: value for key, value in row.items()
                             if key not in {'raters', 'REJECT'}},
                   'unrecognizable': row['REJECT'], 'raters': row['raters'],
                   'legacy_vote_image_id': legacy_names[name]}
            for name, row in votes.items()}


def viz_candidates(root, split):
    official = {'dev': 'train', 'test': 'test'}[split]
    url = VIZ_IMAGES.format(official)
    archive = RangeArchive(url)
    with zipfile.ZipFile(archive) as data:
        members = {pathlib.PurePosixPath(item.filename).name: item
                   for item in data.infolist() if item.filename.lower().endswith('.jpg')}
    annotations_path = cache_file(root, 'vizwiz-quality.zip', VIZ_QUALITY)
    annotations = read_viz_annotations(annotations_path, official)
    vote_source = VIZ_QUALITY
    if split == 'test' and not all('flaws' in entry for entry in annotations.values()):
        annotations = read_viz_test_votes(cache_file(root, 'vizwiz-quality-votes.csv', VIZ_VOTES), set(members))
        vote_source = VIZ_VOTES
    groups = {key: [] for key in VIZ_STRATA}
    for name, annotation in annotations.items():
        if name not in members:
            continue
        # The official VQA release documents these as privacy-obfuscated images.
        if official == 'train' and 23431 <= int(name.rsplit('_', 1)[1][:-4]) <= 23958:
            continue
        flaws = annotation['flaws']
        if annotation['unrecognizable'] >= 3:
            continue
        if flaws.get('FRM', 0) >= 3:
            stratum = 'framing'
        elif max(flaws.get(key, 0) for key in ('BLR', 'BRT', 'DRK', 'OBS', 'ROT')) >= 3:
            stratum = 'other_quality_flaw'
        elif flaws.get('NON', 0) >= 3:
            stratum = 'no_flaw'
        else:
            stratum = 'other_task_capture'
        source_id = pathlib.PurePosixPath(name).stem
        groups[stratum].append({
            'id': f'vizwiz-{source_id}', 'member': members[name], 'archive': archive,
            'metadata': {'quality_votes': flaws, 'unrecognizable_votes': annotation['unrecognizable'],
                         'raters': annotation.get('raters', 5)},
            'provenance': {'official_split': official, 'source_id': source_id,
                           'archive_url': url, 'archive_etag': archive.etag,
                           'archive_member': members[name].filename,
                           'annotations_url': vote_source, 'legacy_vote_image_id': annotation.get('legacy_vote_image_id'),
                           'author': 'VizWiz participant (not publicly identified)',
                           'license': CC4, 'license_source': VIZ_LICENSE_SOURCE, 'source_page': VIZ_SOURCE,
                           'capture_provenance': 'Submitted phone photos from real VizWiz assistance requests'},
        })
    return groups


def oi_candidates(root, split):
    official = {'dev': 'validation', 'test': 'test'}[split]
    labels_url, image_url = OI_LABELS.format(official), OI_IMAGES.format(official)
    paths = [(f'oi-{official}-labels.csv', labels_url), (f'oi-{official}-images.csv', image_url),
             ('oi-classes.csv', OI_CLASSES)]
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        label_path, image_path, class_path = pool.map(lambda arg: cache_file(root, *arg), paths)
    with class_path.open(encoding='utf-8-sig', newline='') as stream:
        names = {row[0]: row[1] for row in csv.reader(stream) if len(row) >= 2}
    wanted = set().union(*OI_STRATA.values())
    image_labels = collections.defaultdict(set)
    with label_path.open(encoding='utf-8-sig', newline='') as stream:
        for row in csv.DictReader(stream):
            name = names.get(row['LabelName'])
            if row['Confidence'] == '1' and name in wanted:
                image_labels[row['ImageID']].add(name)
    groups = {key: [] for key in OI_STRATA}
    with image_path.open(encoding='utf-8-sig', newline='') as stream:
        for row in csv.DictReader(stream):
            image_id = row['ImageID']
            labels = image_labels.get(image_id)
            if not labels:
                continue
            license_url = row['License'].replace('http://', 'https://', 1)
            original_url = row['OriginalURL'].replace('http://', 'https://', 1)
            author_url = row['AuthorProfileURL']
            if not license_url.startswith(('https://creativecommons.org/licenses/by/',
                                           'https://creativecommons.org/publicdomain/zero/')):
                continue
            if (not author_url or not row['Author'] or not original_url.endswith(('_o.jpg', '_o.jpeg'))
                    or NONPHOTO.search(row['Title'])):
                continue
            if not (urlsplit(original_url).hostname or '').endswith('.staticflickr.com'):
                continue
            if int(row['OriginalSize'] or '0') > MAX_IMAGE_BYTES:
                continue
            author_path = urlsplit(author_url).path.strip('/').split('/')
            flickr_id = urlsplit(row['OriginalLandingURL']).path.strip('/').rsplit('/', 1)[-1]
            if len(author_path) != 2 or not flickr_id.isdecimal():
                continue
            # Each image gets one stratum. Use narrow scene tags before generic Person.
            stratum = next(key for key in ('pets', 'indoor', 'travel_outdoor', 'people')
                           if labels & OI_STRATA[key])
            groups[stratum].append({
                'id': f'openimages-{image_id}', 'original_md5': row['OriginalMD5'],
                'metadata': {'human_positive_scene_labels': sorted(labels),
                             'openimages_rotation': row['Rotation'] or None},
                'provenance': {'official_split': official, 'source_id': image_id,
                               'image_manifest_url': image_url, 'annotations_url': labels_url,
                               'original_url': original_url, 'original_landing_url': row['OriginalLandingURL'],
                               'mirror_url': OI_S3.format(official, image_id), 'flickr_photo_id': flickr_id,
                               'owner_key': author_path[-1].casefold(), 'author': row['Author'],
                               'author_url': author_url, 'title': row['Title'], 'license': license_url,
                               'annotation_license': CC4, 'source_page': OI_SOURCE,
                               'capture_provenance': 'Camera EXIF on an original Flickr upload; editing history unverified'},
            })
    return groups


def inspect_jpeg(data, require_camera):
    with Image.open(io.BytesIO(data)) as image:
        if image.format != 'JPEG' or min(image.size) < 256:
            raise ValueError('Not a qualifying JPEG')
        exif = image.getexif()
        capture = exif.get_ifd(34665)
        strings = {name: str(exif.get(tag, '')).strip('\x00 ')
                   for name, tag in (('make', 271), ('model', 272), ('software', 305))}
        has_photographic_exif = bool(capture.get(36867) and (
            capture.get(33434) or capture.get(33437) or capture.get(34855)))
        if require_camera and (not all(strings[key] for key in ('make', 'model'))
                               or not has_photographic_exif or EDITED.search(strings['software'])
                               or re.search(r'scan|coolscan', strings['model'], re.I)):
            raise ValueError('Camera EXIF absent or editing/scanning EXIF detected')
        normalized = ImageOps.exif_transpose(image)
        # Use both gradient directions and both horizontal orientations for cheap
        # near-duplicate detection, after normalizing EXIF orientation.
        pixels = normalized.convert('L').resize((9, 9), Image.Resampling.LANCZOS).tobytes()
        hashes = []
        for flipped in (False, True):
            grid = [pixels[row * 9:(row + 1) * 9][::(-1 if flipped else 1)] for row in range(9)]
            value = 0
            for row in range(8):
                for col in range(8):
                    value = (value << 1) | (grid[row][col] > grid[row][col + 1])
                    value = (value << 1) | (grid[row][col] > grid[row + 1][col])
            hashes.append(f'{value:032x}')
        return {'width': normalized.width, 'height': normalized.height, 'bytes': len(data),
                'jpeg_exif_orientation': exif.get(274), 'camera_exif': strings,
                'camera_exposure_exif_present': has_photographic_exif, 'dhash128': hashes}


def fetch_candidate(source, candidate, existing):
    provenance = dict(candidate['provenance'])
    if source == 'vizwiz':
        member = candidate['member']
        data = existing.read_bytes() if existing.is_file() else b''
        if len(data) != member.file_size or zlib.crc32(data) != member.CRC:
            data = read_zip_member(candidate['archive'], member)
        return data, inspect_jpeg(data, False), provenance
    if existing.is_file() and candidate['original_md5']:
        data = existing.read_bytes()
        original_md5 = base64.b64encode(hashlib.md5(data).digest()).decode()
        if original_md5 == candidate['original_md5']:
            provenance.update(original_md5_base64=original_md5, reused_verified_local_copy=True)
            return data, inspect_jpeg(data, True), provenance
    last = None
    # The mirror is usually faster. Only accept it if the manifest confirms the
    # bytes match the source JPEG, including EXIF.
    for url in (provenance['mirror_url'], provenance['original_url']):
        try:
            transfer = subprocess.run(
                ['curl', '--fail', '--silent', '--show-error', '--location', '--connect-timeout', '5',
                 '--max-time', '20', '--max-filesize', str(MAX_IMAGE_BYTES), '--', url],
                stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=23, check=False)
            if transfer.returncode:
                raise requests.RequestException(f'JPEG transfer failed (curl exit {transfer.returncode})')
            data = transfer.stdout
            if len(data) > MAX_IMAGE_BYTES:
                raise ValueError('JPEG exceeds download limit')
            original_md5 = base64.b64encode(hashlib.md5(data).digest()).decode()
            if not candidate['original_md5'] or original_md5 != candidate['original_md5']:
                raise ValueError('Pixels differ from published original MD5')
            metadata = inspect_jpeg(data, True)
            provenance.update(pixel_url=url, original_md5_base64=original_md5)
            return data, metadata, provenance
        except (ValueError, OSError, requests.RequestException, subprocess.TimeoutExpired) as error:
            last = error
            if str(error) == 'Camera EXIF absent or editing/scanning EXIF detected':
                break
    raise last


class Exclusions:
    def __init__(self, entries=()):
        self.sha256 = set()
        self.hashes = []
        self.owners = set()
        self.flickr_ids = set()
        for entry in entries:
            self.add(entry)

    def blocked(self, contents_hash, image_hashes, provenance):
        return (contents_hash in self.sha256 or provenance.get('owner_key') in self.owners
                or provenance.get('flickr_photo_id') in self.flickr_ids
                or any((int(value, 16) ^ old).bit_count() <= 10
                       for value in image_hashes for old in self.hashes))

    def add(self, entry):
        self.sha256.add(entry['sha256'])
        self.hashes.extend(int(value, 16) for value in entry['metadata']['dhash128'])
        provenance = entry['provenance']
        if provenance.get('owner_key'):
            self.owners.add(provenance['owner_key'])
        if provenance.get('flickr_photo_id'):
            self.flickr_ids.add(provenance['flickr_photo_id'])


def sample(root, seed, split, source, groups, quota, exclusions, workers):
    rows = []
    failures = collections.Counter()

    def attempt(candidate):
        try:
            existing = root / 'images' / split / f'{candidate["id"]}.jpg'
            return fetch_candidate(source, candidate, existing), None
        except (ValueError, OSError, RuntimeError, zlib.error, zipfile.BadZipFile, requests.RequestException) as error:
            return None, type(error).__name__ + ': ' + str(error).split(' for ')[0].split(' url:')[0]

    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        for stratum, candidates in groups.items():
            eligible = sorted(candidates, key=lambda row: rank(seed, split, source, stratum, row['id']))
            accepted = 0
            for start in range(0, len(eligible), workers):
                batch = eligible[start:start + workers]
                for candidate, (result, error) in zip(batch, pool.map(attempt, batch)):
                    if error:
                        failures[error] += 1
                        continue
                    data, dimensions, provenance = result
                    contents_hash = digest(data)
                    if exclusions.blocked(contents_hash, dimensions['dhash128'], provenance):
                        failures['Exact/perceptual duplicate or repeated Flickr uploader'] += 1
                        continue
                    image_id = candidate['id']
                    path = pathlib.Path('images', split, f'{image_id}.jpg')
                    destination = root / path
                    if not destination.is_file() or digest(destination.read_bytes()) != contents_hash:
                        temporary = destination.with_suffix('.jpg.tmp')
                        temporary.write_bytes(data)
                        temporary.replace(destination)
                    row = {'id': image_id, 'path': path.as_posix(), 'source': source, 'split': split,
                           'sha256': contents_hash, 'stratum': stratum, 'strata': [stratum], 'seed': seed,
                           'metadata': {**candidate['metadata'], **dimensions}, 'provenance': provenance}
                    rows.append(row)
                    exclusions.add(row)
                    accepted += 1
                    if accepted == quota:
                        break
                if accepted == quota:
                    break
            print(f'{split} {source}/{stratum}: {accepted}/{quota} from {len(eligible)} candidates', flush=True)
            if accepted != quota:
                raise RuntimeError(f'Could not fill {source}/{stratum}: {failures.most_common(8)}')
    return rows, failures


def atomic_write(path, text):
    temporary = path.with_suffix(path.suffix + '.tmp')
    temporary.write_text(text, encoding='utf-8')
    temporary.replace(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=pathlib.Path, required=True)
    parser.add_argument('--split', choices=('dev', 'test'), required=True)
    parser.add_argument('--seed', default=SEED)
    parser.add_argument('--workers', type=int, default=12)
    parser.add_argument('--vizwiz-only', action='store_true')
    args = parser.parse_args()
    root, split, seed = args.root, args.split, args.seed
    if args.workers < 1:
        parser.error('--workers must be positive')
    if not args.vizwiz_only and not shutil.which('curl'):
        parser.error('The mixed cohort requires curl on PATH')
    dev_name = 'dev-vizwiz-preview' if args.vizwiz_only else 'dev'
    test_name = 'test-vizwiz' if args.vizwiz_only else 'test'
    manifest_name = dev_name if split == 'dev' else test_name
    manifest = root / f'{manifest_name}.jsonl'
    if manifest.exists():
        parser.error(f'{manifest} is already frozen; use a different root for a different cohort')
    dev_path = root / f'{dev_name}.jsonl'
    older = []
    if split == 'test':
        if not dev_path.is_file():
            parser.error('Build and freeze DEV before running TEST')
        older = [json.loads(line) for line in dev_path.read_text(encoding='utf-8').splitlines()]
        if any(row['seed'] != seed for row in older):
            parser.error('TEST seed must match the frozen DEV seed')
    (root / 'images' / split).mkdir(parents=True, exist_ok=True)
    exclusions = Exclusions(older)
    rows = []
    failures = collections.Counter()
    loaders = (('vizwiz', viz_candidates, QUOTAS[split][0]),)
    if not args.vizwiz_only:
        loaders += (('openimages', oi_candidates, QUOTAS[split][1]),)
    with concurrent.futures.ThreadPoolExecutor(max_workers=len(loaders)) as pool:
        pending = [(source, pool.submit(loader, root, split), quota) for source, loader, quota in loaders]
        for source, future, quota in pending:
            selected, rejections = sample(root, seed, split, source, future.result(), quota, exclusions, args.workers)
            rows.extend(selected)
            failures.update(rejections)
    rows.sort(key=lambda row: rank(seed, split, 'manifest', '', row['id']))
    counts = collections.Counter(f'{row["source"]}/{row["stratum"]}' for row in rows)
    manifest_text = ''.join(json.dumps(row, sort_keys=True, ensure_ascii=False) + '\n' for row in rows)
    summary = {'seed': seed, 'split': split, 'total': len(rows), 'counts': dict(counts),
               'manifest_sha256': digest(manifest_text.encode()), 'online_selection_rejections': dict(failures),
               'provenance_notes': ['Pixels copied byte-for-byte from public release.',
                                    'Flickr-source EXIF and MD5 establish camera evidence and original upload bytes, not editing history.',
                                    'Perceptual similarity uses dHash128 Hamming distance <= 10 including flipped images.',
                                    'Perceptual duplicate screening is approximate. VizWiz participant IDs are unavailable.',
                                    'VizWiz annotations are quality votes, not target crop boxes.'],
               'exclusion_manifest': dev_path.name if older else None,
               'exclusion_manifest_sha256': digest(dev_path.read_bytes()) if older else None}
    atomic_write(root / f'{manifest_name}-summary.json', json.dumps(summary, indent=2, sort_keys=True) + '\n')
    atomic_write(manifest, manifest_text)
    print(f'Frozen {len(rows)} {split} rows at {manifest}', flush=True)


if __name__ == '__main__':
    main()
