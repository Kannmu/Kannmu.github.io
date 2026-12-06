"""Smoke-test a BUILT site. Run with a local URL; no episode data leaves the browser."""
import argparse
import base64
import io
import json
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
from PIL import Image

parser = argparse.ArgumentParser()
parser.add_argument('base_url')
parser.add_argument('--episodes', type=int, default=520)
args = parser.parse_args()
url = args.base_url.rstrip('/') + '/benchmarks/wfc-spatial/'

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    page = browser.new_page()
    errors, external = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: external.append(r.url) if urlsplit(r.url).netloc not in ('', urlsplit(url).netloc) else None)
    page.add_init_script('''window.__tools = {};window.__resources = {buffers:0,textures:0,programs:0,loss:0};
Object.defineProperty(document,'modelContext',{value:{registerTool(tool){window.__tools[tool.name]=tool;}}});
for(const [method,counter] of [['createBuffer','buffers'],['createTexture','textures'],['createProgram','programs']]){
  const original=WebGL2RenderingContext.prototype[method];WebGL2RenderingContext.prototype[method]=function(...args){window.__resources[counter]++;return original.apply(this,args);};}
window.addEventListener('webglcontextlost',()=>window.__resources.loss++,true);''')
    page.goto(url + '?headless=1&res=96x96&grid=3x3x2')
    page.wait_for_function('window.KannmuBench?.wfcSpatial')
    assert page.locator('#view').is_visible() and not page.locator('.config').is_visible()
    assert page.evaluate('Object.keys(__tools).filter(x=>x.startsWith("wfc_spatial_")).length') == 6
    def call(method, *params):
        return page.evaluate('([method,args])=>KannmuBench.wfcSpatial[method](...args)', [method, params])
    config = dict(seed='28460', obs=['rgb', 'depth', 'normal', 'semantic', 'multi_cam', 'step_index', 'collision', 'task_prompt'], grid=[4, 4, 3], res=[96, 96])
    call('configure', config)
    initial = call('reset')
    assert initial == call('observe')
    def image(uri):
        im = Image.open(io.BytesIO(base64.b64decode(uri.split(',')[1]))).convert('RGB')
        assert im.size == (96, 96)
        return im
    assert len(set(image(initial['depth']).getdata())) > 2
    assert len(set(image(initial['semantic']).getdata())) > 1
    assert len(set(image(initial['normal']).getdata())) > 1
    assert len(initial['multi_cam']) == 4 and initial['multi_cam'][0] == initial['rgb']
    assert len(set(initial['multi_cam'])) > 1
    assert call('step', 'TURN_RIGHT')['observation']['rgb'] == initial['multi_cam'][2]
    try:
        call('exportTrace')
        raise AssertionError('unsealed trace')
    except Exception as e:
        assert 'sealed' in str(e)
    assert page.evaluate("__tools.wfc_spatial_evaluate.execute({}).then(r=>r.structuredContent.reason)") == 'EVALUATE'
    assert page.evaluate("__tools.wfc_spatial_reset.execute({seed:'28460'}).then(r=>r.structuredContent.rgb)") == initial['rgb']
    call('evaluate'); atlases=call('exportTrace', {'include_truth':True})['atlases']; assert atlases[0]['occupied'] and atlases[0]['visibility']
    # Exercise the actual GL renderer every reset and step, not just numerical simulation.
    call('configure', dict(batch_mode=True, grid=[3,3,2], obs=['rgb'], res=[64,64]))
    session = page.context.new_cdp_session(page)
    samples, gpu_rss = [], []
    system = browser.new_browser_cdp_session()
    try:
        import psutil
    except ImportError:
        psutil = None
    for first in range(0,args.episodes,40):
        count=min(40,args.episodes-first)
        page.evaluate('''async ([start,n])=>{const a=KannmuBench.wfcSpatial;for(let i=start;i<start+n;i++){
          const obs=await a.reset({seed:i});if(!obs.rgb.startsWith('data:image/png;'))throw Error('Missing frame');
          await a.step('MOVE_FORWARD');await a.step('STOP');await a.evaluate();}}''',[first,count])
        session.send('HeapProfiler.collectGarbage')
        heap=session.send('Runtime.getHeapUsage'); samples.append([first+count,heap['usedSize'],heap.get('backingStorageSize',0)])
        gpu_ids = [r['id'] for r in system.send('SystemInfo.getProcessInfo')['processInfo'] if r['type'].lower()=='gpu']
        if psutil and gpu_ids:
            gpu_rss.append(sum(psutil.Process(pid).memory_info().rss for pid in gpu_ids))
        elif gpu_ids and Path('/proc').is_dir():
            gpu_rss.append(sum(int(next(line.split()[1] for line in Path(f'/proc/{pid}/status').read_text().splitlines() if line.startswith('VmRSS:')))*1024 for pid in gpu_ids))
    resource=page.evaluate('window.__resources');print(json.dumps(dict(chromium=browser.version,heap_samples=samples,swiftshader_process_rss=gpu_rss,resources=resource)),flush=True)
    if gpu_rss: assert gpu_rss[-1]<=gpu_rss[0]+64*1024*1024, gpu_rss
    assert resource=={'buffers':2,'textures':0,'programs':1,'loss':0}, resource
    assert samples[-1][1] <= samples[0][1]+3*1024*1024 and samples[-1][2]<=samples[0][2]+3*1024*1024
    for lang in ('','zh/'):
        page.goto(url+lang+'?lang='+('zh-CN' if lang else 'en')+'&res=96x96&grid=3x3x2');page.wait_for_selector('#c-task');assert page.locator('.kt-header').is_visible()
        assert page.locator('h1').inner_text()=='WFC-Spatial'
        page.get_by_role('button',name='停止' if lang else 'Stop',exact=True).click();page.wait_for_selector('#review:not([hidden])');assert 'DTG' in page.locator('#metrics').inner_text()
        page.locator('#time').fill('0');assert 'RESET' in page.locator('#decision').inner_text()
        trace=call('exportTrace');page.locator('#trace-file').set_input_files({'name':'test.jsonl','mimeType':'application/json','buffer':(json.dumps(trace)+'\n'+json.dumps(trace)).encode()});page.wait_for_function('document.querySelector("#record").length===3');assert not page.locator('#errors').inner_text()
        page.locator('#c-seed').fill('76543210');page.locator('#setup button[type=submit]').click();page.wait_for_function("location.search.includes('76543210')");assert not page.locator('#review').is_visible();page.locator('#view').focus();page.keyboard.press('ArrowRight');page.wait_for_function('document.querySelector("#counter").textContent.startsWith("1 /")')
        page.set_viewport_size({'width':375,'height':750});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),lang
    assert not errors,errors
    assert not external,external
    print('PASS: synchronized sensors, replay and digest, WebMCP, sealed truth, bilingual UI, keyboard, mobile, no external requests.')
    browser.close()
