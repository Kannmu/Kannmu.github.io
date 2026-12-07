"""Capture fixed Strata Courts views or inspect their world through the game API."""

import argparse
import base64
import binascii
from contextlib import contextmanager, nullcontext
from functools import partial
from http.server import ThreadingHTTPServer
from importlib import import_module, util
import json
import math
from pathlib import Path
import re
import struct
import sys
from threading import Thread
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit


SCHEMA_VERSION = 1
COMMON = ('camera', 'width', 'height', 'radius', 'mobile', 'source', 'districts', 'far', 'frames')
SCENARIO_KEYS = set(COMMON) | {
    'name', 'seed', 'position', 'yaw', 'pitch', 'lookAt', 'modes',
    'inspect', 'inspectOnly', 'vertex', 'cell',
}
ENTRY = r'/games/strata-courts(?:/zh)?(?:/index\.html|/)?$'
WINDOWS_NAMES = {'con', 'prn', 'aux', 'nul'} | {f'{p}{i}' for p in ('com', 'lpt') for i in range(1, 10)}
POINTER_GUARD = '''
Element.prototype.requestPointerLock = function () {
  globalThis.__strataCapturePointerLockAttempted = true;
  throw new Error('Strata capture must not request native Pointer Lock');
};
'''
WAIT_FOR_API = '''() => {
  const game = document.querySelector('#game');
  return game?.dataset.state === 'error' || game?.dataset.capture === 'error' ||
    (Boolean(window.strataCourtsDiagnostics) && game?.dataset.state === 'ready');
}'''
CALL_API = '''async ({ method, options, timeout }) => {
  let timer;
  try {
    return await Promise.race([
      window.strataCourtsDiagnostics[method](options),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${method} timed out`)), timeout);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}'''


def safe_name(value, what):
    if (not isinstance(value, str) or not re.fullmatch(r'[a-z0-9][a-z0-9_-]{0,63}', value)
            or value in WINDOWS_NAMES):
        raise ValueError(f'Invalid {what} {value!r}; use a lowercase ASCII name with letters, digits, - or _')
    return value


def number(value, what):
    if type(value) not in (int, float):
        raise ValueError(f'{what} must be a finite number')
    try:
        if math.isfinite(value):
            return value
    except OverflowError:
        pass
    raise ValueError(f'{what} must be a finite number')


def integer(value, what):
    if type(value) is not int or abs(value) > 2**53 - 1:
        raise ValueError(f'{what} must be a safe integer')
    return value


def triple(value, what, validator=number):
    if not isinstance(value, (list, tuple)) or len(value) != 3:
        raise ValueError(f'{what} must have exactly three coordinates')
    return [validator(component, what) for component in value]


def camera_from(raw):
    explicit = ('position', 'yaw', 'pitch', 'lookAt')
    if 'camera' in raw:
        camera = raw['camera']
        if (any(k in raw for k in explicit) or not isinstance(camera, dict)
                or set(camera) != {'position', 'yaw', 'pitch'}):
            raise ValueError('camera requires position, yaw and pitch; do not combine it with other pose options')
        return camera_from(camera)
    if not any(k in raw for k in explicit):
        return None
    if 'position' not in raw:
        raise ValueError('A camera pose requires position')
    position = triple(raw['position'], 'position')
    if 'lookAt' in raw:
        if 'yaw' in raw or 'pitch' in raw:
            raise ValueError('lookAt cannot be combined with yaw or pitch')
        delta = [a - b for a, b in zip(triple(raw['lookAt'], 'lookAt'), position)]
        dx, dy, dz = [number(v, 'lookAt offset') for v in delta]
        level = math.hypot(dx, dz)
        if level == 0 and dy == 0:
            raise ValueError('lookAt must differ from position')
        # The game's forward vector is (-sin(yaw)*cos(pitch), sin(pitch), -cos(yaw)*cos(pitch)).
        yaw = math.atan2(-dx, -dz) if level else 0
        pitch = math.atan2(dy, level)
    else:
        if 'yaw' not in raw or 'pitch' not in raw:
            raise ValueError('Supply both yaw and pitch in radians, or use lookAt')
        yaw, pitch = (number(raw[k], k) for k in ('yaw', 'pitch'))
    return {'position': position, 'yaw': yaw, 'pitch': pitch}


def mode_keys(value):
    if value == 'all':
        return None
    if isinstance(value, str):
        value = [item.strip() for item in value.split(',')]
    if not isinstance(value, list) or not value:
        raise ValueError('modes must be "all" or a non-empty list of mode keys')
    keys = [safe_name(key, 'mode key') for key in value]
    keys = ['traversal' if key == 'steps' else key for key in keys]
    if len(set(keys)) != len(keys) or 'all' in keys:
        raise ValueError('Use "all" by itself, or list each mode key only once')
    return keys


