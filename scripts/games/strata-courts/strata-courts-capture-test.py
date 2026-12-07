"""Focused CLI tests. Pass --browser to also run a guarded Chromium mock."""

import base64
from contextlib import redirect_stderr, redirect_stdout
from importlib import import_module
from io import StringIO
import json
from pathlib import Path
import struct
import sys
from tempfile import TemporaryDirectory
import unittest
from urllib.parse import parse_qs, urlsplit
import zlib


cli = import_module('strata-courts-capture')
BROWSER = '--browser' in sys.argv
if BROWSER:
    sys.argv.remove('--browser')


def png(rgb):
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data))

    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', 1, 1, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(bytes([0, *rgb]))) + chunk(b'IEND', b''))


class CaptureTests(unittest.TestCase):
    def test_target_replaces_opt_ins_and_preserves_entry(self):
        url = cli.target_url('https://example.test/preview/games/strata-courts/zh/?debug=0&capture=0&seed=old&x=1#top',
                             'sun & moon')
        parts = urlsplit(url)
        self.assertEqual(parts.path, '/preview/games/strata-courts/zh/')
        self.assertFalse(parts.fragment)
        self.assertEqual(parse_qs(parts.query, keep_blank_values=True), {
            'debug': ['1'], 'capture': ['1'], 'seed': ['sun & moon'], 'x': ['1'], 'no-pointer-lock': [''],
        })
        self.assertEqual(urlsplit(cli.target_url('http://localhost:7000/prefix')).path,
                         '/prefix/games/strata-courts/')
        with self.assertRaisesRegex(ValueError, 'HTTP'):
            cli.target_url('file:///index.html')

    def test_traversal_alias_keeps_one_catalog_entry_and_image(self):
        self.assertEqual(cli.mode_keys('lit,steps'), ['lit', 'traversal'])
        with self.assertRaisesRegex(ValueError, 'once'):
            cli.mode_keys('steps,traversal')

    def test_scenario_rejects_bad_names_and_inputs(self):
        for name in ('../../write', 'a/b', 'a\\b', 'a.png', 'con', 'lpt1', 'A', ''):
            with self.subTest(name=name), self.assertRaisesRegex(ValueError, 'scenario name'):
                cli.scenario({'name': name})
        for options in ({'radius': True}, {'radius': 3}, {'frames': 0}, {'frames': 129}, {'frames': .5}, {'width': 0}, {'vertex': [1, 2, 3.2]},
                        {'position': [0, 0, 0], 'yaw': float('nan'), 'pitch': 0},
                        {'modes': 'weld,weld'}, {'inspectOnly': True, 'modes': 'weld'}):
            with self.subTest(options=options), self.assertRaises(ValueError):
                cli.scenario(options)

    def test_look_at_from_different_world_axes(self):
        axes = [([0, 0, -1], 0, 0), ([-1, 0, 0], 1.57079632679, 0), ([0, 1, 0], 0, 1.57079632679)]
        for delta, yaw, pitch in axes:
            with self.subTest(delta=delta):
                pos = [10, 4, -2]
                camera = cli.camera_from({'position': pos, 'lookAt': [p + d for p, d in zip(pos, delta)]})
                self.assertEqual(camera['position'], pos)
                self.assertAlmostEqual(camera['yaw'], yaw)
                self.assertAlmostEqual(camera['pitch'], pitch)
        with self.assertRaisesRegex(ValueError, 'differ'):
            cli.camera_from({'position': [0, 1, 2], 'lookAt': [0, 1, 2]})

    def test_batch_inherits_flags_and_replaces_pose(self):
        with TemporaryDirectory() as temp:
            root = Path(temp)
            batch = root / 'batch.json'
            replay = root / 'old-report.json'
            replay.write_text(json.dumps({'seed': 'saved-seed', 'pose': {
                'cameraMeters': [2, 3, 4], 'yawRadians': 0.1, 'pitchRadians': 0.2,
            }}), encoding='utf-8')
            document = {'schemaVersion': 1, 'scenarios': [
                {'name': 'replayed', 'vertex': [-1, 0, 0]},
                {'name': 'target', 'seed': 'another', 'position': [1, 2, 3], 'lookAt': [1, 2, 2]},
            ]}
            batch.write_text(json.dumps(document), encoding='utf-8')
            flags = cli.parse_args(['https://Example.test/?seed=url-seed', '--out', str(root / 'out'),
                                    '--batch', str(batch), '--replay', str(replay), '--width', '32'])
            first, second = cli.scenarios_from(flags)
            self.assertEqual(first['seed'], 'saved-seed')
            self.assertEqual(first['options']['camera']['yaw'], 0.1)
            self.assertTrue(first['inspect'])
            self.assertEqual(first['inspectInputs'], {'vertex': [-1, 0, 0]})
            self.assertEqual(second['seed'], 'another')
            self.assertEqual(second['options'], {'width': 32, 'camera': {'position': [1, 2, 3], 'yaw': 0, 'pitch': 0}})
            document['scenarios'][1]['name'] = 'replayed'
            batch.write_text(json.dumps(document), encoding='utf-8')
            with self.assertRaisesRegex(ValueError, 'unique'):
                cli.scenarios_from(flags)

    def test_outputs_are_exclusive_and_png_dimensions_are_validated(self):
        data = png((64, 128, 255))
        capture = {'mode': {'key': 'lit'}, 'width': 1, 'height': 1, 'png': base64.b64encode(data).decode()}
        self.assertEqual(cli.capture_png(capture, 'lit'), data)
        with self.assertRaisesRegex(RuntimeError, 'dimensions disagree'):
            cli.capture_png(capture | {'width': 2}, 'lit')
        with self.assertRaisesRegex(RuntimeError, 'different mode'):
            cli.capture_png(capture, 'weld')
        with TemporaryDirectory() as temp:
            root = cli.output_root(Path(temp) / 'new')
            path = root / 'manifest.json'
            cli.write_json(path, {'ok': True})
            with self.assertRaises(FileExistsError):
                cli.write_json(path, {'ok': False})
            with self.assertRaisesRegex(ValueError, 'not empty'):
                cli.output_root(root)
            self.assertEqual(cli.load_json(path), {'ok': True})

    def test_replay_preserves_resolved_capture_settings_with_explicit_overrides(self):
        with TemporaryDirectory() as temp:
            replay = Path(temp) / 'capture.json'
            scene = {'source': 'live', 'camera': {'position': [14, 2, 22], 'yaw': 0.785, 'pitch': 0},
                     'width': 641, 'height': 481, 'frames': 64, 'far': 32, 'mobile': True, 'districts': [[0, 0, 0]]}
            replay.write_text(json.dumps({'seed': 'saved-seed', 'scene': scene,
                                          'columns': {'selected': {'vertex': [3, 0, 5]}}}), encoding='utf-8')
            flags = ['https://example.test/', '--out', str(replay.parent / 'out'), '--replay', str(replay)]
            selected = cli.scenarios_from(cli.parse_args(flags))[0]
            self.assertEqual(selected['seed'], 'saved-seed')
            self.assertEqual(selected['inspectInputs'], {'vertex': [3, 0, 5]})
            self.assertEqual(selected['options']['districts'], [[0, 0, 0]])
            self.assertEqual(selected['options']['width'], 641)
            self.assertEqual(selected['options']['frames'], 64)
            self.assertNotIn('source', selected['options'])
            override = cli.scenarios_from(cli.parse_args(flags + ['--width', '320', '--radius', '1']))[0]
            self.assertNotIn('districts', override['options'])
            self.assertEqual(override['options']['width'], 320)


