"""Cold Chromium network + animation + WebM integrity. Run against a local preview."""
import argparse,base64,json,subprocess,tempfile,time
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
    cdp.send('Network.enable')
    cdp.send('Performance.enable')
    urls,ledger={},{}
    cdp.on('Network.responseReceived',lambda r:urls.update({r['requestId']:r['response']['url']}))
    def finish(r):
        if r['requestId'] in urls:
            path=urls[r['requestId']].split(args.url.rstrip('/'))[-1]
            ledger[path]=ledger.get(path,0)+r['encodedDataLength']
    cdp.on('Network.loadingFinished',finish)
    # Worker network events are not all visible to a page session. CDP on the
    # browser context via Playwright reports finished requests including workers.
    sizes=[]
    def collect(r):
        if not r.url.startswith('http'):return
        s=r.sizes()
        sizes.append((r.url,s['responseBodySize']+s['responseHeadersSize']))
    page.context.on('requestfinished',collect)
    if args.cpu:page.evaluate("Object.defineProperty(navigator,'gpu',{value:null})")
    page.set_content('<button>Play</button><div id="face"></div>')
    page.evaluate('''()=>{document.querySelector('button').onclick=async()=>{
      window.begin=performance.now();const {kuro}=await import('/js/kuro/kuro.mjs');
      await kuro.mount(document.querySelector('#face'));
      window.sample='你好，我是库洛。我们一起来听一段文章。';
      window.frames=[];kuro.on('state',s=>{if(s==='speaking'&&!window.opened){window.opened=performance.now();
      function tick(now){frames.push(now);if(kuro.state==='speaking')requestAnimationFrame(tick)}requestAnimationFrame(tick)}});
      window.outcome=await kuro.say(sample);
    }}''')
    page.click('button')
    page.wait_for_function('window.opened',timeout=90000)
    peak=0
    while not page.evaluate('!!window.outcome'):
        peak=max(peak,next(v['value'] for v in cdp.send('Performance.getMetrics')['metrics'] if v['name']=='JSHeapUsedSize'))
        page.wait_for_timeout(100)
    print(page.evaluate('''()=>({renderer:kannmuKuro.renderer,first:frames[0]-begin,opened:opened-begin,fps:(frames.length-1)*1000/(frames.at(-1)-frames[0]),outcome})'''))
    print('Peak page JS heap only:',peak)
    total=0
    for url,n in sizes:
        print(n,url)
        assert url.startswith(args.url.rstrip('/')+'/')
        if not url.endswith('/poster.webp'):total+=n
    print('Total:',total)
    assert total<20000000 and any('wasm-' in url for url,n in sizes)
    video=page.evaluate('''async()=>{const blob=await kannmuKuro.film(sample);return new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(blob)})}''')
    path=args.output or Path(temp)/'probe.webm'
    path.write_bytes(base64.b64decode(video.split(',')[1]))
    pts=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v','-show_entries','frame=pts','-of','json',path]))['frames']
    assert len(pts)>50 and all(f['pts']==40*i for i,f in enumerate(pts))
    print(len(pts),'consecutive frames')
    browser.close()

