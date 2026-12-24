"""Exercise the built game through real input, recording submitted cameras and screenshots."""
from argparse import ArgumentParser
from io import BytesIO
from math import dist, log10
from pathlib import Path
import json
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

parser = ArgumentParser(description=__doc__)
parser.add_argument('origin')
parser.add_argument('--out', type=Path, required=True)
parser.add_argument('--channel', default='chrome')
parser.add_argument('--reference', type=Path, help='Optional local source directory with comparison boards')
args = parser.parse_args()
base = args.origin.rstrip('/')
args.out.mkdir(exist_ok=True, parents=True)
game = '/games/skyrim-interiors/'
errors = []
# Keep the host mouse free. Observe the uniforms and lifetimes without changing the application.
instrument = """
Element.prototype.requestPointerLock = undefined;
window.views = [];
window.buffers=0;
window.tracks=[];
window.gains=[];
const media=AudioContext.prototype.createMediaElementSource;
AudioContext.prototype.createMediaElementSource=function(audio){
  tracks.push(audio);return media.call(this,audio);
};
const gain=AudioContext.prototype.createGain;
AudioContext.prototype.createGain=function(){
  const g=gain.call(this);gains.push(g.gain);return g;
};
const gl=WebGL2RenderingContext.prototype;
const locations=new Map(),memory=new Map();
let eye=[],orbit=0,current,tex;
function hook(key,fn){
  const old=gl[key];
  gl[key]=function(...args){
    const result=old.apply(this,args);
    fn(result,...args);
    return result;
  };
}
function size(item,bytes){
  buffers-=memory.get(item)||0;
  buffers+=bytes;
  if(bytes)memory.set(item,bytes);else memory.delete(item);
}
hook('bindBuffer',(_,t,b)=>current=b);
hook('bufferData',(_,t,n)=>size(current,n));
hook('deleteBuffer',(_,b)=>size(b,0));
hook('bindTexture',(_,t,b)=>tex=b);
hook('texStorage2D',(_,t,l,f,w,h)=>size(tex,w*h*({36208:16,33330:2,34843:6,33321:1}[f]||1)));
hook('deleteTexture',(_,b)=>size(b,0));
hook('getUniformLocation',(loc,pr,name)=>locations.set(loc,name));
hook('uniform3fv',(_,loc,v)=>{if(locations.get(loc)==='eye')eye=Array.from(v);});
hook('uniform1f',(_,loc,v)=>{if(locations.get(loc)==='orbit')orbit=v;});
hook('drawArraysInstanced',()=>views.push({time:performance.now(),data:[...eye,orbit],bytes:buffers}));
"""


def capture(page, name):
    data = page.screenshot(path=args.out / (name+'.png'))
    rgb = np.asarray(Image.open(BytesIO(data)).convert('RGB'))
    assert rgb.std() > 4, name
    return rgb


def ready(page):
    page.wait_for_function('world.dataset.quality==="preview" && !document.querySelector("#enter").disabled',
                           timeout=120000)


def transition(page, key, end, name):
    page.evaluate('views.length=0')
    page.keyboard.press(key)
    page.wait_for_timeout(780)
    capture(page, name)
    page.wait_for_function('end=>views.at(-1)?.data[3]===end', arg=end, timeout=12000)
    views = page.evaluate('views')
    values = [f['data'][3] for f in views]
    assert len(views) > 15 and values == sorted(values, reverse=not end)
    assert max(abs(a-b) for a,b in zip(values, values[1:])) < .06
    elapsed = views[-1]['time'] - views[0]['time']
    return round(1000*(len(views)-1)/elapsed, 1)


def drag(page, dx, dy, button='left'):
    page.mouse.move(640, 360)
    page.mouse.down(button=button)
    page.mouse.move(640+dx, 360+dy, steps=16)
    page.mouse.up(button=button)


