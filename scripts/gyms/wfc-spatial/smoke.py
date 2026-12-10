"""Exercise the same raw static gym or built site in real Chromium. No live services."""
from __future__ import annotations

import argparse
import base64
import functools
import http.server
import json
import runpy
from pathlib import Path
import sys
import threading

from jsonschema import Draft202012Validator
from playwright.sync_api import sync_playwright
from renderer_probe import check_renderer

ROOT = Path(__file__).resolve().parents[3]
GYM = ROOT / 'docs/gyms/wfc-spatial'
SCHEMA = json.loads((GYM / 'spec/schema.json').read_text(encoding='utf8'))
FLAGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-features=WebMCP,WebMCPTesting']
API = '([method,args]) => window.WFCSpatialGym[method](...args)'

def valid(name, value):
    Draft202012Validator({'$defs': SCHEMA['$defs'], '$ref': '#/$defs/' + name}).validate(value)


def call(page, method, *args):
    return page.evaluate(API, [method, args])


def visit(browser, url):
    page = browser.new_page(viewport={'width': 960, 'height': 540}, device_scale_factor=1, locale='en-US')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    # Never fetch or display actual advertising in a production build test.
    page.route('https://pagead2.googlesyndication.com/**', lambda route: route.fulfill(status=200, body=''))
    page.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status >= 400 else None)
    page.goto(url, wait_until='domcontentloaded')
    page.wait_for_function("typeof window.WFCSpatialGym?.reset === 'function'", timeout=90000)
    return page, errors


def runner_test(browser, url):
    page, errors = visit(browser, url)
    cfg = {'seed':'庭 / 18446744073709551631', 'sensors':['rgb','depth','normal','semantic','multi_cam','odometry'], 'res':[96,54]}
    valid('config', cfg)
    initial = call(page, 'reset', cfg)
    valid('step', initial)
    for key in ('rgb','depth','normal','semantic'):
        f = initial['observation'][key]
        b = base64.b64decode(f['data'], validate=True)
        size = 2 if key == 'depth' else 3
        assert (f['width'], f['height'], len(b)) == (96,54,96*54*size)
        assert len({b[i:i+size] for i in range(0,len(b),size)}) > 1, f'Blank {key}'
    scan = call(page, 'step', {'type':'SCAN','angles':[75,0,-40]})
    valid('step', scan)
    assert scan['observation']['multi_cam'][1]['data'] == initial['observation']['rgb']['data']
    assert scan['telemetry']['pose_gt'] == initial['telemetry']['pose_gt']
    assert [f['yaw_offset_deg'] for f in scan['observation']['multi_cam']] == [75,0,-40]
    act = {'type':'ACT','forward':.73,'yaw':17}
    call(page,'step',act)
    snap = call(page,'saveState'); valid('snapshot',snap)
    def branch():
        return [call(page,'step',a) for a in ({'type':'ACT','strafe':.34,'yaw':-51},{'type':'STOP'})]
    expected = branch()
    call(page,'loadState',snap); call(page,'step',{'type':'ACT','yaw':148,'forward':3})
    call(page,'loadState',snap)
    assert branch() == expected, 'A restored branch changed pixel bytes or trainer signals'
    fresh, fresh_errors = visit(browser, url)
    assert call(fresh,'reset',cfg) == initial, 'Independent world generation changed the initial frame'
    call(fresh,'step',{'type':'SCAN','angles':[75,0,-40]}); call(fresh,'step',act)
    cold = [call(fresh,'step',a) for a in ({'type':'ACT','strafe':.34,'yaw':-51},{'type':'STOP'})]
    assert cold == expected, 'A cold replay changed pixel bytes or trainer signals'
    assert not fresh_errors, fresh_errors
    fresh.close()
    end = expected[-1]; valid('step', end)
    assert end['terminated'] and end['telemetry']['verification']
    tape = call(page,'exportTrace'); valid('trace',tape)
    assert call(page,'verifyTrace',tape)['ok']
    tape['steps'][-1]['reward'] += 1
    assert not call(page,'verifyTrace',tape)['ok'], 'Accepted a changed reward'
    tools = page.evaluate('''async () => {
      const model=document.modelContext;
      if(!model?.getTools || !model?.executeTool) return null;
      const tools=await model.getTools();
      const invoke=async (name,args)=>{const t=tools.find(t=>t.name==='wfc_spatial_'+name); if(!t) throw Error('Missing tool '+name);
        const raw=await model.executeTool(t.id ?? t, JSON.stringify(args));
        const out=typeof raw==='string'?JSON.parse(raw):raw; return JSON.parse(out.result_json ?? out.structuredContent.result_json);};
      const obs=await invoke('reset',{config_json:JSON.stringify({seed:'42',sensors:[]})});
      const stopped=await invoke('step',{action_json:'{"type":"STOP"}'});
      return {registered:tools.map(t=>t.name).filter(s=>s.startsWith('wfc_spatial_')).sort(),obs,stopped};
    }''')
    if tools is not None:
        assert tools['registered'] == ['wfc_spatial_observe','wfc_spatial_reset','wfc_spatial_step']
        assert tools['stopped']['terminated'] and 'telemetry' not in tools['stopped']
        valid('observation', tools['obs'])
        print('Native Chromium WebMCP reset/step verified.')
    else:
        print('No native WebMCP test interface in this browser (registration covered by Node).')
    check_renderer(page)
    assert not errors, errors
    page.close()
    print('Runner: schema, four image channels, active scan, pixel-exact restore/cold replay and trace tampering passed.')


