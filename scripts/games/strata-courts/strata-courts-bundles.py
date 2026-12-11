"""Build and check the Strata Courts browser bundles and size the SDF payload."""
import base64
import argparse
import gzip
import json
import re
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[3]
GAME = ROOT / 'public/games/strata-courts'
ENTRIES = {'app': 'app', 'city-view': 'city-render', 'district.worker': 'district.worker',
           'diagnostics': 'diagnostics'}
RENDER_BUNDLE = 'city-render.min.js'
SHADERS = ('sdf-scene.wgsl', 'sdf-light.wgsl', 'sdf-frame.wgsl')
LIMIT = 66_000
WIRE_LIMIT = 36_000


def check_closure(meta, source, allowed_shared=()):
    inputs = json.loads(meta.read_text(encoding='utf-8'))['inputs']
    for filename in inputs:
        path = (source / filename).resolve()
        if not path.is_relative_to(source) and path not in allowed_shared:
            raise SystemExit(f'Bundle imports code outside Strata Courts: {filename}')


def embed_shader(shader):
    """One UTF-8 packet, no runtime dependency or shader fetch on the critical path."""
    payload = bytearray(gzip.compress(shader.encode('utf-8'), compresslevel=9, mtime=0))
    payload[9] = 255  # OS-independent RFC 1952 header (including Python 3.11–3.12).
    packet = base64.b64encode(payload).decode('ascii')
    module = f'''let library;
export const shaderSource = () => library ??= (async () => {{
  const bytes = Uint8Array.from(atob('{packet}'), c => c.charCodeAt(0));
  const raw = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new TextDecoder('utf-8', {{fatal:true}}).decode(await new Response(raw).arrayBuffer());
}})();'''
    return packet, module


