"""Chromium smoke tests for the static runner and the built bilingual Studio."""

import argparse
import asyncio
import base64
import functools
import http.server
import json
from pathlib import Path
import sys
import threading
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'docs/gyms/wfc-spatial/sdk'))
from wfc_spatial_gym import AsyncVectorWFCSpatial, CHROMIUM_FLAGS, WFCSpatialGym


class QuietServer(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.mjs': 'text/javascript'}

    def log_message(self, *_):
        pass


def call(page, method, *args):
    return page.evaluate('([method,args]) => window.WFCSpatialGym[method](...args)', [method, args])


def frame_bytes(frame):
    data = base64.b64decode(frame['data'], validate=True)
    width, height = frame['width'], frame['height']
    assert len(data) == width * height * (2 if frame['channel'] == 'depth' else 3), frame['channel']
    return data


def runner_test(browser, url, episodes):
    page = browser.new_page()
    errors, external = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: external.append(r.url) if urlsplit(r.url).netloc not in ('', urlsplit(url).netloc) else None)
    page.add_init_script('''
      window.tools = {};
      window.gpu = {buffers: 0, programs: 0, losses: 0};
      Object.defineProperty(document, 'modelContext', {value: {registerTool(tool){tools[tool.name] = tool;}}});
      for (const [method, count] of [['createBuffer', 'buffers'], ['createProgram', 'programs']]) {
        const original = WebGL2RenderingContext.prototype[method];
        WebGL2RenderingContext.prototype[method] = function(...args) {gpu[count]++; return original.apply(this, args);};
      }
      document.addEventListener('webglcontextlost', () => gpu.losses++, true);
    ''')
    page.goto(url)
    page.wait_for_function('window.WFCSpatialGym || document.querySelector("#error").textContent')
    assert not page.locator('#error').text_content()
    assert page.evaluate('Object.keys(tools).sort()') == ['wfc_spatial_configure', 'wfc_spatial_observe', 'wfc_spatial_reset', 'wfc_spatial_step']
    config = {'seed': '18446744073709551631', 'channels': ['rgb', 'depth', 'normal', 'semantic', 'multi_cam'],
              'camera_angles': [-60, 0, 60], 'curriculum': {'grid': [4, 4, 2], 'sensor': {'res': [64, 48]}}}
    call(page, 'configure', config)
    initial = call(page, 'reset')['observation']
    assert initial == call(page, 'observe')
    for key in ('rgb', 'depth', 'normal', 'semantic'):
        data = frame_bytes(initial[key]); size = 2 if key == 'depth' else 3
        assert len({data[i:i+size] for i in range(0, len(data), size)}) > 1, key
    assert initial['depth']['encoding'] == 'u16le-base64'
    assert initial['normal']['normal_space'] == 'camera'
    assert initial['semantic']['id_order'] == 'r+256g+65536b'
    assert initial['rgb']['data'] == initial['multi_cam'][1]['data']
    scan = call(page, 'step', {'type': 'LOOK_AT', 'angles': [60, 0, -60]})
    assert scan['observation']['rgb'] == initial['rgb']
    assert [f['yaw_offset_deg'] for f in scan['observation']['multi_cam']] == [60, 0, -60]
    assert scan['observation']['multi_cam'][0]['data'] == initial['multi_cam'][2]['data']
    assert scan['telemetry']['kinematics']['actual_dist_m'] == 0
    assert 'pose_gt' not in scan['observation']
    from_tool = page.evaluate('tools.wfc_spatial_observe.execute({image: true})')
    assert 'telemetry' not in from_tool['result_json']
    assert base64.b64decode(from_tool['content'][1]['data']).startswith(b'\x89PNG\r\n\x1a\n')
    assert page.evaluate("JSON.parse(tools.wfc_spatial_step.execute({action_json:'{\"type\":\"STOP\"}'}).result_json).terminated")
    assert call(page, 'verifyTrace')['ok']

    call(page, 'configure', {**config, 'channels': ['rgb', 'semantic'], 'curriculum': {
        **config['curriculum'], 'visual': {'aliasing': 1}}})
    white = call(page, 'reset')['observation']
    rgb = frame_bytes(white['rgb'])
    assert all(rgb[i] == rgb[i+1] == rgb[i+2] for i in range(0, len(rgb), 3)), 'white mode exposes color'
    semantic = frame_bytes(white['semantic'])
    assert all(semantic[i] == 0 and semantic[i+1] == 0 for i in range(1, len(semantic), 3)), 'white mode exposes individual IDs'

    # Stress actual readbacks and watch WebGL allocations remain constant across resets.
    call(page, 'configure', {'channels': ['rgb'], 'curriculum': {'grid': [3, 3, 1], 'sensor': {'res': [48, 32]}}})
    before = page.evaluate('gpu')
    sdk = WFCSpatialGym(url, {'channels': ['rgb'], 'curriculum': {'sensor': {'res': [48, 32]}}}, page=browser.new_page())
    with sdk:
        obs, info = sdk.reset(seed=2**103 + 37)
        assert frame_bytes(obs['rgb']) and info['telemetry']['step_index'] == 0
        sdk.step({'type': 'MOVE', 'distance': .8})
        snapshot = json.loads(json.dumps(sdk.save_state()))
        spin = {'type': 'ROTATE', 'yaw': -80}
        branch = sdk.step(spin)
        sdk.load_state(snapshot)
        assert sdk.step(spin) == branch
        sdk.load_state(snapshot)
        assert sdk.step({'type': 'ROTATE', 'yaw': 50})[-1]['telemetry']['pose_gt']['yaw'] != branch[-1]['telemetry']['pose_gt']['yaw']
        assert sdk.step({'type': 'STOP'})[-1]['telemetry']['verification']
        assert sdk.verify_trace()['ok']
    for first in range(0, episodes, 25):
        count = min(25, episodes - first)
        page.evaluate('''([s,n])=>{ const a=WFCSpatialGym; for(let i=s;i<s+n;i++){
          if(a.reset({seed:i}).observation.rgb.data.length===0) throw Error('Empty frame');
          if(!a.step({type:'MOVE',distance:.7}).observation.rgb.data.length) throw Error('Empty step frame');
          if(!a.step({type:'STOP'}).telemetry.verification.length) throw Error('No assertions');
        }}''', [first, count])
    assert page.evaluate('gpu') == before, (before, page.evaluate('gpu'))
    exact = page.evaluate('''async () => {
      const {createRenderer} = await import('./core/renderer.js');
      const renderer = createRenderer(document.createElement('canvas'));
      try {
        const world={revision:0,geometry:{surfaces:[{vertices:[
            {x:-10,y:-10,z:-5},{x:10,y:-10,z:-5},{x:10,y:10,z:-5},{x:-10,y:10,z:-5}],
            material:'landmark',semantic:'landmark',instanceId:0xc0ffee}],blockers:[]}};
        const pose={x:0,y:0,z:0,pitch:0,yaw:0,floor:0};
        const bytes=(channel,other={})=>[...atob(renderer.capture(world,pose,[],{channel,width:1,height:1,...other}).data)].map(ch=>ch.charCodeAt(0));
        const depth=renderer.capture(world,pose,[],{channel:'depth',width:1,height:1});
        const [l,h]=bytes('depth');
        return {normal:bytes('normal'),semantic:bytes('semantic'),alias:bytes('semantic',{aliasing:1}),
          distance:depth.near_m+(l+256*h)*(depth.far_m-depth.near_m)/depth.quantization_max};
      } finally {renderer.dispose();}
    }''')
    assert exact['normal'] == [128, 128, 255] and exact['semantic'] == [238, 255, 192] and exact['alias'] == [6, 0, 0], exact
    assert abs(exact['distance'] - 5) <= .003, exact  # Includes shader interpolation plus 0.98 mm quantization.
    assert not errors and not external, (errors, external)
    page.close()
    print(f'Chromium {browser.version}: verified four channels + active scan, WebMCP, SDK fork, {episodes*3} stress readbacks', flush=True)


