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
GAME = ROOT / 'docs/games/strata-courts'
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


def gzip_packet(data):
    try:
        from zopfli.gzip import compress
    except ImportError as err:
        raise SystemExit('Install the build-only encoder: python -m pip install zopfli==0.2.3.post1') from err
    # The browser still decodes standard gzip; Zopfli is used only at release time.
    payload = bytearray(compress(data, numiterations=20))
    payload[9] = 255  # OS-independent RFC 1952 header (including Python 3.11–3.12).
    return base64.b64encode(payload).decode('ascii')


def embed_shader(shader):
    """One UTF-8 packet, no runtime dependency or shader fetch on the critical path."""
    packet = gzip_packet(shader.encode('utf-8'))
    module = f'''let library;
export const shaderSource = () => library ??= (async () => {{
  const bytes = Uint8Array.from(atob('{packet}'), c => c.charCodeAt(0));
  const raw = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new TextDecoder('utf-8', {{fatal:true}}).decode(await new Response(raw).arrayBuffer());
}})();'''
    return packet, module


def render_catalog(source):
    """Publish the compiler's inputs, not the WFC solver, with the renderer.

    This is the canonical module alphabet, NOT generated cities. Verify all
    three typed arrays byte-for-byte before accepting the projection.
    """
    def node(code):
        return subprocess.check_output(['node', '--input-type=module', '-e', code], cwd=source)

    fingerprint = """import {createHash} from 'node:crypto';
import {modules,ops,primitives} from './sdf-kit.js';
for(const a of [modules,ops,primitives])console.log(createHash('sha256').update(new Uint8Array(a.buffer,a.byteOffset,a.byteLength)).digest('hex'));"""
    reference = node(fingerprint)
    # Serialize the *compiled alphabet* (not a single world tile). Inline the
    # op IDs only once per interned program. The large broad-phase mask tail is
    # reproducible from its bounds with the exact source compiler function.
    raw = node("""import {modules as H,ops,primitives as P} from './sdf-kit.js';
const ids=[],map=[],length=[],flags=[],water=[],program=new Map();let end=0;
for(let i=0;i<H.length;i+=4){const [first,n,meta,wet]=H.subarray(i,i+4),key=first+':'+n+':'+meta+':'+wet;
  if(!program.has(key)){if(first!==end||(meta&0xffffff80)!==-2147483648)throw Error('Unknown program ABI');
    program.set(key,length.length);length.push(n);flags.push(meta&127);water.push(wet);ids.push(...ops.subarray(first,first+n));end+=n+(n>=6?30:0);}
  // Program addresses increase monotonically except when a recipe reuses an older program.
  map.push(program.get(key)-i/4);}
if(end!==ops.length||ids.some(i=>i>65535))throw Error('Unsupported prototype ABI');
const raw=new Uint32Array(P.buffer),palette=Uint32Array.from([...new Set(raw)].sort((a,b)=>a-b)),dict=new Map(Array.from(palette,(k,j)=>[k,j]));
const words=P.length/8<=255?Uint8Array:Uint16Array,coeff=palette.length<=256?Uint8Array:Uint16Array;
for(const a of [Uint32Array.of(map.length,length.length,P.length,palette.length),palette,Int16Array.from(map),words.from(water),words.from(ids),coeff.from(raw,k=>dict.get(k)),Uint8Array.from(length),Uint8Array.from(flags)])process.stdout.write(Buffer.from(a.buffer));""")
    packet = gzip_packet(raw)
    water = float(node("import {KIT_WATER} from './kit-catalog.js'; console.log(KIT_WATER)"))
    (source / 'kit-catalog.js').write_text(f'export const KIT_WATER={water};', encoding='utf-8')
    (source / 'sdf-kit.js').write_text(f"""import {{appendCandidateMasks}} from './sdf-masks.js';
const bytes=Uint8Array.from(atob('{packet}'),c=>c.charCodeAt(0));
const data=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
const [nr,n,np,nc]=new Uint32Array(data,0,4),dictionary=new Uint32Array(data,16,nc),mapping=new Int16Array(data,16+4*nc,nr);
const unit=np/8<=255?1:2,idx=(offset,count,size)=>size===1?new Uint8Array(data,offset,count):Uint16Array.from({{length:count}},(_,i)=>new DataView(data).getUint16(offset+2*i,true));
const lengths=new Uint8Array(data,data.byteLength-2*n,n),flags=new Uint8Array(data,data.byteLength-n),codes=lengths.reduce((a,b)=>a+b,0);
const at=16+4*nc+2*nr,wet=idx(at,n,unit),ids=idx(at+unit*n,codes,unit),values=idx(at+unit*(n+codes),np,nc<=256?1:2);
export const primitives=new Float32Array(Uint32Array.from(values,k=>dictionary[k]).buffer),modules=new Uint32Array(nr*4);
const starts=[],words=[];let cursor=0;
for(const len of lengths){{const first=words.length;starts.push(first);words.push(...ids.subarray(cursor,cursor+len));cursor+=len;appendCandidateMasks(words,first,len,primitives);}}
for(let i=0;i<nr;i++){{const k=i+mapping[i];modules.set([starts[k],lengths[k],flags[k]|0x80000000,wet[k]],4*i);}}
export const ops=Uint32Array.from(words);""", encoding='utf-8')
    if node(fingerprint) != reference:
        raise SystemExit('Renderer recipe projection changed a GPU address, primitive or traversal mask.')


