#!/usr/bin/env python3
"""Build the flight planner's local datasets from frozen public-domain inputs.

From the repository root:
  python -m pip install Pillow==11.0.0
  python scripts/tools/flight-planner/build-data.py [--check]

The checked-in WebP was built with Pillow 11.0.0 and libwebp 1.4.0.
To refresh the snapshots intentionally, update their revisions and checksums
below, and review the expected airport count before rebuilding.
"""

import argparse
import csv
import hashlib
import io
import json
import os
from pathlib import Path
import re
import tempfile
from urllib.request import urlopen

from PIL import Image, ImageDraw


OUTPUT = Path(__file__).resolve().parents[3] / 'public/tools/flight-planner'
RAW = 'https://raw.githubusercontent.com'
# Official OurAirports daily export. Terms: https://ourairports.com/data/
AIRPORT_SOURCE = 'https://ourairports.com/data/'
# First publication of this pinned export in the local planner, not an upstream update timestamp.
AIRPORT_PUBLISHED_AT = '2026-11-30T06:20:44Z'
AIRPORT_CSV = (
    f'{RAW}/davidmegginson/ourairports-data/a72143c0bce3040286c5fef33d944bb083277d21/airports.csv',
    '50cce6903579b47937c293027b9e20777e2cf254991e92b977d190737bfc025d',
)
# Made with Natural Earth, 1:110m vector release v5.1.2 (public domain).
# Terms: https://www.naturalearthdata.com/about/terms-of-use/
NATURAL_EARTH = f'{RAW}/nvkelso/natural-earth-vector/f1890d9f152c896d250a77557a5751a93d494776/geojson'
COUNTRIES = (
    f'{NATURAL_EARTH}/ne_110m_admin_0_countries.geojson',
    '6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f',
)
BORDERS = (
    f'{NATURAL_EARTH}/ne_110m_admin_0_boundary_lines_land.geojson',
    'd42479fd79552cca4eec7f85fcdca717a790d29ff06be7676f1af0568c6d3f7c',
)
COASTLINE = (
    f'{NATURAL_EARTH}/ne_110m_coastline.geojson',
    '851f581ff5ffb844deed8ae1a9ce22e3c4bb3d74fa342cadb5d8e39b41ae7c3c',
)
TIERS = {'large_airport': 3, 'medium_airport': 2, 'small_airport': 1}
IATA = re.compile(r'[A-Z]{3}')
ICAO = re.compile(r'[A-Z]{4}')
EXPECTED_AIRPORT_COUNT = 4008
REQUIRED_CODES = set('NKG CZX WUX SZX CAN HKG MFM ZUH SHA PVG JFK LGA EWR LHR CDG'.split())
WIDTH, HEIGHT = 2048, 1024
SCALE = 3
OCEAN, LAND, BORDER, COAST = '#0d2a36', '#2b5b53', '#38635e', '#46766e'
ATTRIBUTION = b'''<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">
      <dc:source>Made with Natural Earth. 1:110m vector release v5.1.2 (public domain).</dc:source>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>'''


def fetch(source):
    url, expected_hash = source
    with urlopen(url, timeout=60) as response:
        data = response.read()
    digest = hashlib.sha256(data).hexdigest()
    if digest != expected_hash:
        raise ValueError(f'SHA-256 mismatch for {url}: expected {expected_hash}, got {digest}')
    return data


def airport_rows(data):
    best = {}
    content = io.StringIO(data.decode('utf-8-sig'), newline='')
    for row in csv.DictReader(content):
        tier = TIERS.get(row['type'])
        code = row['iata_code'].strip()
        if not tier or row['scheduled_service'] != 'yes' or not IATA.fullmatch(code):
            continue
        try:
            lat = float(row['latitude_deg'])
            lon = float(row['longitude_deg'])
        except ValueError:
            continue
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            continue
        # Favor the larger airport, then an assigned ICAO code, then the older source ID.
        rank = (tier, bool(ICAO.fullmatch(row['icao_code'])), -int(row['id']))
        if code not in best or rank > best[code][0]:
            best[code] = (rank, [code, row['name'].strip(), row['municipality'].strip(),
                                 round(lat, 5) or 0, round(lon, 5) or 0,
                                 row['iso_country'].strip(), tier])
    return [best[code][1] for code in sorted(best)]


