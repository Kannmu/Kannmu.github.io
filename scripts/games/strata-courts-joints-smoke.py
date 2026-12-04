"""Render certified joints with the shipped WebGPU kernel and inspect canvas pixels."""
import argparse
from importlib import import_module
from io import BytesIO
from pathlib import Path
from urllib.parse import urljoin

from PIL import Image, ImageChops, ImageDraw, ImageStat
from playwright.sync_api import expect, sync_playwright

MONITOR = '''
window.passes = []; let events = [];
const begin = GPUCommandEncoder.prototype.beginComputePass;
GPUCommandEncoder.prototype.beginComputePass = function(d) {
  events.push(d.label); return begin.call(this, d);
};
const submit = GPUQueue.prototype.submit;
GPUQueue.prototype.submit = function(...args) {
  const value = submit.apply(this, args); passes.push(events.join('/')); events = []; return value;
};
GPURenderPassEncoder.prototype.draw = () => { throw Error('Unexpected mesh draw'); };
Element.prototype.requestPointerLock = () => { throw Error('Unexpected pointer lock'); };
'''
FIXTURES = '''async (route) => {
  const load = file => import(new URL(file,route));
  const { CityView, prepareCityView } = await load('city-render.min.js');
  const { KIT_MODULES } = await load('kit-catalog.js');
  const { cellIndex, packTile } = await load('world-native-grid.js');
  const { COMPOUNDS, STATES, stateForAsset, fits } = await load('world-native-rules.js');
  const canvas = document.querySelector('canvas');
  const view = await CityView.create(canvas,false,await prepareCityView());
  window.heldChunks = [];
  const asset = (role,style=0,ports) => KIT_MODULES.find(a => a.role===role&&a.style===style&&(ports===undefined||a.ports===ports));
  const packed = (role,style=0,turn=0,ports) => packTile(asset(role,style,ports).id,turn,0);
  window.drawJoint = async (name, mode=1) => {
    for(const c of heldChunks) view.drop(c);
    const chunks = new Map();
    function put(x,y,z,w) {
      const cx=x>>3,cy=y>>3,cz=z>>3,k=[cx,cy,cz].join(',');
      if(!chunks.has(k)) chunks.set(k,{cx,cy,cz,tiles:new Uint16Array(512)});
      chunks.get(k).tiles[cellIndex(x&7,y&7,z&7)] = w;
    }
    let eye, look;
    if(name==='vault'||name==='switchback') {
      const slots=COMPOUNDS[+(name==='switchback')][0];
      for(let i=0;i<8;i++) {
        const {id,turn}=STATES[slots[i].state].variants[0],q=i&3;
        if(id) put(+ (q===1||q===2)-1,i>>2,+(q>=2),packTile(id,turn,0));
      }
      [eye,look] = name==='vault' ? [[-2.7,2.1,6.7],[.9,6.5,3.4]] : [[-.9,2.04,7.75],[-2,2.4,2.5]];
    } else if(name==='canal') {
      const canal=KIT_MODULES.find(a=>a.role==='water'&&a.water===5&&a.style===0).id;
      if(!fits(stateForAsset(canal,1),stateForAsset(canal,3),1)) throw Error('Illegal canal fixture');
      put(-1,0,0,packTile(canal,1,0)); put(0,0,0,packTile(canal,3,0));
      eye=[-3.4,1.9,.25];look=[.1,.28,2.2];
    } else if(name==='arcade') {
      const gallery=asset('gallery',0,5).id,hall=asset('hall',2,5).id;
      if(!fits(stateForAsset(gallery,0),stateForAsset(hall,0),2)) throw Error('Illegal arch fixture');
      put(0,0,-1,packTile(gallery,0,0));put(0,0,0,packTile(hall,0,0));
      eye=[2.13,1.77,-2.8];look=[1.94,1.9,2.7];
    } else if(name==='deck') {
      for(const x of [-1,0]) for(const z of [-1,0]) put(x,-1,z,packed('roof'));
      eye=[0,3,0];look=[0,-3.75,0];
    } else {
      for(const x of [-1,0]) for(const z of [-1,0]) put(x,0,z,packed('support',1,(x-z)&3));
      eye=[1.8,1.35,1.5];look=[0,1.8,0];
    }
    heldChunks=[...chunks.values()];for(const c of heldChunks) view.install(c);
    const dx=look[0]-eye[0],dy=look[1]-eye[1],dz=look[2]-eye[2];
    view.pose({x:eye[0],y:eye[1],z:eye[2],yaw:Math.atan2(-dx,-dz),pitch:Math.atan2(dy,Math.hypot(dx,dz))});
    view.setInspection(mode);
    if(!view.draw(0,false)) throw Error('No fixture frame');
    await view.device.queue.onSubmittedWorkDone();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  };
}'''


