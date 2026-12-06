"""Cross-platform golden on a raw clone. No Jekyll, external origin or live model."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from hashlib import sha256
from PIL import Image
from playwright.sync_api import sync_playwright
import base64
import io
import json
import platform
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
BENCH = ROOT / 'docs/benchmarks/wfc-spatial'
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass

server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(BENCH)))
Thread(target=server.serve_forever, daemon=True).start()
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        page = browser.new_page()
        base = f'http://127.0.0.1:{server.server_port}'
        page.goto(base+'/runner.html?v=1.0&grid=3x3x2&res=96x96')
        page.wait_for_function('window.KannmuBench?.wfcSpatial')
        def call(name,*args): return page.evaluate('([n,a])=>KannmuBench.wfcSpatial[n](...a)',[name,args])
        frames = {}
        for path in sorted((BENCH/'results').glob('*.jsonl')):
            for line in path.read_text('utf8').splitlines():
                trace = json.loads(line); config = trace['config']
                if config['v'] != '1.0': continue
                call('configure', config); obs=call('reset'); h = sha256()
                for step in trace['steps']:
                    h.update(Image.open(io.BytesIO(base64.b64decode(obs['rgb'].split(',')[1]))).convert('RGB').tobytes())
                    obs=call('step',step['action'])['observation']
                audit=call('exportTrace'); original=trace['evaluation']; actual=audit['evaluation']
                assert actual['trace_sha256']==original['trace_sha256'] and actual['config_hash']==original['config_hash']
                assert audit['poses']==trace['poses'] and actual['metrics']==original['metrics'] and audit['nodes']==trace['nodes']
                frames[config['seed']]=h.hexdigest()
        print(json.dumps({'chromium':browser.version,'frame_sha256':frames}))
        fixture=Path(__file__).with_name('pixels-v1.json')
        if '--record' in sys.argv:
            fixture.write_text(json.dumps(frames,indent=2)+'\n',encoding='utf8')
        else:
            expected=json.loads(fixture.read_text('utf8'))
            assert all(frames.get(seed)==digest for seed,digest in expected.items()),'SwiftShader pixel hashes differ from Windows reference'
        page.goto(base+'/runner.html?v=2.0&res=96x96')
        page.wait_for_function('window.KannmuBench?.wfcSpatial')
        suites = json.loads((BENCH/'spec/official-splits-v2.json').read_text('utf8'))['splits']
        edition = {}
        for tier, suite in suites.items():
            for row in suite['episodes']:
                call('configure', dict(**row, difficulty=tier, obs=['rgb', 'task_prompt'], res=[96, 96], batch_mode=True))
                obs = call('reset'); rgb = sha256()
                for action in ('TURN_RIGHT', 'MOVE_FORWARD', 'TURN_LEFT', 'LOOK_UP', 'STOP'):
                    rgb.update(Image.open(io.BytesIO(base64.b64decode(obs['rgb'].split(',')[1]))).convert('RGB').tobytes())
                    obs = call('step', action)['observation']
                trace = call('exportTrace'); result = trace['evaluation']
                canonical = json.dumps({'nodes': trace['nodes'], 'metrics': result['metrics']}, sort_keys=True, separators=(',', ':'))
                edition[row['seed']] = [rgb.hexdigest(), result['trace_sha256'], sha256(canonical.encode()).hexdigest()]
        v2_fixture = Path(__file__).with_name('pixels-v2.json')
        if '--record-v2' in sys.argv:
            with v2_fixture.open('x', encoding='utf8', newline='\n') as out:
                out.write(json.dumps(edition, indent=2)+'\n')
        else:
            expected_v2 = json.loads(v2_fixture.read_text('utf8'))
            # Keep the canonical fixture intact. On the measured Apple Silicon
            # renderer, pin the one observed RGB divergence without relaxing
            # any pose, topology or score assertion (even for that same seed).
            override = json.loads(Path(__file__).with_name('pixels-v2-macos-arm64.json').read_text('utf8'))
            if (platform.system(), platform.machine(), browser.version) == (override['platform'], override['machine'], override['chromium']):
                for seed, rgb in override['rgb_only'].items():
                    assert seed in expected_v2 and re.fullmatch(r'[0-9a-f]{64}', rgb) and rgb != expected_v2[seed][0]
                    expected_v2[seed][0] = rgb
                print(f"v2: using {len(override['rgb_only'])} pinned Apple Silicon RGB fingerprint(s); state and score references are unchanged.")
            differences = []
            for seed in sorted(edition.keys() | expected_v2.keys()):
                observed, expected = edition.get(seed), expected_v2.get(seed)
                if observed == expected: continue
                if observed is None or expected is None:
                    differences.append({'seed': seed, 'missing': 'observed' if observed is None else 'fixture'})
                    continue
                for field, a, b in zip(('rgb', 'trace', 'graph_metrics'), observed, expected, strict=True):
                    if a != b: differences.append({'seed': seed, 'field': field, 'observed': a, 'expected': b})
            assert not differences, 'v2 reproducibility differences:\n' + json.dumps(differences, indent=2)
        print(f'v2: SwiftShader and deterministic replay match {len(edition)} reference episodes.')
        matches = page.evaluate('''async () => {
          const e = await (await import('./versions.js')).loadVersion('2.0');
          const a = document.createElement('canvas'), b = document.createElement('canvas');
          const culled = e.renderer(a), full = e.renderer(b, {cull: false});
          let matches = 0;
          for (const difficulty of ['easy', 'standard', 'hard']) {
            const config = e.normalize({difficulty, res: [96,72], obs: []}, e.defs);
            const scene = e.episode(config, e.defs, (w,c,p) => {
              for (const [yaw,pitch] of [[0,0],[45,20],[125,-45],[265,50]]) for (const pass of ['rgb','depth','normal','semantic']) {
                const pose = {...p, yaw, pitch};
                culled(w,c,pose,pass); full(w,c,pose,pass);
                if (a.toDataURL() !== b.toDataURL()) throw Error(`Pixel mismatch ${difficulty}/${yaw}/${pitch}/${pass}`);
                matches++;
              }
            });
            scene.initial(); scene.repaint();
          }
          // Include the exact path of the scene whose Apple Silicon RGB
          // fingerprint differs, to check that culling is not the reason.
          const config = e.normalize({difficulty:'standard', task:'map_recon', seed:'24607203', res:[96,96], obs:[]}, e.defs);
          const scene = e.episode(config, e.defs, (w,c,p) => {
            for (const pass of ['rgb','depth','normal','semantic']) {
              culled(w,c,p,pass); full(w,c,p,pass);
              if (a.toDataURL() !== b.toDataURL()) throw Error(`Pixel mismatch 24607203/${pass}`);
              matches++;
            }
          });
          scene.initial(); scene.repaint();
          for (const action of ['TURN_RIGHT','MOVE_FORWARD','TURN_LEFT','LOOK_UP']) {
            await scene.step(action); scene.repaint();
          }
          return matches;
        }''')
        assert matches == 68
        print(f'v2: view-frustum pruning preserves all {matches} sensor frames.')
        browser.close()
finally:
    server.shutdown(); server.server_close()
