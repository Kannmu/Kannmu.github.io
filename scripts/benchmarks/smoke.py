"""Exercise the BUILT WFC-Spatial site with real Chromium software rendering."""
import argparse
import base64
import io
import json
from pathlib import Path
from urllib.parse import urlsplit
from PIL import Image
from playwright.sync_api import sync_playwright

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
    page.goto(url + '?lang=en&headless=1&res=96x96&difficulty=easy')
    page.wait_for_function('window.KannmuBench?.wfcSpatial')
    assert page.locator('#view').is_visible() and not page.locator('.config').is_visible()
    assert page.evaluate('Object.keys(__tools).filter(x=>x.startsWith("wfc_spatial_")).length') == 6

    def call(method, *params):
        return page.evaluate('([method,args])=>KannmuBench.wfcSpatial[method](...args)', [method, params])

    try:
        call('configure', {'action': 'continuous'})
        raise AssertionError('The agent API accepted human velocity mode')
    except Exception as e:
        assert 'Automation uses discrete' in str(e)

    def image(uri):
        im = Image.open(io.BytesIO(base64.b64decode(uri.split(',')[1]))).convert('RGB')
        assert im.size == (96, 96)
        return im

    config = dict(seed='28460', difficulty='easy', obs=['rgb', 'depth', 'normal', 'semantic', 'multi_cam', 'step_index', 'collision', 'task_prompt'], res=[96, 96])
    normalized = call('configure', config)
    assert normalized['grid'] == [8, 8, 2] and normalized['budget'] == 40
    initial = call('reset')
    assert initial == call('observe')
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
    assert call('evaluate')['benchmark_version'] == '2.0'
    hard = call('configure', {'difficulty': 'hard', 'res': [96, 96], 'obs': ['rgb', 'task_prompt']})
    assert hard['grid'] == [16, 16, 4] and hard['budget'] == 120 and hard['preset'] == 'neutral'
    hard_obs = call('reset')
    assert all(r == g == b for r, g, b in image(hard_obs['rgb']).getdata())
    assert len(hard_obs['task_prompt']['targets']) == 3
    assert {'truth', 'pose', 'nodes'}.isdisjoint(hard_obs)

    # Exercise the actual GL renderer every reset and step, not just numerical simulation.
    call('configure', dict(batch_mode=True, difficulty='easy', obs=['rgb'], res=[64, 64]))
    session = page.context.new_cdp_session(page)
    samples, gpu_rss = [], []
    system = browser.new_browser_cdp_session()
    try:
        import psutil
    except ImportError:
        psutil = None
    for first in range(0, args.episodes, 40):
        count = min(40, args.episodes - first)
        page.evaluate('''async ([start,n])=>{const a=KannmuBench.wfcSpatial;for(let i=start;i<start+n;i++){
          const obs=await a.reset({seed:i});if(!obs.rgb.startsWith('data:image/png;'))throw Error('Missing frame');
          await a.step('MOVE_FORWARD');await a.step('STOP');await a.evaluate();}}''', [first, count])
        session.send('HeapProfiler.collectGarbage')
        heap = session.send('Runtime.getHeapUsage')
        samples.append([first + count, heap['usedSize'], heap.get('backingStorageSize', 0)])
        gpu_ids = [r['id'] for r in system.send('SystemInfo.getProcessInfo')['processInfo'] if r['type'].lower() == 'gpu']
        if psutil and gpu_ids:
            gpu_rss.append(sum(psutil.Process(pid).memory_info().rss for pid in gpu_ids))
        elif gpu_ids and Path('/proc').is_dir():
            gpu_rss.append(sum(int(next(line.split()[1] for line in Path(f'/proc/{pid}/status').read_text().splitlines() if line.startswith('VmRSS:'))) * 1024 for pid in gpu_ids))
    resource = page.evaluate('window.__resources')
    print(json.dumps(dict(chromium=browser.version, heap_samples=samples, swiftshader_process_rss=gpu_rss, resources=resource)), flush=True)
    if gpu_rss:
        assert gpu_rss[-1] <= gpu_rss[0] + 64 * 1024 * 1024, gpu_rss
    assert resource == {'buffers': 2, 'textures': 0, 'programs': 1, 'loss': 0}, resource
    if samples:
        assert samples[-1][1] <= samples[0][1] + 3 * 1024 * 1024 and samples[-1][2] <= samples[0][2] + 3 * 1024 * 1024

    def download_trace():
        page.wait_for_selector('#review:not([hidden])')
        page.locator('#compact').uncheck()
        with page.expect_download() as downloaded:
            page.locator('#json').click()
        return json.loads(downloaded.value.path().read_text('utf8'))

    def delta_angle(first, last):
        return (last - first + 180) % 360 - 180

    for lang in ('', 'zh/'):
        page.goto(url + lang + ('?lang=zh-CN' if lang else '?lang=en') + '&difficulty=easy&res=96x96')
        page.wait_for_selector('#view:not([hidden])')
        assert page.locator('.kt-header').is_visible()
        assert page.locator('h1').inner_text() == 'WFC-Spatial'
        assert page.locator('#c-mode').input_value() == 'human'
        assert page.locator('.config select').count() == 2
        setup, view = page.locator('.config').bounding_box(), page.locator('.instrument').bounding_box()
        assert setup['x'] >= view['x'] + view['width'] and abs(setup['y'] - view['y']) < 4, 'Desktop setup must sit beside the camera'
        assert not page.locator('#c-mode').is_visible()
        assert page.locator('table').count() == 1
        assert page.locator('table thead th').count() == 5
        assert page.locator('table tbody tr:not([data-board-tier])').count() == 0
        before = page.locator('#view').evaluate('el=>el.toDataURL()')
        call('reset')
        call('step', 'TURN_RIGHT')
        assert page.locator('#view').evaluate('el=>el.toDataURL()') == before, 'API must not turn the human camera'
        page.locator('#view').focus()
        page.keyboard.press('w')
        page.wait_for_timeout(650)
        page.keyboard.press('a')
        page.wait_for_timeout(500)
        page.locator('[data-action=STOP]').click()
        trace = download_trace()
        assert trace['config']['action'] == 'continuous'
        a, b = trace['poses'][0], trace['poses'][-1]
        assert abs(delta_angle(a['yaw'], b['yaw']) + 45) < .001, (a, b)
        assert 1.1 < trace['evaluation']['metrics']['path_length_m'] <= 1.3, trace['evaluation']['metrics']
        assert ('剩余距离' if lang else 'Distance left') in page.locator('#metrics').inner_text()
        page.locator('#time').fill('0')
        assert ('起点' if lang else 'Start') in page.locator('#decision').inner_text()
        page.locator('#trace-file').set_input_files({'name': 'test.jsonl', 'mimeType': 'application/json', 'buffer': (json.dumps(trace) + '\n' + json.dumps(trace)).encode()})
        page.wait_for_function('document.querySelector("#record").length===3')
        assert not page.locator('#errors').inner_text()
        page.locator('#c-seed').fill('76543210')
        page.locator('#setup button[type=submit]').click()
        page.wait_for_function("location.search.includes('76543210')")
        assert not page.locator('#review').is_visible()
        page.keyboard.down('w')
        page.wait_for_timeout(500)
        page.keyboard.up('w')
        page.wait_for_timeout(80)
        camera = page.locator('#view').bounding_box()
        x, y = camera['x'] + camera['width'] / 2, camera['y'] + camera['height'] / 2
        page.mouse.move(x, y); page.mouse.down(); page.mouse.move(x + 24, y, steps=3); page.mouse.up()
        page.wait_for_timeout(120)
        page.locator('[data-action=STOP]').click()
        hold = download_trace()
        assert .8 <= hold['evaluation']['metrics']['path_length_m'] <= 1.7
        assert 6 <= delta_angle(hold['poses'][0]['yaw'], hold['poses'][-1]['yaw']) <= 11
        page.locator('#c-mode').evaluate("el=>{el.value='agent';el.dispatchEvent(new Event('change',{bubbles:true}));}")
        page.wait_for_selector('#agent-view:not([hidden])')
        assert page.locator('#view').is_hidden()
        page.locator('#agent-view').focus()
        page.keyboard.press('d')
        page.wait_for_function('document.querySelector("#counter").textContent.startsWith("1 /")')
        page.locator('#setup button[type=submit]').click()
        page.wait_for_function('document.querySelector("#counter").textContent.startsWith("0 /")')
        report = call('evaluate')
        assert report['benchmark_version'] == '2.0' and 0 <= report['metrics']['score'] <= 100
        page.set_viewport_size({'width': 375, 'height': 750})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), lang
        page.set_viewport_size({'width': 1280, 'height': 720})

    page.goto(url + 'zh/?lang=zh-CN&task=perspective_qa&difficulty=hard&res=96x96')
    page.wait_for_selector('#answer-inputs')
    assert page.locator('#answer-inputs input, #answer-inputs select').count() == 4
    assert page.locator('#answer-q1').evaluate('el => el.type') == 'text'
    page.locator('#answer-q2').fill('3.6')
    page.locator('#submit').click()
    answers = download_trace()['evaluation']
    assert answers['reason'] == 'SUBMIT_ANSWER'
    assert answers['metrics']['qa_total'] == 4 and answers['metrics']['qa_correct'] in [0, 1]
    assert answers['metrics']['score'] in [0, 25]
    tooltip_link = page.locator('a[href="#metric-macro"]')
    tooltip = page.locator('#metric-tip-board-macro')
    tooltip_link.hover()
    assert tooltip.is_visible()
    anchor = tooltip_link.bounding_box(); box = tooltip.bounding_box()
    page.mouse.move(anchor['x'] + anchor['width'] / 2, box['y'] + box['height'] / 2, steps=8)
    assert tooltip.is_visible()
    page.keyboard.press('Escape')
    assert tooltip.is_hidden()
    assert not errors, errors
    assert not external, external

    fallback = browser.new_page()
    fallback.add_init_script('''const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...rest) {
        return type === 'webgl2' ? null : get.call(this, type, ...rest);
      };''')
    for lang in ('', 'zh/'):
        fallback.goto(url + lang + ('?lang=zh-CN' if lang else '?lang=en'))
        fallback.wait_for_selector('#webgl-fallback:not([hidden])')
        assert fallback.locator('#c-task').is_disabled() and fallback.locator('#c-mode').is_disabled()
        fallback.locator('#developer > summary').click()
        assert fallback.locator('#c-mode').is_visible() and fallback.locator('#advanced').inner_text().strip()
        before_url = fallback.url
        fallback.locator('#setup button[type=submit]').click()
        assert fallback.url == before_url and fallback.locator('#webgl-fallback').is_visible()
        fallback.locator('#example-replay').click()
        fallback.wait_for_selector('#review:not([hidden])')
        assert fallback.locator('#replay-unavailable').is_visible()
        assert fallback.locator('#map').evaluate('map => map.getContext("2d").getImageData(20,20,1,1).data[3]') == 255
        fallback.locator('#time').fill('0')
        assert ('起点' if lang else 'Start') in fallback.locator('#decision').inner_text()
    static = browser.new_page(java_script_enabled=False)
    static.goto(url + 'zh/')
    assert static.locator('table thead th').count() == 5 and static.locator('h1').inner_text() == 'WFC-Spatial'
    assert static.locator('[data-board-tier=standard]:visible').count() > 0 and static.locator('[data-board-tier=hard]:visible').count() == 0
    static.locator('#board-hard').check()
    assert static.locator('[data-board-tier=hard]:visible').count() > 0 and static.locator('[data-board-tier=standard]:visible').count() == 0
    assert static.locator('.archive .run-details').count() >= 2
    print('PASS: real WebGL2 sensors, agent/Human isolation, 45° tap, 1.2 m tap, holds, replay/digest, sealed truth, WebMCP, memory, both languages, mobile, no WebGL fallback, no JS and no external requests.')
    browser.close()