@unittest.skipUnless(BROWSER, 'pass --browser for the Playwright smoke')
class BrowserTests(unittest.TestCase):
    def test_mock_api_round_trip(self):
        colors = {'lit': png((255, 0, 0)), 'weld': png((0, 0, 255))}
        images = {key: base64.b64encode(data).decode() for key, data in colors.items()}
        with TemporaryDirectory() as temp:
            root = Path(temp)
            entry = root / 'site' / 'games' / 'strata-courts' / 'index.html'
            entry.parent.mkdir(parents=True)
            entry.write_text('''<div id="game" data-state="loading"><span id="status"></span></div>
<script>
(async () => {
  const query = new URLSearchParams(location.search);
  if (query.get('debug') !== '1' || query.get('capture') !== '1' || !query.has('no-pointer-lock')) return;
  const seed = query.get('seed');
  if (seed === 'broken') {
    document.querySelector('#game').dataset.state = 'error';
    document.querySelector('#status').textContent = 'mock startup failed';
    return;
  }
  if (seed === 'bad-lock') {
    try { document.documentElement.requestPointerLock(); } catch (_) {}
  }
  const image = ''' + json.dumps(images) + ''';
  const modes = [{key:'lit',id:0,label:'Lit'},{key:'weld',id:19,label:'Weld'}];
  const camera = {position:[1,2,3],yaw:0,pitch:0};
  let prepared;
  const sceneId = seed === 'other' ? 'fixed-scene' : undefined;
  window.strataCourtsDiagnostics = {
    async describe() { return {schemaVersion:1,seed,camera,build:'mock123',modes}; },
    async prepare(options) { prepared = options; return {camera,source:'seed',...options,sceneId}; },
    async inspect(options) {
      if (!prepared || options.sceneId !== sceneId) throw Error('prepared scene not used');
      return {seed,scene:{camera,...prepared,...options},render:{adapter:'mock'}};
    },
    async capture(options) {
      const {mode,...common} = options;
      const expected = sceneId ? {sceneId} : prepared;
      if (JSON.stringify(common) !== JSON.stringify(expected)) throw Error('settings changed since prepare');
      return {mode:modes.find(m => m.key === mode),width:1,height:1,png:image[mode],render:{gpuMs:1}};
    },
  };
  document.querySelector('#game').dataset.state = 'ready';
})();
</script>''', encoding='utf-8')
            target = ['--site', str(root / 'site'), '--timeout', '10']
            batch = root / 'batch.json'
            batch.write_text(json.dumps({'schemaVersion': 1, 'scenarios': [
                {'name': 'spawn', 'modes': ['weld', 'lit']},
                {'name': 'look', 'seed': 'other', 'inspectOnly': True, 'vertex': [-1, 0, 2],
                 'position': [-2, 1, 3], 'lookAt': [-2, 1, 2], 'source': 'live', 'districts': [[-1, 0, 0]]},
                {'name': 'all', 'seed': 'other'},
            ]}), encoding='utf-8')
            out = root / 'out'
            with redirect_stdout(StringIO()) as stdout:
                self.assertEqual(cli.main([*target, '--batch', str(batch), '--out', str(out)]), 0)
            self.assertEqual(Path(stdout.getvalue().strip()), out / 'manifest.json')
            spawn, look, all_modes = cli.load_json(out / 'manifest.json')['scenarios']
            self.assertEqual(spawn['build'], 'mock123')
            self.assertEqual([image['path'] for image in spawn['images']], ['spawn/weld.png', 'spawn/lit.png'])
            self.assertEqual([image['render'] for image in spawn['images']], [{'gpuMs': 1}, {'gpuMs': 1}])
            self.assertEqual([item['mode']['key'] for item in all_modes['images']], ['lit', 'weld'])
            for key, data in colors.items():
                self.assertEqual((out / 'spawn' / f'{key}.png').read_bytes(), data)
            self.assertEqual(look['images'], [])
            self.assertEqual(look['camera']['position'], [-2, 1, 3])
            report = cli.load_json(out / look['inspect'])
            self.assertEqual(report['scene']['vertex'], [-1, 0, 2])
            self.assertEqual(report['scene']['districts'], [[-1, 0, 0]])
            self.assertEqual(report['scene']['source'], 'live')
            with redirect_stdout(StringIO()) as stdout:
                self.assertEqual(cli.main([*target, '--list-modes']), 0)
            self.assertEqual([mode['key'] for mode in json.loads(stdout.getvalue())['modes']], ['lit', 'weld'])
            for seed, message in [('broken', 'mock startup failed'), ('bad-lock', 'Pointer Lock (blocked)')]:
                with self.subTest(seed=seed), redirect_stderr(StringIO()) as stderr:
                    self.assertEqual(cli.main([*target, '--seed', seed, '--list-modes']), 1)
                    self.assertIn(message, stderr.getvalue())


if __name__ == '__main__':
    unittest.main()
