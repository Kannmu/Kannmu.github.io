"""Exercise real RGBD meshes, the bilingual shell and the travel journal against a built site."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from PIL import Image, ImageStat

parser=argparse.ArgumentParser()
parser.add_argument('origin')
parser.add_argument('output',type=Path)
parser.add_argument('--survey',action='store_true')
args=parser.parse_args()
args.output.mkdir(parents=True,exist_ok=True)
base=args.origin.rstrip('/')+'/games/tidekeep/'
errors=[]

def watch(page):
    page.add_init_script('Element.prototype.requestPointerLock = undefined')
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('response',lambda r: errors.append((r.status,r.url)) if r.status>=400 and '/games/' in r.url else None)

def snap(page,k):
    path=args.output/(k+'.png')
    page.screenshot(path=path)
    with Image.open(path) as im:
        stats=ImageStat.Stat(im.convert('L'))
        assert stats.stddev[0]>9,(k,stats.stddev)

with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
    for width,height,mobile,lang,theme in [(1440,900,False,'','light'),(360,800,True,'zh/','light'),
                                            (1280,720,False,'zh/','dark'),(390,844,True,'','dark')]:
        page=browser.new_page(viewport=dict(width=width,height=height),has_touch=mobile,color_scheme=theme)
        watch(page)
        page.goto(base+lang,wait_until='load')
        expect(page.locator('h1')).to_have_text('潮堡' if lang else 'Tidekeep')
        assert page.locator('#menu').evaluate('m=>m.scrollWidth===m.clientWidth')
        snap(page,f'menu-{width}')
        if mobile: page.tap('#enter')
        else: page.keyboard.press('Enter')
        expect(page.locator('#hud')).to_be_visible()
        expect(page.locator('[data-to=quay]')).to_be_visible()
        snap(page,f'start-{width}')
        if mobile:
            page.tap('[data-to=quay]')
        else:
            page.keyboard.down('w')
            page.wait_for_timeout(170)
            page.keyboard.up('w')
        expect(page.locator('[data-to=pier]')).to_be_visible()
        page.wait_for_timeout(370)
        if mobile:
            session=page.context.new_cdp_session(page)
            for event,x in [('touchStart',320),('touchMove',248),('touchMove',171),('touchEnd',0)]:
                session.send('Input.dispatchTouchEvent',{'type':event,'touchPoints':[dict(x=x,y=366)] if x else []})
            page.tap('#hide')
            expect(page.locator('#markers')).to_be_hidden()
            page.tap('#pause')
        else:
            page.keyboard.down('j')
            page.wait_for_timeout(250)
            page.keyboard.up('j')
            page.keyboard.press('h')
            expect(page.locator('#markers')).to_be_hidden()
            page.keyboard.press('Escape')
        expect(page.locator('#menu')).to_be_visible()
        if mobile: page.tap('#enter')
        else: page.keyboard.press('Enter')
        expect(page.locator('#menu')).to_be_hidden()
        page.click('#pause')
        page.click('#log')
        expect(page.locator('#stops button')).to_have_count(2)
        page.locator('#stops button').last.click()
        expect(page.locator('#where')).to_have_text('外海小舟' if lang else 'The roadstead')
        page.click('#pause')
        page.click('.locale-control')
        expect(page).to_have_url(base+('' if lang else 'zh/'))
        page.click('#back')
        expect(page).to_have_url(args.origin.rstrip('/')+('' if lang else '/zh')+'/games/')
        expect(page.locator('a[href*="/games/tidekeep/"]').first).to_be_attached()
        page.close()
        print('Passed',width,theme,flush=True)
    if args.survey:
        page=browser.new_page(viewport=dict(width=1120,height=700),reduced_motion='reduce')
        watch(page)
        page.goto(base)
        spots=page.evaluate("""async () => {
          const {places} = await import('/games/tidekeep/routes.mjs');
          localStorage.setItem('kannmu-games:tidekeep:places', JSON.stringify(Object.keys(places)));
          return places;
        }""")
        page.reload()
        for i,(key,(label,_)) in enumerate(spots.items()):
            page.click('#log')
            page.get_by_role('button',name=label,exact=True).click()
            expect(page.locator('#where')).to_have_text(label)
            expect(page.locator('#hud')).to_be_visible()
            if not i: page.click('#hide')
            snap(page,key)
            page.click('#pause')
            print(key,label,flush=True)
        page.close()
    browser.close()
assert not errors,errors