def compact_identifiers(shader):
    """Rename private identifiers only; never change an entry point or builtin.

    This is a token substitution for this compute library, not a WGSL parser.
    Keep attribute arguments, externals, overrides, and vector swizzles intact.
    Fresh upper-case prefixes cannot name a WGSL keyword, scalar or builtin.
    """
    token = re.compile(r'\b[A-Za-z_]\w*\b')
    names = token.findall(shader)
    used = set(names)
    functions = set(re.findall(r'\bfn (\w+)\(', shader))
    private = set(re.findall(r'\b(?:fn|struct|let|const|var(?:<[^>]+>)?) (\w+)', shader))
    calls = set(re.findall(r'\b(\w+)\(', shader))
    public = set(re.findall(r'@compute\s*@workgroup_size\([^)]+\)\s*fn (\w+)', shader))
    public.update(re.findall(r'\boverride (\w+)', shader))
    for arg in re.findall(r'@\w+\(([^()]*)\)', shader):
        public.update(token.findall(arg))
    private -= public | (calls - functions)
    alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
    aliases = (a+b for a in alphabet[:26] for b in alphabet if a+b not in used)
    mapping = {k: next(aliases) for k in sorted(private, key=lambda k: (-names.count(k), k))
               if len(k)>2 and not re.fullmatch('[xyzwrgba]+', k)}
    return token.sub(lambda m: mapping.get(m[0], m[0]), shader)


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
        source = base / 'source' / GAME.name
        source.mkdir(parents=True)
        # Snapshot this game and only the explicitly shared app input.
        shared_navigation = source.parent / 'shared/navigation.js'
        shared_navigation.parent.mkdir()
        shutil.copyfile(GAME.parent / 'shared/navigation.js', shared_navigation)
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
        shader = compact_identifiers(shader)
        packet, loader = embed_shader(shader)
        (source / 'shader-source.js').write_text(loader, encoding='utf-8')
        # Exercise the actual browser-native decode path before publishing any bundle.
        decoded = subprocess.check_output(['node', '--input-type=module', '-e',
            "import {shaderSource} from './shader-source.js';process.stdout.write(await shaderSource())"], cwd=source)
        if decoded != shader.encode('utf-8') or '@compute' not in shader:
            raise SystemExit('Embedded compute library does not round trip.')
        # Renderer goes last: only its staging copy receives the verified projection.
        for entry, target in sorted(ENTRIES.items(), key=lambda pair: pair[0] == 'city-view'):
            if entry == 'city-view':
                render_catalog(source)
            output = base / (target + '.min.js')
            meta = output.with_suffix('.json')
            subprocess.run([runner, '--yes', 'esbuild@0.27.3', entry + '.js', '--bundle', '--minify',
                            '--target=es2022', '--format=esm', '--legal-comments=eof',
                            '--metafile=' + str(meta), '--outfile=' + str(output)], cwd=source, check=True)
            check_closure(meta, source, (shared_navigation,) if entry == 'app' else ())
            data = output.read_bytes().replace(b'\r\n', b'\n')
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
