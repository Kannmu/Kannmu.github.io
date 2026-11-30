"""Exercise the built game in Chromium. Optional --shots writes visual evidence."""
import argparse
import base64
import math
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

KEY = 'kannmu:foldlight:v1:white-city-7319'


def saved(page):
    return page.evaluate('key => JSON.parse(localStorage.getItem(key))', KEY)


def frame(page):
    # Sample the middle of the displayed WebGL surface, outside all controls.
    image = base64.b64encode(page.locator('#city').screenshot()).decode()
    values = page.evaluate('''async b => {
      const img = new Image(); img.src='data:image/png;base64,'+b; await img.decode();
      const c=document.createElement('canvas'); c.width=64; c.height=40;
      const ctx=c.getContext('2d');ctx.drawImage(img,img.width*.12,img.height*.18,img.width*.76,img.height*.62,0,0,64,40);
      const a=ctx.getImageData(0,0,64,40).data;
      return Array.from({length:2560},(_,i)=>(a[i*4]+2*a[i*4+1]+a[i*4+2])/4);
    }''', image)
    assert max(values)-min(values) > 35, 'blank WebGL surface'
    return values


def play(page, touch=False):
    el=page.locator('#enter'); el.tap() if touch else el.click()
    expect(page.locator('#game')).to_have_attribute('data-state','play',timeout=40000)


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('base'); ap.add_argument('--chromium'); ap.add_argument('--shots', type=Path)
    args=ap.parse_args(); base=args.base.rstrip('/'); route=base+'/games/foldlight/'
    if args.shots: args.shots.mkdir(parents=True,exist_ok=True)
    def shot(page,n):
        if args.shots: page.screenshot(path=args.shots/(n+'.png'))
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=args.chromium,args=['--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        errors=[]
        def context(**kwargs):
            ctx=browser.new_context(service_workers='block',**kwargs)
            ctx.route('**/site-locale',lambda r:r.fulfill(json={'language':'en'}))
            page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('response',lambda r: errors.append(f'{r.status}: {r.url}') if r.status>=400 and '/games/foldlight/' in r.url else None)
            return ctx,page
        desktop,page=context(viewport={'width':1180,'height':700})
        page.goto(base+'/games/');page.locator('#game-foldlight a.toolbox-open').click();expect(page).to_have_url(route)
        assert page.locator('#cover img').evaluate('i=>i.complete&&i.naturalWidth>0')
        assert not page.evaluate("performance.getEntriesByType('resource').some(r=>r.name.includes('three.module'))")
        shot(page,'en-start');play(page);initial=frame(page);shot(page,'en-play')
        page.keyboard.press('e');expect(page.locator('#count')).to_have_text('1/13');start=saved(page)['pose']
        page.keyboard.press('f');assert len(saved(page)['edits'])==1
        page.keyboard.press('j');expect(page.locator('#book')).to_be_visible()
        page.locator('#world-settings summary').click();page.locator('#undo').click();assert saved(page)['edits']==[]
        page.locator('input[value=dusk]').check();page.locator('#map-fold summary').click()
        page.locator('#place-name').fill('West arch 西拱');page.locator('#mark').click()
        assert saved(page)['marks'][0]['name']=='West arch 西拱';shot(page,'en-book')
        page.locator('#places-list button').first.click();expect(page.locator('#game')).to_have_attribute('data-state','play')
        page.keyboard.down('w');page.keyboard.down('ArrowRight');page.wait_for_timeout(700);page.keyboard.up('ArrowRight');page.keyboard.up('w')
        after=frame(page);assert sum(abs(a-b) for a,b in zip(initial,after))/len(after)>4
        page.keyboard.press('j');moved=saved(page)['pose'];assert math.hypot(start['x']-moved['x'],start['z']-moved['z'])>.2 and abs(start['yaw']-moved['yaw'])>.05
        page.reload();play(page);page.keyboard.press('j');assert saved(page)['sun']=='dusk';assert len(saved(page)['prints'])==1
        page.locator('#stamps .found').click();expect(page.locator('#game')).to_have_attribute('data-state','play');page.keyboard.press('j');returned=saved(page)['pose'];assert abs(returned['x']-start['x'])<.02
        page.keyboard.press('Escape');page.locator('[data-site-language]').click();expect(page.locator('html')).to_have_attribute('lang','zh-CN')
        page.locator('#gate [data-book]').click();expect(page.locator('#book-count')).to_have_text('1 / 13')
        page.locator('#world-settings summary').click();page.locator('#seed').fill('石桥');page.locator('#seed-form button').first.click()
        page.wait_for_url('**/?seed=*');page.locator('#gate [data-book]').click();expect(page.locator('#book-count')).to_have_text('0 / 13');expect(page.locator('#book-seed')).to_have_text('石桥')
        page.locator('#manual').click();expect(page.locator('#back-to-city')).to_be_visible();page.locator('#back-to-city').click();expect(page.locator('#field-seed')).to_have_text('石桥');desktop.close()

        mobile,phone=context(viewport={'width':390,'height':820},device_scale_factor=1.5,is_mobile=True,has_touch=True)
        phone.goto(base+'/zh/games/');phone.locator('#game-foldlight a.toolbox-open').tap();expect(phone.locator('h1')).to_have_text('折光之城')
        shot(phone,'zh-phone-start');play(phone,True);m1=frame(phone);shot(phone,'zh-phone-play')
        phone.locator('#print').tap();initial_pose=saved(phone)['pose'];assert phone.evaluate('document.documentElement.scrollWidth===innerWidth');
        # Real two-finger input: walk and look at the same time, then lift both.
        cdp=mobile.new_cdp_session(phone)
        def finger(kind,points):cdp.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[{'x':x,'y':y,'id':i} for i,x,y in points]})
        finger('touchStart',[(1,75,565)]);finger('touchStart',[(1,75,565),(2,300,345)]);finger('touchMove',[(1,75,516),(2,252,358)]);phone.wait_for_timeout(750);finger('touchEnd',[])
        m2=frame(phone);assert sum(abs(a-b) for a,b in zip(m1,m2))/len(m1)>3
        phone.locator('#pause').tap();p2=saved(phone)['pose'];assert math.hypot(p2['x']-initial_pose['x'],p2['z']-initial_pose['z'])>.2 and abs(p2['yaw']-initial_pose['yaw'])>.08
        phone.locator('#gate [data-book]').tap();expect(phone.locator('#book-count')).to_have_text('1 / 13');shot(phone,'zh-phone-book');mobile.close()

        fallback,q=context(viewport={'width':720,'height':480});q.add_init_script("Object.defineProperty(HTMLCanvasElement.prototype,'requestPointerLock',{value:undefined});window.Worker=class {constructor(){throw Error('unavailable')}}")
        q.goto(route);play(q);bearing=q.locator('#bearing-value').inner_text();q.mouse.move(280,210);q.mouse.down();q.mouse.move(365,215,steps=4);q.mouse.up();expect(q.locator('#bearing-value')).not_to_have_text(bearing);q.keyboard.press('Escape');expect(q.locator('#game')).to_have_attribute('data-state','paused');fallback.close()

        unavailable,r=context();r.add_init_script("const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return k==='webgl2'?null:g.call(this,k,...a)}")
        r.goto(route+'zh/');r.locator('#enter').click();expect(r.locator('#game')).to_have_attribute('data-state','error');expect(r.locator('#intro')).to_contain_text('图形加速');expect(r.locator('#cover img')).to_be_visible();unavailable.close()
        assert not errors,errors;browser.close()
    print('Passed: directory, pixels, movement, fold/undo, print/return, maps, language, seeds, save/reload, multi-touch, drag and graphics fallbacks.')


if __name__=='__main__':main()