def scenario(raw):
    if not isinstance(raw, dict) or set(raw) - SCENARIO_KEYS:
        extra = ', '.join(sorted(set(raw) - SCENARIO_KEYS)) if isinstance(raw, dict) else ''
        raise ValueError(f'Invalid scenario{": unknown fields " + extra if extra else "; expected an object"}')
    name = safe_name(raw.get('name', 'spawn'), 'scenario name')
    seed = raw.get('seed', 'sun-court')
    if not isinstance(seed, str) or not seed.strip():
        raise ValueError(f'{name}: seed must be a non-empty string')
    for key in ('mobile', 'inspect', 'inspectOnly'):
        if key in raw and type(raw[key]) is not bool:
            raise ValueError(f'{name}: {key} must be true or false')
    options = {k: raw[k] for k in COMMON if k != 'camera' and k in raw}
    camera = camera_from(raw)
    if camera is not None:
        options['camera'] = camera
    for key in ('width', 'height', 'radius'):
        if key in options:
            value = integer(options[key], key)
            if not (0 <= value <= 2 if key == 'radius' else value >= 1):
                raise ValueError(f'{name}: {key} must be ' + ('between 0 and 2' if key == 'radius' else 'positive'))
    if 'frames' in options and not 1 <= integer(options['frames'], 'frames') <= 128:
        raise ValueError(f'{name}: frames must be between 1 and 128')
    if options.get('source', 'seed') not in ('seed', 'live'):
        raise ValueError(f'{name}: source must be seed or live')
    if 'far' in options and number(options['far'], 'far') <= 0:
        raise ValueError(f'{name}: far must be positive')
    if 'districts' in options:
        if not isinstance(options['districts'], list) or not options['districts']:
            raise ValueError(f'{name}: districts must be a non-empty list of integer coordinate triples')
        options['districts'] = [triple(item, 'district', integer) for item in options['districts']]
    inspect_inputs = {k: triple(raw[k], k, integer) for k in ('vertex', 'cell') if k in raw}
    inspect_only = raw.get('inspectOnly', False)
    modes = mode_keys(raw.get('modes', 'all'))
    if inspect_only and modes is not None:
        raise ValueError(f'{name}: do not select modes for an inspect-only scenario')
    return {'name': name, 'seed': seed, 'options': options, 'modes': modes,
            'inspect': inspect_only or raw.get('inspect', False) or bool(inspect_inputs),
            'inspectOnly': inspect_only, 'inspectInputs': inspect_inputs}


def load_json(path):
    def no_duplicates(pairs):
        result = dict(pairs)
        if len(result) != len(pairs):
            raise ValueError(f'{path}: duplicate JSON field')
        return result

    with path.open(encoding='utf-8-sig') as file:
        return json.load(file, object_pairs_hook=no_duplicates)


def replay_inputs(path):
    data = load_json(path)
    if not isinstance(data, dict):
        raise ValueError(f'{path}: expected a Strata Courts diagnostics object')
    camera = data.get('camera')
    scene = data.get('scene')
    if camera is None and isinstance(scene, dict):
        camera = scene.get('camera')
    if camera is None and isinstance(data.get('pose'), dict):
        pose = data['pose']
        if {'cameraMeters', 'yawRadians', 'pitchRadians'} <= set(pose):
            camera = {'position': pose['cameraMeters'], 'yaw': pose['yawRadians'], 'pitch': pose['pitchRadians']}
    if camera is None or 'seed' not in data:
        raise ValueError(f'{path}: report must contain both a seed and camera pose')
    replay = {'seed': data['seed'], 'camera': camera}
    if isinstance(scene, dict):
        replay.update((key, scene[key]) for key in ('width', 'height', 'far', 'mobile', 'districts', 'frames')
                      if scene.get(key) is not None)
    columns = data.get('columns')
    selected = columns.get('selected') if isinstance(columns, dict) else None
    if isinstance(selected, dict) and selected.get('vertex') is not None:
        replay['vertex'] = selected['vertex']
    # The geometry is rebuilt from the recorded seed; no prior live tab is required.
    return replay