def shot(page):
    return Image.open(BytesIO(page.locator('canvas').first.screenshot())).convert('RGB')


def report(images, target):
    width, height = 365, 226
    sheet = Image.new('RGB', (2 * width, ((len(images)+1)//2) * (height + 22)), '#161616')
    labels = ImageDraw.Draw(sheet)
    for i, (name, image) in enumerate(images.items()):
        x, y = (i % 2) * width, (i // 2) * (height + 22)
        image.thumbnail((width, height))
        sheet.paste(image, (x, y + 22))
        labels.text((x + 8, y + 5), name, fill='white')
    target.mkdir(parents=True, exist_ok=True)
    sheet.save(target / 'strata-joints.png')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('--chromium')
    parser.add_argument('--shots', type=Path)
    args = parser.parse_args()
    route = urljoin(args.base.rstrip('/')+'/', 'games/strata-courts/')
    smoke = import_module('strata-courts-smoke')
    errors, images = [], {}
    with sync_playwright() as pw:
        browser = smoke.launch_chromium(pw, args.chromium)
        ctx = browser.new_context(viewport={'width': 721, 'height': 449}, reduced_motion='reduce')
        ctx.add_init_script(MONITOR)
        page = ctx.new_page()
        smoke.watch_errors(page, errors)
        page.route('**/__strata-joints', lambda r: r.fulfill(content_type='text/html', body='''
            <style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>'''))
        page.goto(urljoin(args.base, '/__strata-joints'))
        page.evaluate(FIXTURES, route)
        for name in ('deck', 'vault', 'switchback', 'canal', 'arcade', 'pier'):
            page.evaluate('([name,mode])=>drawJoint(name,mode)', [name, 2 if name == 'deck' else 1])
            assert page.evaluate('passes.at(-1)') == 'inspect'
            pic = shot(page)
            if name == 'deck':
                crop = pic.crop((290, 155, 431, 294))
                extents = crop.getextrema()
                assert all(abs(lo-axis) <= 1 and abs(hi-axis) <= 1
                           for (lo, hi), axis in zip(extents, (128, 255, 128))), extents
            else:
                assert ImageStat.Stat(pic.convert('L')).stddev[0] > 15, name
                images[name] = pic
        page.evaluate('drawJoint("vault",3)')
        cells = shot(page)
        assert ImageStat.Stat(ImageChops.difference(images['vault'], cells)).mean[0] > .3
        images['vault: cell boundaries'] = cells
        for name, fixture, mode in [('RGB normals', 'vault', 2), ('zebra stripes', 'vault', 4),
                                    ('module IDs', 'deck', 5), ('SDF solid IDs', 'arcade', 6),
                                    ('depth false color', 'arcade', 7)]:
            page.evaluate('([name,mode])=>drawJoint(name,mode)', [fixture, mode])
            assert page.evaluate('passes.at(-1)') == 'inspect'
            pic = shot(page)
            if mode == 4:
                lo, hi = pic.convert('L').getextrema()
                assert lo < 35 and hi > 220, (lo, hi)
            else:
                diff = ImageChops.difference(pic.getchannel('R'), pic.getchannel('B'))
                assert ImageStat.Stat(diff).mean[0] > 7, name
            if mode == 5:
                assert len({pic.getpixel((x, y)) for x in (320, 400) for y in (185, 265)}) == 4
            images[name] = pic
        ctx.close()
        for mobile in (False, True):
            size = {'width': 390, 'height': 720} if mobile else {'width': 721, 'height': 449}
            ctx = browser.new_context(viewport=size, has_touch=mobile, reduced_motion='reduce')
            ctx.add_init_script(MONITOR)
            page = ctx.new_page()
            smoke.watch_errors(page, errors)
            page.goto(route + ('zh/' if mobile else '') + '?seed=sun-court&inspect=geometry&no-pointer-lock')
            expect(page.locator('#game')).to_have_attribute('data-state', 'ready', timeout=90000)
            expect(page.locator('#inspect-sdf')).to_have_value('geometry')
            page.locator('#start-game').click()
            page.wait_for_function('passes.length>0')
            assert page.evaluate('passes.every(p=>p==="inspect")')
            pic = shot(page)
            assert ImageStat.Stat(pic.convert('L')).stddev[0] > 10
            images['generated world: ' + ('mobile' if mobile else 'desktop')] = pic
            page.keyboard.press('Escape')
            expect(page.locator('#pause-menu')).to_be_visible()
            page.locator('#inspect-sdf').select_option('lit')
            page.locator('#resume-game').click()
            page.wait_for_function('passes.some(p=>p.endsWith("primary/occlusion/meter/present"))')
            ctx.close()
        browser.close()
    assert not errors, errors
    if args.shots:
        report(images, args.shots)
    print('WebGPU: flat signed-XYZ deck, certified joints, and desktop/mobile inspection passed.')


if __name__ == '__main__':
    main()