def build(write):
    runner = shutil.which('npx.cmd') or shutil.which('npx')
    if not runner:
        raise SystemExit('Install Node.js and npx to build Strata Courts.')
    bundle_names = {target + '.min.js' for target in ENTRIES.values()}
    unexpected = sorted(p.name for p in GAME.glob('*.min.js') if p.name not in bundle_names)
    if unexpected:
        raise SystemExit('Remove obsolete Strata Courts bundles: ' + ', '.join(unexpected))

    products = {}
    with tempfile.TemporaryDirectory(prefix='strata-courts-esm-') as tmp:
        base = Path(tmp).resolve()
        source = base / 'source/games' / GAME.name
        source.mkdir(parents=True)
        # Only the entries that use shared input, capture or downloads may include them.
        shared = source.parent / 'shared'
        shared.mkdir()
        shared_navigation = shared / 'navigation.js'
        shared_capture = shared / 'frame-capture.mjs'
        shared_hash = shared / 'world-hash.mjs'
        for path in (shared_navigation, shared_capture, shared_hash):
            shutil.copyfile(GAME.parent / 'shared' / path.name, path)
        shared_runtime = source.parents[1] / 'games/shared/game-runtime.mjs'
        shared_runtime.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(GAME.parents[0] / 'shared/game-runtime.mjs', shared_runtime)
        shared_storage = shared_runtime.with_name('game-storage.mjs')
        shutil.copyfile(GAME.parents[0] / 'shared/game-storage.mjs', shared_storage)
        site_modules = source.parents[1] / 'js'
        site_modules.mkdir(parents=True, exist_ok=True)
        shared_browser_utils = site_modules / 'browser-utils.mjs'
        shared_copy_feedback = site_modules / 'copy-feedback.mjs'
        shutil.copyfile(ROOT / 'public/js/browser-utils.mjs', shared_browser_utils)
        shutil.copyfile(ROOT / 'public/js/copy-feedback.mjs', shared_copy_feedback)
        dependencies = {'app': (shared_navigation,), 'city-view': (shared_capture,),
                        'district.worker': (shared_hash,), 'diagnostics': (shared_capture, shared_runtime, shared_storage,
                                                                           shared_browser_utils, shared_copy_feedback, shared_hash)}
        for path in GAME.rglob('*.js'):
            if path.name.endswith('.min.js'):
                continue
            target = source / path.relative_to(GAME)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, target)
        (source / 'package.json').write_text('{"type":"module"}', encoding='utf-8')
        # WGSL has no string literals; remove line comments and whitespace
        # around single delimiters without joining identifiers or operators.
        shader = '\n'.join((GAME / name).read_text(encoding='utf-8') for name in SHADERS)
        shader = re.sub(r'//[^\n]*', '', shader)
        shader = re.sub(r'\s*([,;:{}()\[\]])\s*', r'\1', shader)
        shader = re.sub(r'\s+', ' ', shader).strip()
        if re.search(r'@(vertex|fragment)\b', shader):
            raise SystemExit('Strata Courts shaders must be compute-only')
        packet, loader = embed_shader(shader)
        (source / 'shader-source.js').write_text(loader, encoding='utf-8')
        # Exercise the actual browser-native decode path before publishing any bundle.
        decoded = subprocess.check_output(['node', '--input-type=module', '-e',
            "import {shaderSource} from './shader-source.js';process.stdout.write(await shaderSource())"], cwd=source)
        if decoded != shader.encode('utf-8') or '@compute' not in shader:
            raise SystemExit('Embedded compute library does not round trip.')
        for entry, target in ENTRIES.items():
            output = base / (target + '.min.js')
            meta = output.with_suffix('.json')
            subprocess.run([runner, '--yes', 'esbuild@0.27.3', entry + '.js', '--bundle', '--minify',
                            '--target=es2022', '--format=esm', '--legal-comments=eof',
                            '--metafile=' + str(meta), '--outfile=' + str(output)], cwd=source, check=True)
            check_closure(meta, source, dependencies.get(entry, ()))
            data = output.read_bytes().replace(b'\r\n', b'\n')
            if entry != 'diagnostics' and b'putImageData' in data:
                raise SystemExit(f'Capture encoding must stay in the lazy diagnostics bundle, not {output.name}')
            for raster in (b'WebGLRenderer', b'@vertex', b'@fragment', b'createRenderPipeline', b'beginRenderPass',
                           b'setVertexBuffer', b'setIndexBuffer', b'drawElements'):
                if raster in data:
                    raise SystemExit(f'Unexpected raster stage {raster!r} in {output.name}')
            products[output.name] = data

    # Includes the actual shader code sent to createShaderModule, not just its JS loader.
    renderer = {RENDER_BUNDLE: products[RENDER_BUNDLE]}
    if packet.encode('ascii') not in renderer[RENDER_BUNDLE] or b'sdf-scene.wgsl' in renderer[RENDER_BUNDLE]:
        raise SystemExit('Renderer must embed its shader library.')
    total = sum(map(len, renderer.values()))
    wire = sum(len(gzip.compress(data, compresslevel=9, mtime=0)) for data in renderer.values())
    print('Renderer bytes: ' + ', '.join(f'{name} {len(data):,}' for name, data in renderer.items()))
    if total > LIMIT:
        raise SystemExit(f'Renderer is {total:,} bytes; expected at most {LIMIT:,}.')
    if wire > WIRE_LIMIT:
        raise SystemExit(f'Compressed renderer is {wire:,} bytes; expected at most {WIRE_LIMIT:,}.')
    # Validate every output and the budget before touching any shipped file.
    for filename, generated in products.items():
        actual = GAME / filename
        resident = actual.read_bytes().replace(b'\r\n', b'\n') if actual.is_file() else None
        if resident == generated:
            continue
        if write:
            actual.write_bytes(generated)
        else:
            raise SystemExit(f'Rebuild {filename} with --write')
    print(f'Complete renderer: {total:,} published bytes, {wire:,} bytes with gzip, including all WGSL.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--check', action='store_true')
    group.add_argument('--write', action='store_true')
    build(parser.parse_args().write)
