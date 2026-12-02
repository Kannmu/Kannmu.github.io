"""Rebuild or verify the exact ESM payloads served by Foldlight."""
import argparse
import gzip
import io
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
GAME = ROOT / 'docs/games/foldlight'
ENTRIES = {'app': 'app', 'city-view': 'city-render', 'district.worker': 'district.worker', 'gpu-light': 'gpu-light'}


def build(write):
    runner = shutil.which('npx.cmd') or shutil.which('npx')
    if not runner:
        raise SystemExit('Install Node.js and npx to build Foldlight.')
    shader = b'\n'.join((GAME / f'gpu-light-{part}.wgsl').read_bytes().replace(b'\r\n', b'\n')
                        for part in ('scene', 'probes', 'screen'))
    packed = io.BytesIO()
    with gzip.GzipFile(fileobj=packed, mode='wb', mtime=0) as writer:
        writer.write(shader)
    path = GAME / 'assets/lighting.wgs'
    if write:
        path.write_bytes(packed.getvalue())
    elif not path.exists() or gzip.decompress(path.read_bytes()) != shader:
        raise SystemExit('Rebuild the lighting shader archive with --write')
    kernel_bytes = path.stat().st_size
    with tempfile.TemporaryDirectory(prefix='foldlight-esm-') as tmp:
        for source, target in ENTRIES.items():
            name = target + '.min.js'
            output = Path(tmp) / name
            subprocess.run([runner, '--yes', 'esbuild@0.27.3', str(GAME / (source + '.js')), '--bundle',
                            '--minify', '--target=es2022', '--format=esm', '--legal-comments=eof',
                            '--external:./city-render.min.js*', '--external:./gpu-light.min.js*',
                            '--outfile=' + str(output)], cwd=ROOT, check=True)
            data = output.read_bytes()
            if target in ('city-render', 'gpu-light'):
                kernel_bytes += len(data)
            if b'WebGLRenderer' in data or b'@license Three.js' in data:
                raise SystemExit(f'Unexpected Three.js runtime in {name}')
            actual = GAME / name
            if write:
                actual.write_bytes(data)
            elif not actual.is_file() or actual.read_bytes().replace(b'\r\n', b'\n') != data.replace(b'\r\n', b'\n'):
                raise SystemExit(f'Rebuild {name} with --write')
    if kernel_bytes > 60_000:
        raise SystemExit(f'Renderer, including lighting, is {kernel_bytes:,} bytes; expected at most 60,000.')
    print(f'Complete renderer: {kernel_bytes:,} published bytes, including WGSL.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--check', action='store_true')
    group.add_argument('--write', action='store_true')
    build(parser.parse_args().write)