def build_airports(data):
    rows = airport_rows(data)
    missing = REQUIRED_CODES - {row[0] for row in rows}
    if len(rows) != EXPECTED_AIRPORT_COUNT or missing:
        raise ValueError(f'Expected {EXPECTED_AIRPORT_COUNT} unique airports, got {len(rows)}; '
                         f'missing required codes: {", ".join(sorted(missing)) or "none"}')
    return (json.dumps({'schema_version': 1, 'published_at': AIRPORT_PUBLISHED_AT,
                        'source': AIRPORT_SOURCE, 'airports': rows}, ensure_ascii=False,
                       separators=(',', ':'), allow_nan=False) + '\n').encode('utf-8')


def shapes(source, geometry_type):
    for feature in json.loads(fetch(source))['features']:
        geometry = feature['geometry']
        if geometry['type'] == geometry_type:
            yield geometry['coordinates']
        elif geometry['type'] == f'Multi{geometry_type}':
            yield from geometry['coordinates']
        else:
            raise ValueError(f'Unexpected geometry in {source[0]}: {geometry["type"]}')


def project(points):
    return [(round((lon + 180) * (WIDTH * SCALE - 1) / 360),
             round((90 - lat) * (HEIGHT * SCALE - 1) / 180)) for lon, lat in points]


def build_earth():
    image = Image.new('RGB', (WIDTH * SCALE, HEIGHT * SCALE), OCEAN)
    draw = ImageDraw.Draw(image)
    # Natural Earth already splits polygons at +/-180, and closes Antarctica over
    # the whole South Pole. Leave those polygon closures in place for the fills.
    for exterior, *holes in shapes(COUNTRIES, 'Polygon'):
        draw.polygon(project(exterior), fill=LAND)
        for hole in holes:
            draw.polygon(project(hole), fill=OCEAN)
    # Use explicit Natural Earth line layers so polygon edges at the antimeridian
    # and the South Pole do not become artificial coastlines or borders.
    for source, color, width in ((BORDERS, BORDER, 2), (COASTLINE, COAST, 3)):
        for line in shapes(source, 'LineString'):
            draw.line(project(line), fill=color, width=width, joint='curve')
    image = image.resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
    with io.BytesIO() as encoded:
        image.save(encoded, 'WEBP', lossless=True, method=6, quality=100, xmp=ATTRIBUTION)
        return encoded.getvalue()


def replace_assets(assets):
    # Stage both validated outputs before replacing either deployed asset.
    OUTPUT.mkdir(parents=True, exist_ok=True)
    staged = {}
    try:
        for name, content in assets.items():
            with tempfile.NamedTemporaryFile(dir=OUTPUT, delete=False) as stream:
                staged[name] = Path(stream.name)
                stream.write(content)
        for name, temporary in staged.items():
            os.replace(temporary, OUTPUT / name)
    finally:
        for temporary in staged.values():
            temporary.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='rebuild in memory and verify committed bytes')
    args = parser.parse_args()
    assets = {'airports.json': build_airports(fetch(AIRPORT_CSV)), 'earth.webp': build_earth()}
    if args.check:
        for name, data in assets.items():
            path = OUTPUT / name
            if not path.is_file() or path.read_bytes() != data:
                parser.exit(1, f'{name} does not match the rebuilt asset\n')
    else:
        replace_assets(assets)
    print(f'{"Verified" if args.check else "Built"} {EXPECTED_AIRPORT_COUNT} airports and a '
          f'{WIDTH}x{HEIGHT} globe texture ({len(assets["earth.webp"]):,} bytes).')


if __name__ == '__main__':
    main()