def target_url(base, seed=None):
    parts = urlsplit(base)
    if parts.scheme not in ('https', 'http') or not parts.hostname or parts.username is not None:
        raise ValueError('Target must be an HTTP(S) base URL or Strata Courts entry URL')
    path = parts.path
    if re.search(ENTRY, path):
        if not path.endswith(('/', '.html')):
            path += '/'
    else:
        path = path.rstrip('/') + '/games/strata-courts/'
    query = [(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True)
             if k not in ('debug', 'capture', 'no-pointer-lock', 'seed')]
    query.extend((('debug', '1'), ('capture', '1')))
    if seed is not None:
        query.append(('seed', seed))
    return urlunsplit(parts._replace(path=path, query=urlencode(query) + '&no-pointer-lock', fragment=''))


@contextmanager
def serve_site(directory):
    directory = directory.resolve(strict=True)
    if not (directory / 'games' / 'strata-courts' / 'index.html').is_file():
        raise ValueError(f'No built Strata Courts entry under {directory}')
    source = Path(__file__).resolve().parents[2] / 'site' / 'preview' / 'serve-site.py'
    spec = util.spec_from_file_location('capture_serve_site', source)
    module = util.module_from_spec(spec)
    spec.loader.exec_module(module)

    class QuietSiteHandler(module.SiteHandler):
        def log_message(self, _format, *_args):
            pass

    handler = partial(QuietSiteHandler, directory=directory)
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f'http://127.0.0.1:{server.server_port}'
        finally:
            server.shutdown()
            thread.join()


def call_api(page, method, options, timeout):
    return page.evaluate(CALL_API, {'method': method, 'options': options, 'timeout': timeout})


def start_page(context, page_url, timeout):
    errors = []
    page = context.new_page()
    import_module('strata-courts-smoke').watch_errors(page, errors)
    try:
        response = page.goto(page_url, wait_until='domcontentloaded', timeout=timeout)
        if response is not None and not response.ok:
            raise RuntimeError(f'HTTP {response.status} loading {page_url}')
        try:
            page.wait_for_function(WAIT_FOR_API, timeout=timeout)
        except Exception as error:
            raise RuntimeError(f'Diagnostics API did not load at {page_url}; use a build with capture support') from error
        flags = page.evaluate('''() => ({
          api: Boolean(window.strataCourtsDiagnostics),
          failed: document.querySelector('#game[data-state="error"]') !== null,
          status: document.querySelector('#status')?.textContent?.trim()
        })''')
        if flags['failed'] or not flags['api']:
            raise RuntimeError(f"Game failed to load at {page_url}: {flags.get('status') or 'see browser errors'}")
        check_page(page, errors)
        return page, errors
    except Exception as error:
        if errors and not all(item in str(error) for item in errors):
            raise RuntimeError(f'{error}\n' + '\n'.join(errors)) from error
        raise


def check_page(page, errors):
    if page.evaluate('() => Boolean(globalThis.__strataCapturePointerLockAttempted)'):
        raise RuntimeError('The game attempted to request native Pointer Lock (blocked)')
    if errors:
        raise RuntimeError('\n'.join(errors))


def catalog_from(description):
    if (not isinstance(description, dict) or not isinstance(description.get('modes'), list)
            or not description['modes']):
        raise RuntimeError('describe() returned no mode catalog')
    catalog = {}
    for mode in description['modes']:
        if not isinstance(mode, dict) or type(mode.get('id')) is not int or not isinstance(mode.get('label'), str):
            raise RuntimeError('describe() returned an invalid mode record')
        key = safe_name(mode.get('key'), 'browser mode key')
        if key in catalog:
            raise RuntimeError(f'describe() returned duplicate mode key {key!r}')
        catalog[key] = mode
    return catalog


def capture_png(result, mode):
    if (not isinstance(result, dict) or not isinstance(result.get('mode'), dict)
            or result['mode'].get('key') != mode):
        raise RuntimeError(f'capture({mode}) returned a different mode')
    try:
        data = base64.b64decode(result['png'], validate=True)
        if data[:16] != b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR':
            raise ValueError('missing PNG header')
        width, height = struct.unpack('>II', data[16:24])
        if not width or not height or (width, height) != (result['width'], result['height']):
            raise ValueError('PNG dimensions disagree with the capture report')
        return data
    except (ValueError, KeyError, TypeError, binascii.Error, struct.error) as error:
        raise RuntimeError(f'capture({mode}) returned an invalid PNG: {error}') from error


def output_root(path):
    root = path.expanduser().absolute()
    root.mkdir(parents=True, exist_ok=True)
    if any(root.iterdir()):
        raise ValueError(f'Output directory is not empty: {root}')
    return root.resolve(strict=True)


def write_json(path, data):
    text = json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + '\n'
    with path.open('x', encoding='utf-8', newline='\n') as file:
        file.write(text)


