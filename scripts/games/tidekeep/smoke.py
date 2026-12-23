"""Exercise continuous keyboard and touch input against a production Kannmu build."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from PIL import Image, ImageStat

parser=argparse.ArgumentParser()
parser.add_argument('origin')
parser.add_argument('output',type=Path)
parser.add_argument('--walk',action='store_true')
parser.add_argument('--gpu',action='store_true')
args=parser.parse_args()
args.output.mkdir(parents=True,exist_ok=True)
base=args.origin.rstrip('/')+'/games/tidekeep/'
errors=[]

def watch(page):
    # Observe real camera uniforms. This does not alter controls or the game clock.
    page.add_init_script("""
    Element.prototype.requestPointerLock=undefined;
    window.positions=[];
    const gpu=WebGL2RenderingContext.prototype;
    const locate=gpu.getUniformLocation, upload=gpu.uniform3fv, eyes=new WeakSet();
    gpu.getUniformLocation=function(p,k){
      const loc=locate.call(this,p,k);
      if(k==='eye' && loc)eyes.add(loc);
      return loc;
    };
    gpu.uniform3fv=function(loc,v){
      if(eyes.has(loc))positions.push([...v]);
      return upload.call(this,loc,v);
    };""")
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text) if 'GL_INVALID' in m.text else None)
    page.on('response',lambda r:errors.append((r.status,r.url)) if r.status>=400 and '/games/' in r.url else None)

def snap(page,k):
    path=args.output/(k+'.png')
    page.screenshot(path=path)
    with Image.open(path) as im:
        stats=ImageStat.Stat(im.convert('L'))
        assert stats.stddev[0]>9,(k,stats.stddev)

def walk(page):
    page.keyboard.down('Shift')
    for key,threshold,view in [
        ('w','p[1]>-40','steps'), ('w','p[1]>-14.7','court'),
        ('d','p[0]>6.85',None),('w','p[1]>.55',None),
        ('a','p[0]<.4',None), ('w','p[1]>12','threshold'),('w','p[1]>23','hall')]:
        page.keyboard.down(key)
        page.wait_for_function('()=>{const p=positions.at(-1);return '+threshold+'}',timeout=45000)
        page.keyboard.up(key)
        page.wait_for_timeout(270)
        print(view or key,page.evaluate('positions.at(-1)'),flush=True)
        if view:snap(page,view)
    page.keyboard.up('Shift')
    metrics=page.evaluate("""()=>{
      let delta=0;
      for(let i=1;i<positions.length;i++){
        const a=positions[i-1],b=positions[i];
        delta=Math.max(delta,Math.hypot(a[0]-b[0],a[1]-b[1]));
      }
      return [delta,positions.length,positions.at(-1)[2]];
    }""")
    assert .001<metrics[0]<.626 and metrics[1]>390 and abs(metrics[2]-14.48)<.05,metrics
    print('Continuity',metrics,flush=True)

with sync_playwright() as pw:
    opts={'args':['--enable-unsafe-swiftshader']}
    if args.gpu:
        opts.update(channel='chromium',args=['--enable-gpu','--use-angle=d3d11'])
    browser=pw.chromium.launch(**opts)
    for width,height,mobile,lang,theme in [(1440,900,False,'','light'),(360,800,True,'zh/','light'),
                                           (1280,720,False,'zh/','dark'),(390,844,True,'','dark')]:
        page=browser.new_page(viewport=dict(width=width,height=height),has_touch=mobile,color_scheme=theme)
        watch(page)
        page.goto(base+lang,wait_until='domcontentloaded')
        expect(page.locator('h1')).to_have_text('潮堡' if lang else 'Tidekeep')
        assert page.locator('#menu').evaluate('m=>m.scrollWidth===m.clientWidth')
        page.locator('#backdrop').evaluate('img=>img.decode()')
        snap(page,f'menu-{width}')
        if mobile:page.tap('#enter')
        else:page.keyboard.press('Enter')
        expect(page.locator('#hud')).to_be_visible(timeout=90000)
        page.wait_for_function('positions.length>0')
        snap(page,f'start-{width}')
        if mobile:
            session=page.context.new_cdp_session(page)
            for event,x,y in [('touchStart',73,520),('touchMove',73,433),('touchEnd',0,0),
                              ('touchStart',312,344),('touchMove',226,378),('touchEnd',0,0)]:
                session.send('Input.dispatchTouchEvent',{'type':event,'touchPoints':[dict(x=x,y=y)] if x else []})
                if x==73 and y==433:page.wait_for_function('positions.at(-1)[1]>-97.1')
            page.tap('#sprint')
            expect(page.locator('#sprint')).to_have_attribute('aria-pressed','true')
            page.tap('#pause')
        else:
            if args.walk and width==1440:walk(page)
            else:
                page.keyboard.down('w')
                page.wait_for_function('positions.at(-1)[1]>-96.82')
                page.keyboard.up('w')
            page.keyboard.down('j')
            page.wait_for_timeout(280)
            page.keyboard.up('j')
            page.keyboard.press('Escape')
        expect(page.locator('#menu')).to_be_visible()
        previous=page.evaluate('positions.at(-1)')
        assert previous[1]>-97.2
        if mobile:page.tap('#enter')
        else:page.keyboard.press('Enter')
        expect(page.locator('#menu')).to_be_hidden()
        assert page.evaluate('positions.at(-1).slice(0,2)')==previous[:2]
        page.click('#pause')
        page.click('.locale-control')
        expect(page).to_have_url(base+('' if lang else 'zh/'))
        page.click('#back')
        expect(page).to_have_url(args.origin.rstrip('/')+('' if lang else '/zh')+'/games/')
        expect(page.locator('a[href*="/games/tidekeep/"]').first).to_be_attached()
        page.close()
        print(width,'passed',flush=True)
    browser.close()
assert not errors,errors
