"""Exercise the published SDF kernels, core-only fallback, movement and actual idle submissions."""
import argparse
from importlib import import_module
from io import BytesIO
from pathlib import Path
from urllib.parse import parse_qs, urljoin, urlsplit
from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import expect, sync_playwright

BLOCK_POINTER_LOCK = '''Element.prototype.requestPointerLock = function() {
    throw new Error('Smoke tests must not request native pointer lock');
};'''

MONITOR = '''
window.framesSDF=0;window.lastSDF=0;window.sequence=[];window.presentations=[];window.timings=[];
const begin=GPUCommandEncoder.prototype.beginComputePass;
GPUCommandEncoder.prototype.beginComputePass=function(desc){if(desc?.label)sequence.push(desc.label);return begin.call(this,desc)};
const submit=GPUQueue.prototype.submit;
GPUQueue.prototype.submit=function(...args){const result=submit.apply(this,args);if(sequence.includes('present')){
 framesSDF++;lastSDF=performance.now();presentations.push(sequence.join('/'));if(presentations.length>80)presentations.shift();
 const t=lastSDF;this.onSubmittedWorkDone().then(()=>{timings.push(performance.now()-t)});
}sequence.length=0;return result;};
// Even a fullscreen triangle or a prepared-but-unused mesh pipeline violates
// this renderer's contract: presentation is a compute storage-texture write.
for (const [type,names] of [[GPUDevice,['createRenderPipeline','createRenderPipelineAsync','createRenderBundleEncoder']],
  [GPUCommandEncoder,['beginRenderPass']], [GPURenderPassEncoder,['draw','drawIndexed','drawIndirect','drawIndexedIndirect']]]) {
  for(const name of names) type.prototype[name]=()=>{throw Error('Unexpected raster operation: '+name)};
}
const buffer=GPUDevice.prototype.createBuffer;
GPUDevice.prototype.createBuffer=function(desc){
  if(desc.usage & (GPUBufferUsage.VERTEX|GPUBufferUsage.INDEX))throw Error('Unexpected mesh buffer: '+desc.label);
  return buffer.call(this,desc);
};
'''


def pixels(page):
    box=page.locator('#city').bounding_box()
    return Image.open(BytesIO(page.screenshot(clip=box))).convert('RGB').resize((120,80))


def check_localized_navigation(page, route):
    stage = page.locator('#game')
    pause = page.locator('#pause-menu')
    plan = page.locator('#stage-atlas')
    plan_level = page.locator('#map-layer')
    diagnostics = page.locator('#diagnostics-toggle')
    page.goto(route + '?seed=sun%2Bcourt&debug=1&inspect=geometry&no-pointer-lock')
    expect(stage).to_have_attribute('data-state', 'ready', timeout=90000)
    expect(stage).to_have_attribute('data-inspect-view', 'geometry')
    page.locator('#start-game').click()
    page.keyboard.press('Escape')
    expect(diagnostics).to_be_checked()
    history_length = page.evaluate('history.length')
    diagnostics.uncheck()
    page.locator('#inspect-sdf').select_option('lit')
    assert page.evaluate('history.length') == history_length
    pause.locator('[data-site-language]').click()
    expect(page.locator('html')).to_have_attribute('lang', 'zh-CN')
    expected = {'seed': ['sun+court'], 'no-pointer-lock': ['']}
    assert parse_qs(urlsplit(page.url).query, keep_blank_values=True) == expected, page.url
    expect(stage).to_have_attribute('data-state', 'ready', timeout=90000)
    expect(stage).to_have_attribute('data-inspect-view', 'lit')

    page.locator('#start-game').click()
    page.keyboard.press('m')
    expect(plan).to_be_hidden()
    page.keyboard.press('Escape')
    expect(diagnostics).not_to_be_checked()
    expect(plan_level).to_be_hidden()
    diagnostics.check()
    expect(plan_level).to_be_visible()
    page.locator('#resume-game').click()
    page.keyboard.press('m')
    expect(plan).to_be_visible()
    page.locator('#toggle-map').click()
    expect(plan).to_be_hidden()
    page.keyboard.press('Escape')
    page.locator('#manual').click()
    expect(page.get_by_role('heading', name='平面图')).to_be_visible()
    page.locator('#back-to-city').click()
    assert parse_qs(urlsplit(page.url).query, keep_blank_values=True) == {**expected, 'debug': ['1']}, page.url
    print('Localized game links and diagnostics plan controls verified', flush=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base');parser.add_argument('--chromium');parser.add_argument('--shots',type=Path)
    parser.add_argument('--profile-only',action='store_true');args=parser.parse_args()
    route=urljoin(args.base.rstrip('/')+'/', 'games/strata-courts/')
    smoke=import_module('strata-courts-smoke');errors=[]
    with sync_playwright() as pw:
        browser=smoke.launch_chromium(pw,args.chromium)
        for fallback in ([False] if args.profile_only else [False,True]):
            ctx=browser.new_context(viewport={'width':480,'height':320},reduced_motion='reduce')
            ctx.add_init_script(MONITOR)
            ctx.add_init_script(BLOCK_POINTER_LOCK)
            ctx.route('**/site-locale', lambda request: request.fulfill(json={'language': 'en'}))
            if fallback:
                ctx.add_init_script('''window.Worker=class{constructor(){throw Error('No worker')}};
                const original=GPUAdapter.prototype.requestDevice;
                GPUAdapter.prototype.requestDevice=function(desc){return original.call(this,{...desc,requiredFeatures:[]})};''')
            page=ctx.new_page();smoke.watch_errors(page,errors);page.goto(route)
            expect(page.locator('#game')).to_have_attribute('data-state','ready',timeout=90000)
            page.locator('#start-game').click();page.wait_for_function('framesSDF>=3')
            before=pixels(page);assert ImageStat.Stat(before.convert('L')).stddev[0]>7
            if args.shots:
                args.shots.mkdir(parents=True,exist_ok=True);page.screenshot(path=args.shots/('core.png' if fallback else 'sdf.png'))
            n=page.evaluate('framesSDF');page.keyboard.down('w')
            try: page.wait_for_function(f'framesSDF>={n+9}',timeout=60000)
            finally: page.keyboard.up('w')
            after=pixels(page);assert ImageStat.Stat(ImageChops.difference(before,after)).mean[0]>1
            page.wait_for_function('framesSDF>0&&performance.now()-lastSDF>1400',timeout=90000)
            count=page.evaluate('framesSDF');page.wait_for_timeout(550);assert page.evaluate('framesSDF')==count,'idle scene still submits frames'
            data=page.evaluate('({stages:[...new Set(presentations)], completionMs:timings.slice(-10), fpsFrames:framesSDF})')
            tail='primary/occlusion/meter/present'
            assert all(stages in (tail,'probe/publishProbes/'+tail) for stages in data['stages']),data
            print(('core-only / no worker' if fallback else 'published SDF'),data,flush=True)
            page.keyboard.press('Escape');expect(page.locator('#pause-menu')).to_be_visible();ctx.close()
        if not args.profile_only:
            with browser.new_context(viewport={'width': 800, 'height': 600}, reduced_motion='reduce') as context:
                context.add_init_script(BLOCK_POINTER_LOCK)
                context.route('**/site-locale', lambda request: request.fulfill(json={'language': 'en'}))
                page = context.new_page()
                smoke.watch_errors(page, errors)
                check_localized_navigation(page, route)
        browser.close()
    assert not errors,errors


if __name__=='__main__':main()