def ui_test(browser, base, capture_dir):
    page, errors = visit(browser, base+'/')
    view = page.locator('#view'); welcome = page.locator('#welcome')
    welcome.wait_for(state='visible', timeout=90000)
    assert not page.locator('#inspector').is_visible()
    bb = view.bounding_box(); assert bb['width']*bb['height'] >= .9*960*540
    if capture_dir:
        capture_dir.mkdir(exist_ok=True, parents=True)
        page.screenshot(path=capture_dir/'entry.png')
        view.screenshot(path=capture_dir/'architecture.png', style='#atelier > :not(canvas) {visibility:hidden!important}')
    view.click(position={'x':430,'y':270},force=True)
    welcome.wait_for(state='hidden')
    page.keyboard.down('w')
    try:
        page.wait_for_function('WFCSpatialGym.exportTrace().steps.length > 2',timeout=20000)
    finally:
        page.keyboard.up('w')
    movement = call(page,'exportTrace')['steps']
    assert movement[-1]['telemetry']['kinematics']['path_length_m'] > 0
    page.evaluate('document.exitPointerLock?.()')
    page.locator('#inspect-open').click(); page.locator('#inspector').wait_for()
    page.locator('#tab-map').click(); assert page.locator('#map-floor option').count() >= 2
    page.locator('#tab-sensors').click()
    for ch in ('depth','normal','semantic','rgb'):
        page.locator('#sensor').select_option(ch)
        assert page.locator('#preview').is_visible()
    page.locator('#tab-api').click()
    cfg = json.loads(page.locator('#config').inner_text()); assert cfg['task']=='find' and 'seed' in cfg
    with page.expect_download() as downloaded:
        page.locator('#export-json').click()
    tape = downloaded.value.path().read_bytes(); valid('trace',json.loads(tape))
    page.locator('#trace-file').set_input_files({'name':'test.json','mimeType':'application/json','buffer':tape})
    page.locator('#playback').wait_for()
    page.keyboard.press('Escape'); page.locator('#inspector').wait_for(state='hidden')
    # The trainer may plan, but the foreground page must earn completion with ACT only.
    walk = page.evaluate('''async () => {
      const {createEnv} = await import('./gym/env.js');
      const config={seed:'42',task:'find',complexity:2,sensors:[]};
      const planner=createEnv(config); planner.reset();
      let r=WFCSpatialGym.reset(config), floors=new Set([r.telemetry.pose_gt.floor]), steps=0;
      for(const q of planner.inspect().path){
        for(let segment=0;segment<64;segment++){
          const p=r.telemetry.pose_gt,dx=q.x-p.x,dz=q.z-p.z,h=Math.hypot(dx,dz);
          if(h<.001 || r.terminated) break;
          const yaw=((Math.atan2(dx,-dz)*180/Math.PI-p.yaw+540)%360)-180;
          r=WFCSpatialGym.step({type:'ACT',yaw,forward:Math.min(4,h)}); steps++;
          floors.add(r.telemetry.pose_gt.floor);
          if(r.truncated || (r.telemetry.kinematics.actual_m<.001 && !r.terminated)) throw Error('A planned segment could not be walked');
        }
      }
      return {steps,levels:floors.size,done:r.terminated,events:r.telemetry.events,assertions:r.telemetry.verification};
    }''')
    assert walk['done'] and walk['levels'] >= 2 and 'REACHED_MONOLITH' in walk['events'], walk
    assert all(a['passed'] for a in walk['assertions']), walk
    ending = page.locator('#ending')
    ending.wait_for()
    for width, height in ((390, 844), (960, 540)):
        page.set_viewport_size({'width': width, 'height': height})
        box = ending.bounding_box()
        assert abs(box['y'] + box['height'] / 2 - height / 2) < 2, box
        assert box['y'] > page.locator('.utilities').bounding_box()['height']
    page.locator('#see-trace').click(); page.locator('#panel-map').wait_for()
    page.keyboard.press('Escape'); page.locator('#inspector').wait_for(state='hidden')
    page.locator('#next').click(); welcome.wait_for()
    page.locator('#language').click()
    page.wait_for_function("document.documentElement.lang === 'zh-CN' && typeof window.WFCSpatialGym?.reset === 'function'")
    page.locator('.world-tools-wrap > summary').click()
    assert '寻碑' in page.locator('.tasks').inner_text()
    page.set_viewport_size({'width':360,'height':780})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.goto(base+'/?inspect=1'); page.locator('#inspector[open]').wait_for(timeout=90000)
    assert not errors, errors
    page.close()
    print(f'Studio: completed the route in {walk["steps"]} ACT steps across {walk["levels"]} floors; onboarding/WASD, Inspector, four channels, trace IO, mobile fit and bilingual routes passed.')
    unsupported = browser.new_page()
    unsupported.add_init_script("""const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind==='webgl2'?null:get.call(this,kind,...args)};""")
    unsupported.route('https://pagead2.googlesyndication.com/**', lambda route: route.fulfill(status=200,body=''))
    unsupported.goto(base+'/'); unsupported.locator('#problem:not([hidden])').wait_for()
    assert 'WebGL2' in unsupported.locator('#problem').inner_text()
    assert call(unsupported,'reset',{'sensors':[]})['observation']['step_index'] == 0
    unsupported.close()


