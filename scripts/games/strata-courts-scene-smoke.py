"""Exercise the published SDF kernels, core-only fallback, movement and actual idle submissions."""
import argparse
from importlib import import_module
from io import BytesIO
from pathlib import Path
from urllib.parse import urljoin
from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import expect, sync_playwright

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
        browser.close()
    assert not errors,errors


if __name__=='__main__':main()