def run(page):
    page.goto(base+'/games/?lang=en', wait_until='load')
    link = page.locator('#game-skyrim-interiors a[href="'+game+'"]').first
    link.click(timeout=10000)
    ready(page)
    print('GPU',page.evaluate("""()=>{const g=world.getContext('webgl2');
        return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}"""),flush=True)
    assert page.evaluate("!performance.getEntriesByType('resource').some(e=>/detail[0-9]|tile[0-9]|music.ogg/.test(e.name))")
    capture(page, 'menu')
    sizes = []
    for i, title in enumerate(['entrance','steps','bridge']):
        if i:
            page.select_option('#room', index=i)
            ready(page)
        source = page.input_value('#room')
        print(title,'first scene ms',round(page.evaluate('''name=>{
          const entries=performance.getEntriesByType('resource').filter(e=>e.name.includes('/'+name+'/'));
          return performance.now()-Math.min(...entries.map(e=>e.startTime));
        }''',source)),flush=True)
        sizes.append(page.evaluate('buffers'))
        begin=page.evaluate('performance.now()')
        page.focus('#enter')
        page.keyboard.press('Enter')
        page.wait_for_selector('#menu',state='hidden')
        page.wait_for_function("world.dataset.quality==='detail' && tracks.at(-1)?.currentTime>0.2",timeout=120000)
        print(title,'enter to HD ms',round(page.evaluate('performance.now()')-begin),flush=True)
        assert source in page.evaluate("tracks.at(-1).currentSrc")
        assert page.evaluate("gains.at(-1).value>0")
        if i:
            assert page.evaluate("gains.at(-2).value<.1")
        page.wait_for_timeout(300)
        print(title,'allocated MB',round(page.evaluate('buffers')/1e6,2),flush=True)
        original = capture(page, title+'-orbit')
        drag(page, 348, 68)
        page.wait_for_timeout(680)
        side = capture(page, title+'-side')
        assert np.mean(np.abs(original.astype(float)-side)) > 2
        drag(page, 353, -260)
        drag(page, -28, 16, 'right')
        page.mouse.wheel(0, -145)
        page.wait_for_timeout(700)
        capture(page, title+'-above')
        page.keyboard.press('Escape')
        page.click('summary')
        page.locator('#softness').press('ArrowRight')
        page.click('#reset')
        page.click('summary')
        page.click('#enter')
        fps = transition(page, 'v', 0, title+'-approach')
        page.wait_for_timeout(240)
        start = page.evaluate('views.at(-1).data')
        rgb = capture(page, title+'-spawn')
        assert np.array_equal(rgb, capture(page, title+'-still')), 'unstable idle image'
        if args.reference:
            root = args.reference / source / 'candidate'
            board = np.asarray(Image.open(root/(title+'.png')).convert('RGB'))
            ref = board[105:825,18:1298]
            score = -10*log10(np.mean(((rgb.astype(float)-ref)/255)**2))
            print(title, 'PSNR', round(score,2), flush=True)
            if i==0:
                prior=np.asarray(Image.open(root.parent/'gaussians/review/entrance.png').convert('RGB'))[105:825,1314:2594]
                mse=np.mean(((rgb.astype(float)-prior)/255)**2)
                print('tavern vs accepted',-10*log10(max(mse,1e-15)),flush=True)
                assert mse<.0001
            meta = json.loads((root/'metadata.json').read_text())
            assert dist(start[:3],[r[3] for r in meta['spawn'][:3]]) < .00001
        page.evaluate('views.length=0')
        page.keyboard.press('Space')
        page.wait_for_timeout(180)
        page.keyboard.press('Space')
        page.wait_for_timeout(610)
        jump=page.evaluate('views.map(v=>v.data[1])')
        assert .51<max(jump)-start[1]<.61 and abs(jump[-1]-start[1])<.001,jump
        if not i:
            drag(page, -198, 0)
        page.evaluate('views.length=0')
        page.keyboard.down('w')
        if i == 2:
            page.keyboard.down('d')
        page.wait_for_timeout([6100,8800,4200][i])
        page.keyboard.up('w')
        page.keyboard.up('d')
        page.wait_for_timeout(480)
        capture(page, title+'-walk')
        if i == 0:
            drag(page, 480, 0)
            drag(page, 480, 0)
            drag(page, 465, 0)
            page.wait_for_timeout(150)
            capture(page, title+'-look-back')
        poses = page.evaluate('views.map(v=>v.data.slice(0,3))')
        motion=page.evaluate('views.map(v=>v.time)')
        print(title,'walk fps',round(1000*(len(poses)-1)/(motion[-1]-motion[0]),1),flush=True)
        heights = [p[1] for p in poses]
        rise = max(heights)-min(heights)
        assert rise > [.11,2.65,.75][i], (title,rise)
        assert max(dist(a,b) for a,b in zip(poses,poses[1:])) < .35
        assert dist(poses[0],poses[-1]) > [7,17,5][i]
        page.keyboard.press('Escape')
        page.click('#orbit')
        page.click('#enter')
        page.wait_for_function('views.at(-1).data[3]===1')
        capture(page,title+'-return')
        print(title, 'transition fps', fps, 'height range', round(rise,2), 'frames', len(poses), flush=True)
        page.keyboard.press('Escape')
    page.select_option('#room',index=0)
    ready(page)
    assert page.evaluate('buffers') == sizes[0], sizes
    print('preview GPU bytes', sizes, flush=True)
    page.click('#walk')
    page.click('#enter')
    page.wait_for_function('views.at(-1).data[3]===0')
    page.keyboard.press('Escape')
    page.locator('a[hreflang="zh-CN"], a[href="/games/skyrim-interiors/zh/"]').first.click()
    page.wait_for_url(base+game+'zh/')
    ready(page)
    capture(page, 'zh')
    page.set_viewport_size({'width':360,'height':780})
    page.emulate_media(color_scheme='dark')
    page.wait_for_timeout(450)
    capture(page,'narrow')
    assert page.evaluate('document.querySelector("#menu").scrollWidth<=document.querySelector("#menu").clientWidth')
    page.wait_for_timeout(700)
    page.click('a[href="/zh/games/"]')
    page.wait_for_url(base+'/zh/games/')
    assert page.locator('a[href="'+game+'zh/"]').count()
    page.wait_for_load_state('load')
    page.locator('a[href="'+game+'zh/"]').first.click()
    ready(page)
    page.click('a[href="'+game+'"]')
    page.wait_for_url(base+game)
    ready(page)
    page.wait_for_timeout(650)
    capture(page,'narrow-en')
    page.click('a[href="/games/"]')
    page.wait_for_url(base+'/games/')


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=args.channel, args=['--enable-gpu'])
    page = browser.new_page(viewport={'width':1280,'height':720}, color_scheme='light')
    page.add_init_script(instrument)
    page.on('pageerror',lambda e: errors.append(str(e)))
    def console(m):
        if m.type != 'error':
            return
        url = m.location.get('url','')
        if '/games/skyrim-interiors/' not in page.url and url.startswith('https://pagead2.googlesyndication.com/'):
            print('External directory ad', m.text, flush=True)
            return
        errors.append([m.text, url, page.url])
    page.on('console',console)
    page.on('response',lambda r: errors.append([r.status,r.url]) if r.status>=400 and r.url.startswith(base) else None)
    try:
        run(page)
    finally:
        browser.close()
        print(json.dumps(errors,ensure_ascii=False))
    assert not errors
