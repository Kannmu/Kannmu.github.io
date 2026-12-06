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
        page.goto(base+'/runner.html?grid=3x3x2&res=96x96')
        page.wait_for_function('window.KannmuBench?.wfcSpatial')
        def call(name,*args): return page.evaluate('([n,a])=>KannmuBench.wfcSpatial[n](...a)',[name,args])
        frames = {}
        for path in sorted((BENCH/'results').glob('*.jsonl')):
            for line in path.read_text('utf8').splitlines():
                trace = json.loads(line); config = trace['config']; call('configure', config); obs=call('reset'); h = sha256()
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
        browser.close()
finally:
    server.shutdown(); server.server_close()
