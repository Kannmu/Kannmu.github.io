"""Prepare verified photo proxies and offline blind composition reviews.

Use prep -> snap_baseline.mjs -> gallery -> summary. Pass the original cohort
manifest to both prep and gallery. Never give the gallery key to reviewers.
Requires Python with OpenCV, NumPy and Pillow. No network or GPU is used.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import io
import json
import math
from pathlib import Path, PureWindowsPath
import random
import re
import sys

import cv2
import numpy as np
from PIL import Image, ImageCms, ImageDraw, ImageFont, ImageOps


SIDE = 96
FULL = (0., 0., 1., 0., 1., 1., 0., 1.)
CORNERS = np.asarray(FULL, dtype=np.float32).reshape(4, 2)
HEX = re.compile(r'[a-fA-F0-9]{64}\Z')


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def records(path):
    with path.open(encoding='utf-8-sig') as file:
        for lineno, line in enumerate(file, 1):
            if not line.strip():
                continue
            try:
                row = json.loads(line)
            except ValueError as exc:
                raise ValueError(f'{path}:{lineno}: {exc}') from exc
            if not isinstance(row, dict):
                raise ValueError(f'{path}:{lineno}: expected a JSON object')
            yield row


def index(path, key):
    out = {}
    for row in records(path):
        value = row.get(key)
        if not isinstance(value, str) or not value.strip() or value in out:
            raise ValueError(f'{path}: missing or duplicate {key}: {value!r}')
        out[value] = row
    return out


def write_jsonl(path, rows):
    with path.open('x', encoding='utf-8', newline='\n') as file:
        for row in rows:
            file.write(json.dumps(row, ensure_ascii=True, allow_nan=False) + '\n')


def select(args):
    cohort = index(args.cohort, 'id')
    split_by_digest = {}
    rows = []
    for row in cohort.values():
        for key in ('path', 'source', 'split', 'sha256'):
            if not isinstance(row.get(key), str) or not row[key].strip():
                raise ValueError(f'{row["id"]}: missing {key}')
        if not HEX.fullmatch(row['sha256']):
            raise ValueError(f'{row["id"]}: invalid source SHA-256')
        row['sha256'] = row['sha256'].lower()
        old_split = split_by_digest.setdefault(row['sha256'], row['split'])
        if old_split != row['split']:
            raise ValueError(f'{row["id"]}: source bytes repeated across {old_split} and {row["split"]}')
        if args.split is None or row['split'] == args.split:
            rows.append(row)
    rows = rows[args.start:None if args.limit is None else args.start + args.limit]
    if not rows:
        raise ValueError('no photos selected')
    if not args.allow_test:
        for row in rows:
            words = re.sub(r'[^a-z0-9]', '', row['split'].lower())
            if any(word in words for word in ('test', 'holdout', 'heldout', 'final')):
                raise ValueError('selection includes held-out photos; only after locking use --allow-test')
    return rows


def verified_photo(root, row):
    path = Path(row['path'])
    if path.is_absolute() or PureWindowsPath(row['path']).anchor:
        raise ValueError(f'{row["id"]}: source path must be relative to the cohort file')
    raw = (root / path).read_bytes()
    if digest(raw) != row['sha256']:
        raise ValueError(f'{row["id"]}: source SHA-256 mismatch: {path}')
    with Image.open(io.BytesIO(raw)) as opened:
        if getattr(opened, 'is_animated', False):
            raise ValueError(f'{row["id"]}: expected a still photo')
        image = ImageOps.exif_transpose(opened)
        alpha = image.convert('RGBA').getchannel('A')
        rgb = image.convert('RGB')
        if profile := image.info.get('icc_profile'):
            try:
                native = image if image.mode in ('RGB', 'CMYK', 'L') else rgb
                rgb = ImageCms.profileToProfile(native, io.BytesIO(profile), ImageCms.createProfile('sRGB'),
                                                outputMode='RGB')
            except (OSError, ValueError, ImageCms.PyCMSError):
                # Malformed profiles are common; fall back to Pillow's decoded RGB.
                pass
        if alpha.getextrema() != (255, 255):
            rgb = Image.composite(rgb, Image.new('RGB', rgb.size, 'white'), alpha)
        return rgb


def prep(args):
    rows = select(args)
    proxies = []
    for row in rows:
        photo = verified_photo(args.cohort.parent, row)
        # Match the app's oriented, opaque square proxy. Pillow's high-quality
        # filter approximates Canvas2D high smoothing; it is not bit-identical.
        rgba = photo.resize((SIDE, SIDE), Image.Resampling.LANCZOS).convert('RGBA').tobytes()
        proxies.append({k: row[k] for k in ('id', 'source', 'split', 'sha256')} | {
            'w': photo.width, 'h': photo.height, 'rgba': base64.b64encode(rgba).decode('ascii'),
            'proxy_sha256': digest(rgba),
        })
    write_jsonl(args.output, proxies)
    print(f'Prepared {len(proxies)} verified photo proxies', file=sys.stderr)


def finite_number(x):
    return type(x) in (float, int) and math.isfinite(x)


def parse_choice(choice, label):
    if not isinstance(choice, dict):
        raise ValueError(f'{label}: expected a choice object')
    quad, ratio, score = (choice.get(k) for k in ('quad', 'ratio', 'score'))
    if (not isinstance(quad, list) or len(quad) != 8 or
            not all(finite_number(x) and 0 <= x <= 1 for x in quad)):
        raise ValueError(f'{label}: expected eight normalized quad coordinates')
    q = np.asarray(quad, dtype=np.float64).reshape(4, 2)
    if any(np.linalg.det([a, b]) <= 1e-10 for a, b in zip(np.roll(q, -1, axis=0) - q,
                                                        np.roll(q, -2, axis=0) - np.roll(q, -1, axis=0))):
        raise ValueError(f'{label}: invalid quad winding or area')
    if not finite_number(ratio) or ratio <= 0 or not finite_number(score):
        raise ValueError(f'{label}: expected a positive aspect ratio and a finite model score')
    return (tuple(quad), ratio, score)


def fitted_size(quad, ratio, w, h, cap):
    coords = np.asarray(quad).reshape(4, 2) * [w, h]
    top, right, bottom, left = np.linalg.norm(np.roll(coords, -1, axis=0) - coords, axis=1)
    w, h = min(cap, max(top, bottom)), min(cap, max(right, left))
    if w / h > ratio:
        w = h * ratio
    else:
        h = w / ratio
    return max(1, round(w)), max(1, round(h))


def render(photo, quad, ratio, cap):
    w, h = fitted_size(quad, ratio, photo.width, photo.height, cap)
    if tuple(quad) == FULL and math.isclose(ratio, photo.width / photo.height, rel_tol=1e-6):
        return photo.resize((w, h), Image.Resampling.LANCZOS)
    # Supersample before downsampling. Pre-shrink the source only to bound the
    # OpenCV input size and avoid aliasing from nearest-neighbor-sized strides.
    source = photo.copy()
    source.thumbnail((max(256, cap * 6),) * 2, Image.Resampling.LANCZOS)
    sw, sh = source.size
    rw, rh = w * 2, h * 2
    hmat = cv2.getPerspectiveTransform(CORNERS, np.asarray(quad, dtype=np.float32).reshape(4, 2))
    dst_edges = np.array([[1/rw, 0, .5/rw], [0, 1/rh, .5/rh], [0, 0, 1]])
    src_pixels = np.array([[sw, 0, -.5], [0, sh, -.5], [0, 0, 1]])
    warped = cv2.warpPerspective(np.asarray(source), src_pixels @ hmat @ dst_edges, (rw, rh),
                                 flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
    return Image.fromarray(warped).resize((w, h), Image.Resampling.LANCZOS)


def model_indexes(specs):
    models = {}
    for spec in specs:
        name, sep, path = spec.partition('=')
        if not sep or not name.strip() or not path or name in models or name == 'original':
            raise ValueError(f'invalid or duplicate --model NAME=PATH: {spec}')
        models[name] = index(Path(path), 'id')
    return models


def read_arms(models, rows, position):
    arms = {}
    for row in rows:
        cases = []
        for name, predictions in models.items():
            label = f'{name}/{row["id"]}'
            if row['id'] not in predictions:
                raise ValueError(f'{label}: missing model prediction')
            prediction = predictions[row['id']]
            for field in ('sha256', 'source_sha256'):
                if field in prediction and prediction[field] != row['sha256']:
                    raise ValueError(f'{label}: prediction source SHA-256 mismatch')
            choices = prediction.get('choices')
            if not isinstance(choices, list) or len(choices) < position:
                raise ValueError(f'{label}: missing choice {position}')
            cases.append((name, parse_choice(choices[position-1], label)))
        arms[row['id']] = cases
    return arms


def gallery(args):
    rows = select(args)
    models = model_indexes(args.model)
    columns = len(models) + int(args.original)
    if not 2 <= columns <= 6:
        raise ValueError('review requires two to six arms (models and optional original)')
    arms = read_arms(models, rows, args.choice)
    rng = random.Random(args.seed)
    rng.shuffle(rows)
    tile = args.side
    pad, label_h = 14, 30
    row_h = tile + label_h + pad
    page_w = (tile + pad) * columns + pad
    try:
        font = ImageFont.load_default(size=17)
    except TypeError:
        font = ImageFont.load_default()
    args.output.mkdir(parents=True, exist_ok=False)
    sheets = args.output / 'sheets'
    sheets.mkdir()
    key = []
    for start in range(0, len(rows), args.per_page):
        page_rows = rows[start:start+args.per_page]
        sheet = Image.new('RGB', (page_w, pad + row_h * len(page_rows)), '#e3e3e3')
        draw = ImageDraw.Draw(sheet)
        for pos, row in enumerate(page_rows):
            case = f'P{start+pos+1:04d}'
            photo = verified_photo(args.cohort.parent, row)
            source_ratio = photo.width / photo.height
            variants = list(arms[row['id']])
            if args.original:
                variants.append(('original', (FULL, source_ratio, None)))
            rng.shuffle(variants)
            panel = {}
            for i, (name, (quad, ratio, score)) in enumerate(variants):
                letter = chr(ord('A') + i)
                x, y = pad + i*(tile+pad), pad + pos*row_h
                draw.text((x+3, y+1), f'{case}  {letter}', fill='#151515', font=font)
                draw.rectangle((x, y+label_h, x+tile-1, y+label_h+tile-1), fill='#f4f4f4')
                view = render(photo, quad, ratio, tile)
                sheet.paste(view, (x+(tile-view.width)//2, y+label_h+(tile-view.height)//2))
                panel[letter] = {'model': name, 'quad': quad, 'ratio': ratio, 'score': score,
                                 'matches_original': quad == FULL and math.isclose(ratio, source_ratio, rel_tol=1e-6)}
            key.append({'case': case, 'id': row['id'], 'sha256': row['sha256'], 'source': row['source'],
                        'split': row['split'], 'panels': panel})
        sheet.save(sheets / f'page-{start//args.per_page+1:03d}.png')
    write_jsonl(args.output / 'key.jsonl', key)
    print(f'Prepared {len(key)} blind cases; share sheets/ only, not key.jsonl', file=sys.stderr)


def summary(args):
    key = index(args.key, 'case')
    judgments = index(args.judgments, 'case')
    if unknown := judgments.keys() - key.keys():
        raise ValueError(f'unknown judged case: {sorted(unknown)[0]}')
    model_names = {arm['model'] for row in key.values() for arm in row['panels'].values()}
    counts = {name: {'qualifying_cases': 0, 'top_pick': 0, 'tie_pick': 0, 'fractional_votes': 0.}
              for name in sorted(model_names)}
    skipped = ties = unskipped = 0
    for case, judgment in judgments.items():
        panels = key[case]['panels']
        pick = judgment.get('pick')
        if pick == 'skip':
            skipped += 1
            continue
        letters = list(panels) if pick == 'tie' else ([pick] if isinstance(pick, str) else pick)
        if (not isinstance(letters, list) or not letters or
                any(not isinstance(x, str) or x not in panels for x in letters) or len(letters) != len(set(letters))):
            raise ValueError(f'{case}: pick must be a panel letter, list of tied letters, "tie", or "skip"')
        ties += len(letters) > 1
        unskipped += 1
        for letter, arm in panels.items():
            bucket = counts[arm['model']]
            bucket['qualifying_cases'] += 1
            if letter in letters:
                bucket['top_pick' if len(letters) == 1 else 'tie_pick'] += 1
                bucket['fractional_votes'] += 1 / len(letters)
    for bucket in counts.values():
        n = bucket['qualifying_cases']
        bucket['vote_share'] = bucket['fractional_votes'] / n if n else None
    result = {'cases': len(key), 'judged': unskipped, 'missing': len(key) - len(judgments),
              'skipped': skipped, 'ties': ties, 'models': counts}
    print(json.dumps(result, indent=2, allow_nan=False))


def positive(value):
    v = int(value)
    if v < 1:
        raise argparse.ArgumentTypeError('expected a positive integer')
    return v


def selection_args(parser):
    parser.add_argument('cohort', type=Path, help='JSONL rows: id, path (relative), source, split, sha256')
    parser.add_argument('--split', help='filter cohort by split before selecting a range')
    parser.add_argument('--start', type=int, default=0, help='zero-based start in the filtered cohort')
    parser.add_argument('--limit', type=positive, help='max number of cases')
    parser.add_argument('--allow-test', action='store_true', help='permit held-out photos after checkpoint lock')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    a = commands.add_parser('prep', help='verify and encode 96x96 RGBA proxies')
    selection_args(a)
    a.add_argument('output', type=Path)
    a.set_defaults(func=prep)
    a = commands.add_parser('gallery', help='render blinded preference sheets')
    selection_args(a)
    a.add_argument('output', type=Path, help='new output directory')
    a.add_argument('--model', action='append', required=True, metavar='NAME=PREDICTIONS.jsonl')
    a.add_argument('--original', action='store_true', help='include the unmodified photo as a blinded arm')
    a.add_argument('--choice', type=positive, default=1, help='use this one-based recommendation from each model')
    a.add_argument('--side', type=positive, default=360, help='maximum width/height of each rendered preview')
    a.add_argument('--per-page', type=positive, default=5)
    a.add_argument('--seed', type=int, default=30219, help='deterministic blinding seed')
    a.set_defaults(func=gallery)
    a = commands.add_parser('summary', help='decode blinded JSONL picks and compute vote counts')
    a.add_argument('key', type=Path)
    a.add_argument('judgments', type=Path, help='JSONL rows: {"case":"P0001","pick":"A"}')
    a.set_defaults(func=summary)
    args = parser.parse_args()
    if getattr(args, 'start', 0) < 0:
        parser.error('--start must be nonnegative')
    if getattr(args, 'side', 360) > 1024 or getattr(args, 'per_page', 5) > 24:
        parser.error('--side must be <=1024 and --per-page <=24')
    try:
        args.func(args)
    except (OSError, ValueError, OverflowError, cv2.error) as error:
        parser.exit(1, f'{error}\n')


if __name__ == '__main__':
    main()