SiteHandler = runpy.run_path(str(ROOT / 'scripts/site/preview/serve-site.py'))['SiteHandler']


class QuietServer(SiteHandler):
    def log_message(self, *_): pass


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('base_url', nargs='?', help='Optional built site root URL')
    ap.add_argument('--site-dir', type=Path, default=ROOT/'docs', help='Serve this static directory when no URL is given')
    ap.add_argument('--runner-only', action='store_true')
    ap.add_argument('--capture-dir',type=Path,help='Optional directory outside the repository for visual inspection')
    args=ap.parse_args()
    Draft202012Validator.check_schema(SCHEMA)
    server=None
    if args.base_url: base=args.base_url.rstrip('/')
    else:
        server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(QuietServer,directory=args.site_dir.resolve()))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        base='http://127.0.0.1:'+str(server.server_port)
    base += '/gyms/wfc-spatial'
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(args=FLAGS)
            print('Chromium', browser.version, flush=True)
            runner_test(browser,base+'/runner.html')
            if not args.runner_only: ui_test(browser,base,args.capture_dir)
            browser.close()
        import subprocess
        subprocess.run([sys.executable,'-B',str(GYM/'sdk/wfc_spatial_gym.py'),base+'/runner.html','--rgb','--software-gl'],check=True)
    finally:
        if server: server.shutdown(); server.server_close()


if __name__=='__main__': main()
