"""Measure source-module audio in Chromium's OfflineAudioContext (no build, server, GPU or pointer input)."""
import argparse
import json
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[3] / 'docs/games/strata-courts'
ORIGIN = 'http://127.0.0.1:35711'
RENDER = '''async () => {
  const rate=48000, wait=window.setTimeout.bind(window);
  let raw, soloDrop=false, drop, reverbs=[];
  Math.random=()=>.417; // Reproducible voice sequence in this isolated test page.
  // Use the real native audio nodes; only adapt the realtime clock's lifecycle
  // API to an explicitly stepped offline render and retain the drip callback.
  window.setTimeout=(fn,ms,...a)=>{if(ms>=8000 && ms<=18000){drop=fn;return -1;}return wait(fn,ms,...a);};
  window.AudioContext=class {constructor(){
    const ctx=raw=new OfflineAudioContext(2,rate*(soloDrop?5:3),rate);reverbs=[];
    return new Proxy(ctx,{get(o,k){
      if(k==='createConvolver')return ()=>{const ir=ctx.createConvolver();reverbs.push(ir);return ir;};
      if(k==='state')return 'running';if(['suspend','resume','close'].includes(k))return async()=>{};
      if(k==='createBufferSource' && soloDrop)return ()=>{const s=ctx.createBufferSource(), start=s.start.bind(s);
        s.start=(...a)=>{if(s.loop)s.disconnect();start(...a);};return s;}; // Isolate only the drip for tail measurement.
      const v=o[k];return typeof v==='function'?v.bind(o):v;
    }});
  }};
  const {Soundscape,roomMix}=await import('/soundscape.js');
  const ready=async(s,e)=>{s.enable();s.update(e);const until=performance.now()+5000;
    while(reverbs.length!==4 || !reverbs.every(ir=>ir.buffer)){if(performance.now()>until)throw Error('Procedural IR warmup timed out');await new Promise(r=>wait(r,5));}};
  const stats=(b,a,z)=>{let energy=0,peak=0,n=0;for(let ch=0;ch<b.numberOfChannels;ch++){
    const data=b.getChannelData(ch);for(let i=Math.round(a*rate);i<Math.round(z*rate);i++){
      const x=data[i];energy+=x*x;n++;peak=Math.max(peak,Math.abs(x));
    }}return {rmsDb:energy?10*Math.log10(energy/n):null,peak};};
  const beds={};for(const [name,e] of [['room',{openness:0,path:4}],['wind',{openness:1,path:24}],
    ['cistern',{openness:.2,path:.35,cistern:true,wading:true,water:{pan:.7,distance:2}}]]){
    const s=new Soundscape();await ready(s,{...e,taps:[{gain:.24,delay:.013,pan:.8}]});
    const r=raw,step=r.suspend(1.70),cut=r.suspend(1.78),restart=r.suspend(2.1),output=r.startRendering();
    await step;s.footstep(e.wading?{waterY:.42}:{},0);r.resume();await cut;s.pause();r.resume();
    await restart;s.enable();s.update(undefined);await Promise.resolve();r.resume();const b=await output;
    beds[name]={bed:stats(b,.9,1.67),step:stats(b,1.70,1.78),muted:stats(b,1.84,2),resumed:stats(b,2.11,2.95)};s.close();
  }
  // The ordinary room sends here are all zero. Any energy after the dry drop
  // ends therefore passed through its own 4.2 s convolver (not an ambient bed).
  soloDrop=true;drop=null;const s=new Soundscape(),e={openness:1,path:.35,taps:[],water:{distance:1.2,pan:.62}};
  if(roomMix(e).rooms.some(Boolean))throw Error('Tail isolation requires zero geometry sends');
  await ready(s,e);const r=raw,p=r.suspend(.3),out=r.startRendering();await p;drop();r.resume();const b=await out;
  const drip={direct:stats(b,.30,.45),late:stats(b,2.30,2.60),end:stats(b,4.12,4.32),after:stats(b,4.74,4.95)};
  s.close();return {beds,drip};
}'''


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--chromium', help='Chromium executable (default: Playwright installation)')
    options = args.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, executable_path=options.chromium or pw.chromium.executable_path)
        context = browser.new_context()
        context.add_init_script("Element.prototype.requestPointerLock=function(){throw Error('Offline sound test attempted pointer lock')}")

        def respond(route):
            url = urlparse(route.request.url)
            if f'{url.scheme}://{url.netloc}' != ORIGIN:
                route.abort()
            elif url.path == '/':
                route.fulfill(content_type='text/html', body='<title>Offline sound measurement</title>')
            else:
                asset = (ROOT / url.path.lstrip('/')).resolve()
                if asset.parent == ROOT and asset.suffix == '.js' and asset.is_file():
                    route.fulfill(content_type='text/javascript', path=asset)
                else:
                    route.abort()

        context.route('**/*', respond)
        page = context.new_page()
        page.goto(ORIGIN)
        result = page.evaluate(RENDER)
        browser.close()
    print(json.dumps(result, indent=2))
    for value in result['beds'].values():
        assert -34 <= value['bed']['rmsDb'] <= -26
        assert 0 < value['step']['peak'] < 1
        assert value['muted']['peak'] == value['resumed']['peak'] == 0
    d = result['drip']
    assert d['direct']['peak'] > d['late']['peak'] > d['end']['peak'] > 1e-8
    assert d['after']['peak'] == 0


if __name__ == '__main__':
    main()