def run_capture(context, base, scenarios, root, timeout):
    report = {'schemaVersion': SCHEMA_VERSION, 'operation': 'capture', 'scenarios': []}
    page = None
    for config in scenarios:
        name, seed, options = (config[k] for k in ('name', 'seed', 'options'))
        route = target_url(base, seed)
        try:
            if page is None or route != current_route:
                if page is not None:
                    page.close()
                page, errors = start_page(context, route, timeout)
                current_route = route
                description = call_api(page, 'describe', {}, timeout)
                catalog = catalog_from(description)
            keys = [] if config['inspectOnly'] else config['modes'] or list(catalog)
            missing = set(keys) - catalog.keys()
            if missing:
                raise ValueError(f'Unknown mode(s): {", ".join(sorted(missing))}; available: {", ".join(catalog)}')
            prepared = (call_api(page, 'prepare', options, timeout)
                        if page.evaluate("() => typeof window.strataCourtsDiagnostics.prepare === 'function'") else None)
            scene = prepared if isinstance(prepared, dict) else {}
            fixed_options = {'sceneId': scene['sceneId']} if scene.get('sceneId') is not None else options
            check_page(page, errors)
            directory = root / name
            directory.mkdir()
            item = {'name': name, 'url': page.url, 'seed': description.get('seed', seed),
                    'build': description.get('build'), 'apiSchemaVersion': description.get('schemaVersion'),
                    'inputs': {'seed': seed, **options, **config['inspectInputs']},
                    'camera': scene.get('camera', options.get('camera', description.get('camera'))),
                    'scene': prepared, 'images': []}
            if config['inspect']:
                inspected = call_api(page, 'inspect', {**fixed_options, **config['inspectInputs']}, timeout)
                check_page(page, errors)
                write_json(directory / 'inspect.json', inspected)
                item['inspect'] = (directory / 'inspect.json').relative_to(root).as_posix()
            for key in keys:
                result = call_api(page, 'capture', {**fixed_options, 'mode': key}, timeout)
                check_page(page, errors)
                data = capture_png(result, key)
                image = directory / f'{key}.png'
                with image.open('xb') as file:
                    file.write(data)
                item['images'].append({k: v for k, v in result.items() if k != 'png'}
                                      | {'path': image.relative_to(root).as_posix()})
            report['scenarios'].append(item)
        except Exception as error:
            raise RuntimeError(f'{name} (seed {seed!r}): {error}') from error
    manifest = root / 'manifest.json'
    write_json(manifest, report)
    return manifest


def parse_args(argv):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base', nargs='?', help='Site base URL or full game entry URL (English or Chinese)')
    parser.add_argument('--site', type=Path, help='Built Jekyll site to serve on private loopback')
    parser.add_argument('--out', type=Path, help='New or empty local directory for PNGs and JSON')
    parser.add_argument('--seed', help='Seed (default: target URL seed, or sun-court)')
    parser.add_argument('--name', help='Output scenario name (default: spawn)')
    parser.add_argument('--batch', type=Path, help='Version 1 scenario JSON; scenario fields override shared flags')
    parser.add_argument('--modes', help='Comma-separated keys, or all (default)')
    parser.add_argument('--list-modes', action='store_true', help='Print the target build and modes as JSON, then exit')
    parser.add_argument('--inspect', action='store_true', default=None, help='Also write an inspect.json report')
    parser.add_argument('--inspect-only', dest='inspectOnly', action='store_true', default=None,
                        help='Write diagnostics without PNGs')
    parser.add_argument('--replay', type=Path, help='Load seed, camera and available settings from diagnostics JSON')
    parser.add_argument('--position', type=float, nargs=3, metavar=('X', 'Y', 'Z'))
    parser.add_argument('--yaw', type=float, help='Camera yaw in radians')
    parser.add_argument('--pitch', type=float, help='Camera pitch in radians')
    parser.add_argument('--look-at', dest='lookAt', type=float, nargs=3, metavar=('X', 'Y', 'Z'),
                        help='Point the camera at these world coordinates instead of supplying angles')
    parser.add_argument('--vertex', type=int, nargs=3, metavar=('VX', 'GY', 'VZ'),
                        help='Inspect a 4 m lattice vertex at Y layer GY')
    parser.add_argument('--cell', type=int, nargs=3, metavar=('GX', 'GY', 'GZ'), help='Inspect a 4 m lattice cell')
    parser.add_argument('--frames', type=int, help='Fixed-pose convergence frames per lighting capture (1–128; default 32)')
    parser.add_argument('--width', type=int, help='Capture width in pixels')
    parser.add_argument('--height', type=int, help='Capture height in pixels')
    parser.add_argument('--radius', type=int, help='Generated 32 m district radius per axis (0-2)')
    parser.add_argument('--district', dest='districts', type=int, action='append', nargs=3, metavar=('CX', 'CY', 'CZ'),
                        help='Explicit 32 m district (repeat to select more)')
    parser.add_argument('--far', type=float, help='Render distance in meters')
    parser.add_argument('--mobile', action='store_true', default=None, help='Use mobile render settings')
    parser.add_argument('--source', choices=('seed', 'live'), help='Generated scene (default) or live page snapshot')
    parser.add_argument('--chromium', help='Path to a local Chromium executable')
    parser.add_argument('--angle', help='ANGLE GPU backend, for example d3d11 or vulkan')
    parser.add_argument('--timeout', type=int, default=120, help='Seconds per navigation, readiness wait or API call')
    args = parser.parse_args(argv)
    if (args.base is None) == (args.site is None):
        parser.error('Supply exactly one site URL or --site DIRECTORY')
    if args.timeout < 1:
        parser.error('--timeout must be positive')
    if args.list_modes:
        if args.out or args.batch or args.replay or any(
                getattr(args, k) is not None for k in SCENARIO_KEYS - {'camera', 'seed'}):
            parser.error('--list-modes only accepts target, seed and browser options')
    elif args.out is None:
        parser.error('--out is required unless using --list-modes')
    return args


