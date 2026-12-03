"""Build and check the exact ESM and compressed WGSL payloads served by Strata Courts."""
import argparse
import gzip
import io
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
GAME = ROOT / 'docs/games/strata-courts'
ENTRIES = {'app': 'app', 'city-view': 'city-render', 'district.worker': 'district.worker', 'gpu-light': 'gpu-light'}
LIGHT_PARTS = ('scene', 'tracing', 'surface', 'cache', 'screen', 'filter')
KERNELS = ('city-render.min.js', 'gpu-light.min.js', 'assets/raster.wgs', 'assets/lighting.wgs')
LIMIT = 66_000
WIRE_LIMIT = 36_000


def gzip_data(data):
    packed = io.BytesIO()
    with gzip.GzipFile(fileobj=packed, mode='wb', compresslevel=9, mtime=0) as writer:
        writer.write(data)
    return packed.getvalue()


def shader_packages(node, source):
    # Evaluate the same pure shader composers that source-mode fixtures import.
    # This preserves bindings, constants, interpolation and diagnostics exactly.
    export = '''
      import { vertex, cull, visibilitySurface } from './gpu-raster-wgsl.js';
      import { primerFragment, previewComposite } from './city-material.js';
      console.log(JSON.stringify({ vertex, cull, primerFragment, previewComposite, visibilitySurface }));
    '''
    result = subprocess.run([node, '--input-type=module', '-e', export], cwd=source,
                            stdout=subprocess.PIPE, check=True, encoding='utf-8')
    programs = json.loads(result.stdout)
    light = [(GAME / f'gpu-light-{part}.wgsl').read_text(encoding='utf-8')
                                                   for part in LIGHT_PARTS]
    lighting = '\n'.join(light)
    # Full-line comments can be elided without changing the WGSL token stream
    # or diagnostic line numbers. A block comment may nest, so leave it intact.
    if '/*' not in lighting:
        lighting = '\n'.join('' if line.lstrip().startswith('//') else line for line in lighting.split('\n'))
    return {'assets/raster.wgs': gzip_data(json.dumps(programs, separators=(',', ':')).encode()),
            'assets/lighting.wgs': gzip_data(lighting.encode())}


def check_closure(meta, source):
    inputs = json.loads(meta.read_text(encoding='utf-8'))['inputs']
    for filename in inputs:
        if not (source / filename).resolve().is_relative_to(source):
            raise SystemExit(f'Bundle imports code outside Strata Courts: {filename}')


def build(write):
    runner = shutil.which('npx.cmd') or shutil.which('npx')
    node = shutil.which('node')
    if not runner or not node:
        raise SystemExit('Install Node.js and npx to build Strata Courts.')
    with tempfile.TemporaryDirectory(prefix='strata-courts-esm-') as tmp:
        base = Path(tmp).resolve()
        source = base / 'source'
        source.mkdir()
        # Snapshot only input modules (the other games cannot be resolved here).
        for path in GAME.rglob('*.js'):
            if path.name.endswith('.min.js'):
                continue
            target = source / path.relative_to(GAME)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, target)
        (source / 'package.json').write_text('{"type":"module"}', encoding='utf-8')
        products = shader_packages(node, source)
        # Publish the raster decoder as part of the existing ESM. The HTML fetch
        # preload starts the small shader archive alongside this module and device setup.
        (source / 'city-material.js').write_text(
            "export {primerFragment,previewComposite} from './gpu-raster-wgsl.js';\n", encoding='utf-8')
        for entry, target in ENTRIES.items():
            if target == 'city-render':
                with (source / 'city-view.js').open('a', encoding='utf-8') as entry_file:
                    entry_file.write("\nexport {visibilitySurface} from './gpu-raster-wgsl.js';\n")
                (source / 'gpu-raster-wgsl.js').write_text('''
                    const entry = new URL(import.meta.url);
                    const url = new URL('./assets/raster.wgs', entry);
                    url.search = entry.search;
                    const response = await fetch(url, {signal: AbortSignal.timeout(45000)});
                    if (!response.ok) throw new Error(`Raster shaders: HTTP ${response.status}`);
                    const decoded = new Response(response.body.pipeThrough(new DecompressionStream('gzip')));
                    export const {vertex,cull,primerFragment,previewComposite,visibilitySurface} = await decoded.json();
                ''', encoding='utf-8')
            elif target == 'gpu-light':
                # Import the already evaluated city module with its deployment fingerprint.
                (source / 'gpu-raster-wgsl.js').write_text("const entry=new URL(import.meta.url); export const {visibilitySurface}=await import(new URL('city-render.min.js'+entry.search,entry));\n", encoding='utf-8')
            output = base / (target + '.min.js')
            meta = output.with_suffix('.json')
            subprocess.run([runner, '--yes', 'esbuild@0.27.3', entry + '.js', '--bundle', '--minify',
                            '--target=es2022', '--format=esm', '--legal-comments=eof',
                            '--external:./city-render.min.js*', '--external:./gpu-light.min.js*',
                            '--metafile=' + str(meta), '--outfile=' + str(output)], cwd=source, check=True)
            check_closure(meta, source)
            data = output.read_bytes().replace(b'\r\n', b'\n')
            if b'WebGLRenderer' in data or b'@license Three.js' in data:
                raise SystemExit(f'Unexpected Three.js runtime in {output.name}')
            products[output.name] = data
    total = sum(len(products[name]) for name in KERNELS)
    print('Renderer bytes: ' + ', '.join(f'{name} {len(products[name]):,}' for name in KERNELS))
    if total > LIMIT:
        raise SystemExit(f'Renderer is {total:,} bytes; expected at most {LIMIT:,}.')
    wire = sum(len(gzip_data(products[name])) if name.endswith('.js') else len(products[name]) for name in KERNELS)
    if wire > WIRE_LIMIT:
        raise SystemExit(f'Compressed renderer is {wire:,} bytes; expected at most {WIRE_LIMIT:,}.')
    # Validate every output and the budget before touching any shipped file.
    for filename, generated in products.items():
        actual = GAME / filename
        if write:
            actual.write_bytes(generated)
        else:
            resident = actual.read_bytes() if actual.is_file() else None
            if resident is not None and filename.endswith('.js'):
                resident = resident.replace(b'\r\n', b'\n')
            if resident != generated:
                raise SystemExit(f'Rebuild {filename} with --write')
    print(f'Complete renderer: {total:,} published bytes, {wire:,} gzip transfer bytes, including all WGSL.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--check', action='store_true')
    group.add_argument('--write', action='store_true')
    build(parser.parse_args().write)
