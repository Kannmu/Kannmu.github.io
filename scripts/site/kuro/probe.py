"""Cold Chromium network + animation + WebM integrity. Run against a local preview."""
import argparse,base64,json,subprocess,tempfile
import psutil
from pathlib import Path
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('url')
parser.add_argument('--channel')
parser.add_argument('--cpu',action='store_true')
parser.add_argument('--headed',action='store_true')
parser.add_argument('--output',type=Path)
args=parser.parse_args()
with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
    browser=pw.chromium.launch(channel=args.channel,headless=not args.headed)
    page=browser.new_page()
    page.goto(args.url.rstrip('/')+'/js/kuro/NOTICE.txt')
    cdp=page.context.new_cdp_session(page)
    cdp.send('Performance.enable')
    system=browser.new_browser_cdp_session()
    def working_set():
        # Whole fresh browser including GPU + worker processes, not page JS alone.
        total=0
        for process in system.send('SystemInfo.getProcessInfo')['processInfo']:
            try: total+=psutil.Process(process['id']).memory_info().rss
            except (psutil.NoSuchProcess,psutil.AccessDenied): pass
        return total
    baseline=working_set()
    # The page's CDP session alone would miss worker requests.
    sizes=[]
    def collect(r):
        if not r.url.startswith('http'):return
        s=r.sizes()
        # Dedicated worker entry responses sometimes report headers only.
        body=s['responseBodySize']
        if not body and r.url.endswith('/worker.mjs'):
            body=int(r.response().headers['content-length'])
        sizes.append((r.url,body+s['responseHeadersSize']))
    page.context.on('requestfinished',collect)
    if args.cpu:page.evaluate("Object.defineProperty(navigator,'gpu',{value:null})")
    page.set_content('<button>Play</button><div id="face"></div>')
    page.evaluate('''()=>{document.querySelector('button').onclick=async()=>{
      window.begin=performance.now();const {kuro}=await import('/js/kuro/kuro.mjs');
      await kuro.mount(document.querySelector('#face'));
      window.sample='你好，我是 Kuro。我们一起来听一段文章。';
      window.frames=[];kuro.on('state',s=>{if(s==='speaking'&&!window.opened){window.opened=performance.now();
      function tick(now){frames.push(performance.now());if(kuro.state==='speaking')requestAnimationFrame(tick)}requestAnimationFrame(tick)}});
      window.outcome=await kuro.say(sample);
    }}''')
    page.click('button')
    peak=rss=0
    page.wait_for_function('window.begin')
    while not page.evaluate('!!window.outcome'):
        rss=max(rss,working_set())
        peak=max(peak,next(v['value'] for v in cdp.send('Performance.getMetrics')['metrics'] if v['name']=='JSHeapUsedSize'))
        page.wait_for_timeout(100)
    assert page.evaluate("outcome.status==='completed' && kannmuKuro.renderer!=='poster'")
    print('Browser RSS (shared pages may overlap):',baseline,'peak:',rss)
    print(page.evaluate('''()=>({renderer:kannmuKuro.renderer,first:frames[0]-begin,opened:opened-begin,fps:(frames.length-1)*1000/(frames.at(-1)-frames[0]),outcome})'''))
    print('Peak page JS heap only:',peak)
    total=0
    for url,n in sizes:
        print(n,url)
        assert url.startswith(args.url.rstrip('/')+'/')
        total+=n
    print('Total:',total)
    assert total<20000000 and any('wasm-' in url for url,n in sizes)
    video=page.evaluate('''async()=>{const blob=await kannmuKuro.film(sample);return new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(blob)})}''')
    path=args.output or Path(temp)/'probe.webm'
    path.write_bytes(base64.b64decode(video.split(',')[1]))
    pts=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v','-show_entries','frame=pts','-of','json',path]))['frames']
    assert len(pts)>50 and all(f['pts']==40*i for i,f in enumerate(pts))
    print(len(pts),'consecutive frames')
    browser.close()