def scenarios_from(args):
    raw = {k: vars(args)[k] for k in SCENARIO_KEYS if vars(args).get(k) is not None}
    url_seed = None
    if args.base:
        target_url(args.base)
        url_seed = dict(parse_qsl(urlsplit(args.base).query)).get('seed')
    if args.replay:
        if any(k in raw for k in ('camera', 'position', 'yaw', 'pitch', 'lookAt')):
            raise ValueError('--replay cannot be combined with an explicit camera pose')
        replay = replay_inputs(args.replay)
        if 'radius' in raw:
            replay.pop('districts', None)
        raw = replay | raw
    elif url_seed:
        raw.setdefault('seed', url_seed)
    if args.batch is None:
        return [scenario(raw)]
    batch = load_json(args.batch)
    if (not isinstance(batch, dict) or set(batch) != {'schemaVersion', 'scenarios'}
            or type(batch['schemaVersion']) is not int or batch['schemaVersion'] != SCHEMA_VERSION
            or not isinstance(batch['scenarios'], list) or not batch['scenarios']):
        raise ValueError('Batch must be {"schemaVersion": 1, "scenarios": [scenario, ...]}')
    scenarios = []
    for item in batch['scenarios']:
        if not isinstance(item, dict) or 'name' not in item:
            raise ValueError('Each scenario in a batch needs a name')
        defaults = raw.copy()
        pose_keys = {'camera', 'position', 'yaw', 'pitch', 'lookAt'}
        if pose_keys & item.keys():
            defaults = {k: v for k, v in defaults.items() if k not in pose_keys}
        if 'radius' in item:
            defaults.pop('districts', None)
        scenarios.append(scenario(defaults | item))
    if len({item['name'] for item in scenarios}) != len(scenarios):
        raise ValueError('Batch scenario names must be unique')
    return scenarios


def main(argv=None):
    args = parse_args(argv)
    timeout = args.timeout * 1000
    try:
        scenarios = scenarios_from(args)
        try:
            from playwright.sync_api import sync_playwright
        except ImportError as error:
            raise RuntimeError('Install Playwright: python -m pip install playwright; python -m playwright install chromium') from error
        root = output_root(args.out) if args.out else None
        with (serve_site(args.site) if args.site else nullcontext(args.base)) as base, sync_playwright() as pw:
            smoke = import_module('strata-courts-smoke')
            browser = smoke.launch_chromium(pw, args.chromium, args.angle)
            try:
                context = browser.new_context(viewport={'width': 640, 'height': 480}, reduced_motion='reduce')
                context.add_init_script(POINTER_GUARD)
                if args.list_modes:
                    page, errors = start_page(context, target_url(base, scenarios[0]['seed']), timeout)
                    description = call_api(page, 'describe', {}, timeout)
                    catalog_from(description)
                    check_page(page, errors)
                    print(json.dumps(description, indent=2))
                else:
                    print(run_capture(context, base, scenarios, root, timeout))
            finally:
                browser.close()
    except Exception as error:
        print(f'Strata Courts capture: {error}', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