def native_webmcp_test(browser, url):
    page = browser.new_page()
    page.goto(url)
    page.wait_for_function('window.WFCSpatialGym')
    support = page.evaluate('() => Boolean(document.modelContext?.getTools)')
    if not support:
        print('Native WebMCP unavailable in this Chromium; mock registration passed separately', flush=True)
        page.close()
        return
    tools = page.evaluate('''async () => (await document.modelContext.getTools()).map(tool => tool.name).sort()''')
    assert tools == ['wfc_spatial_configure', 'wfc_spatial_observe', 'wfc_spatial_reset', 'wfc_spatial_step']
    result = page.evaluate('''async () => {
      const model = document.modelContext;
      const tools = await model.getTools();
      const call = async (name, data) => {
        const tool = tools.find(t => t.name === name);
        const encoded = JSON.stringify(data);
        const raw = tool.id === undefined ? await model.executeTool(tool, encoded) : await model.executeTool(tool.id, encoded);
        return typeof raw === 'string' ? JSON.parse(raw) : raw;
      };
      const init = await call('wfc_spatial_reset',{seed:'42'});
      const end = await call('wfc_spatial_step',{action_json:'{"type":"STOP"}'});
      return {initialized: JSON.parse(init.result_json).step_index===0,
        terminated: JSON.parse(end.result_json).terminated,
        exposedTruth: Object.hasOwn(JSON.parse(end.result_json),'telemetry')};
    }''')
    assert result == {'initialized': True, 'terminated': True, 'exposedTruth': False}, result
    page.close()
    print('Native Chromium WebMCP registration and tool execution verified', flush=True)


async def vector_test(url):
    async with await AsyncVectorWFCSpatial.create(3, url, {'channels': []}) as pool:
        await pool.reset(seeds=[53, 54, 55])
        same = (await pool.save_state())[0]
        await pool.load_state([same] * 3)
        actions = [{'type': 'ROTATE', 'yaw': a} for a in [-55, 11, 72]]
        outcomes = await pool.step(actions)
        assert len({out[-1]['telemetry']['pose_gt']['yaw'] for out in outcomes}) == 3
        await pool.load_state([same] * 3)
        assert await pool.step(actions) == outcomes
    print('Async SDK: three-tab fork and repeat verified', flush=True)


def studio_test(browser, base):
    for lang in ('en', 'zh-CN'):
        page = browser.new_page(viewport={'width': 1440, 'height': 1000})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        route = 'zh/' if lang == 'zh-CN' else ''
        page.goto(f'{base}/gyms/wfc-spatial/{route}?lang={lang}')
        page.wait_for_selector('#view:not([hidden])')
        assert page.locator('html').get_attribute('lang') == lang
        assert page.locator('.kt-header').is_visible()
        assert page.locator('#controller').input_value() == 'human'
        assert 'WFCSpatialGym' in page.locator('h1').inner_text()
        view = page.locator('#view'); view.focus()
        with_beacon = page.evaluate("WFCSpatialGym.observe([]).beacons_remaining")
        page.keyboard.press('b')
        page.wait_for_function('(n) => WFCSpatialGym.observe([]).beacons_remaining === n - 1', arg=with_beacon)
        page.keyboard.down('w')
        page.wait_for_function('WFCSpatialGym.saveState().telemetry.kinematics.path_length_total_m > .10')
        page.keyboard.up('w')
        assert any(step['action']['type'] == 'VELOCITY' for step in call(page, 'exportTrace')['steps'])
        yaw = call(page, 'saveState')['pose']['yaw']
        box = view.bounding_box(); x, y = box['x'] + box['width']/2, box['y'] + box['height']/2
        page.mouse.move(x, y); page.mouse.down(); page.mouse.move(x + 45, y + 5, steps=4); page.mouse.up()
        page.wait_for_function('(yaw) => WFCSpatialGym.saveState().pose.yaw !== yaw', arg=yaw)
        page.locator('#controller').select_option('agent')
        page.locator('#sensor-view').select_option('depth')
        page.locator('#sensor-view').select_option('normal')
        page.locator('#sensor-view').select_option('semantic')
        assert len(page.locator('#map-floor option').all()) >= 3
        call(page, 'step', {'type': 'STOP'}, {'observe': False})
        page.wait_for_selector('#assertions-panel:not([hidden])')
        page.locator('#assertions-panel summary').click()
        page.wait_for_selector('#terminal-assertions li')
        assert page.locator('#terminal-assertions li').count() >= 2
        with page.expect_download() as downloaded:
            page.locator('#export-jsonl').click()
        tape = downloaded.value.path().read_bytes()
        assert 'initial' in json.loads(tape.splitlines()[0])
        page.locator('#trace-file').set_input_files({'name': 'gym.jsonl', 'mimeType': 'application/x-ndjson', 'buffer': tape})
        page.wait_for_selector('#replay-controls:not([hidden])')
        page.locator('#replay-time').fill('1')
        page.wait_for_function('WFCSpatialGym.saveState().stepIndex === 1')
        page.locator('#replay-takeover').click()
        assert page.locator('#controller').input_value() == 'human'
        assert len(call(page, 'exportTrace')['steps']) == 1
        page.locator('#beacon').click()
        assert call(page, 'saveState')['stepIndex'] == 2
        assert call(page, 'verifyTrace')['ok']
        page.set_viewport_size({'width': 390, 'height': 850})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not errors, errors
        assert not page.locator('#studio-error').text_content(), page.locator('#studio-error').text_content()
        page.close()
        print(f'Studio {lang}: keyboard/drag, sensors, map, terminal assertions, JSONL import/export and takeover', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base_url', nargs='?', help='Built site root URL; without it only the raw static runner is tested')
    parser.add_argument('--runner-only', action='store_true')
    parser.add_argument('--episodes', type=int, default=180)
    args = parser.parse_args()
    server = None
    if args.base_url:
        base = args.base_url.rstrip('/')
    else:
        server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietServer, directory=ROOT/'docs'))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        base = f'http://127.0.0.1:{server.server_port}'
    url = f'{base}/gyms/wfc-spatial/runner.html'
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(args=[*CHROMIUM_FLAGS, '--enable-features=WebMCP,WebMCPTesting'])
            runner_test(browser, url, args.episodes)
            native_webmcp_test(browser, url)
            if args.base_url and not args.runner_only:
                studio_test(browser, base)
            browser.close()
        asyncio.run(vector_test(url))
    finally:
        if server:
            server.shutdown()
            server.server_close()


if __name__ == '__main__':
    main()
