"""Exercise the published or standalone world in *headless* hardware Chrome.

Usage: set KANNMU_LOCAL_ROOT to the site local/ directory when using a task worktree.
python -B scripts/tools/kannmu-world/accept.py [--root SITE --route tools/kannmu-world/]
Screenshots are test evidence in the system temp directory, never shipped by the tool.
"""
import argparse
import json
import os
import sys
import tempfile
from pathlib import Path
from statistics import median
from PIL import Image,ImageStat
from playwright.sync_api import sync_playwright
from benchmark import LOCAL
sys.path.insert(0,str(LOCAL/'tests'))
from browser_accept import static_server,GPU_OBSERVABILITY

CAPTURE = r'''(() => {
 const write=GPUQueue.prototype.writeBuffer;
 GPUQueue.prototype.writeBuffer=function(b,o,d,...rest){if(b.label==='frame-uniform')window.frameData=Array.from(d);return write.call(this,b,o,d,...rest);};
 const replace=history.replaceState.bind(history);window.hashWrites=0;history.replaceState=(...args)=>{window.hashWrites++;return replace(...args)};
 const AC=AudioContext; window.AudioContext=class extends AC {constructor(...a){super(...a);window.audioContext=this;}};
})()'''
# Native Windows pointer lock can grab the desktop even in headless Chrome.
# Keep browser input gestures real while emulating the platform results.
POINTER_LOCK = r'''(() => {
  let locked = null;
  window.lockResults = { mode:'no-options', requests:[] };
  const change = target => { locked = target; document.dispatchEvent(new Event('pointerlockchange')); };
  Object.defineProperty(document, 'pointerLockElement', { get:() => locked });
  Object.defineProperty(document, 'exitPointerLock', { value:() => setTimeout(() => change(null),0) });
  Object.defineProperty(Element.prototype, 'requestPointerLock', { value:function(options) {
    const raw = Boolean(options?.unadjustedMovement);
    const mode = lockResults.mode;
    lockResults.requests.push([raw,navigator.userActivation.isActive]);
    if (mode==='denied') {
      setTimeout(() => document.dispatchEvent(new Event('pointerlockerror')),0);
      return Promise.reject(new DOMException('Lock denied','NotAllowedError'));
    }
    if (mode==='silent') return;
    if (raw && mode==='no-options') return Promise.reject(new DOMException('Raw unsupported','NotSupportedError'));
    setTimeout(() => change(this),0);
    if (mode!=='legacy') return Promise.resolve();
  }});
  window.setTestLock = change;
})()'''

def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--root',type=Path,default=LOCAL/'dist');p.add_argument('--route',default='');p.add_argument('--screens',action='store_true');a=p.parse_args()
 out=Path(tempfile.mkdtemp(prefix='kannmu-world-accept-'));print(out,flush=True)
 with static_server(a.root.resolve()) as (_,base),sync_playwright() as pw:
  browser=pw.chromium.launch(channel='chrome',headless=True);ctx=browser.new_context(viewport={'width':1920,'height':1080},locale='en-US');ctx.add_init_script(GPU_OBSERVABILITY);ctx.add_init_script(CAPTURE)
  ctx.add_init_script(POINTER_LOCK)
  ctx.add_init_script("sessionStorage.setItem('kannmu:detected-language','en')")
  page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));url=base+a.route
  def running():
   page.wait_for_function("(window.__worldStats?.completed>0)||!document.querySelector('#unsupported').hidden",timeout=45000)
   assert page.locator('#unsupported').is_hidden(),(page.locator('#unsupported').inner_text(),page.evaluate("(window.__browserGpuObservability?.shaderErrors||[]).map(e=>[e.label,e.message?.lineNum,e.message?.message.split('\\n')[0]])"),errors)
  def shot(name):
   if not a.screens:return
   path=out/(name+'.png');page.screenshot(path=path);im=Image.open(path).convert('RGB');assert max(ImageStat.Stat(im).stddev)>5,(name,'no scene contrast');return path
  page.goto(url,wait_until='domcontentloaded');running();assert page.locator('#start').is_visible();assert not page.evaluate('!!window.audioContext');shot('arrival')
  page.keyboard.press('Enter');page.wait_for_function("window.__worldStats?.audioReady && window.audioContext.state==='running'")
  page.wait_for_function("window.__worldStats?.cloudFade>=.99 && window.__worldStats?.surfaceDetailMs>0 && document.querySelector('#start-card').hidden");page.wait_for_timeout(750);shot('coast');
  report={'coast':page.evaluate('({...window.__worldStats})')};assert report['coast']['fftSize']==256
  intervals=page.evaluate('''() => new Promise(resolve=>{let start=performance.now(),ts=start,dt=[];function sample(t){if(t>ts)dt.push(t-ts);ts=t;if(dt.length<180)requestAnimationFrame(sample);else resolve(dt);}requestAnimationFrame(sample);})''')
  report['intervalMs']={'mean':sum(intervals)/len(intervals),'p50':median(intervals),'p95':sorted(intervals)[int(len(intervals)*.95)]};print('coast',report,flush=True)
  page.wait_for_function("document.querySelector('#app').hasAttribute('data-pointer-locked')")
  assert page.evaluate('lockResults.requests') == [[True, True], [False, True]]
  def movement(dx,dy):
   page.evaluate('([movementX,movementY])=>document.dispatchEvent(new MouseEvent("mousemove",{movementX,movementY}))',[dx,dy])
  def pose():return page.evaluate('frameData.slice(12,15)')
  def drag():
   initial=pose();page.mouse.move(350,350);page.mouse.down();page.mouse.move(490,350,steps=6);page.mouse.up()
   page.wait_for_function('prev=>Math.hypot(...frameData.slice(12,15).map((x,i)=>x-prev[i]))>.04',arg=initial)
  initial=pose();movement(310,400);page.wait_for_timeout(80);assert pose()==initial
  movement(30,-35);page.wait_for_function('v=>frameData[13]>v+.03',arg=initial[1]);report['pointerLock']='raw option fallback, trusted entry and spike filter'
  page.keyboard.press('h');panel=page.locator('#world-controls-panel');panel.wait_for();assert page.locator(':modal').count()==0
  page.wait_for_function('!document.pointerLockElement');assert page.evaluate("document.querySelector('#world-controls-panel').contains(document.activeElement)")
  before=page.evaluate('frameData.slice(0,3)');page.keyboard.down('w');page.wait_for_timeout(350);page.keyboard.up('w');after=page.evaluate('frameData.slice(0,3)');assert before!=after,(before,after)
  drag();assert panel.is_visible()
  sensitivity=page.locator('#world-sensitivity');assert float(sensitivity.get_attribute('min'))==.3 and float(sensitivity.get_attribute('max'))==2.5
  sensitivity.evaluate("el=>{el.value='1.65';el.dispatchEvent(new Event('input'))}")
  invert=page.locator('#world-invert-y');invert.evaluate("el=>{el.checked=true;el.dispatchEvent(new Event('change'))}")
  page.keyboard.press('h');panel.wait_for(state='hidden');page.wait_for_function('!!document.pointerLockElement')
  initial=pose();movement(0,20);page.wait_for_function('v=>frameData[13]>v+.045',arg=initial[1])
  page.evaluate('setTestLock(null)');page.wait_for_function("document.querySelector('#look-status').textContent.includes('Click view')")
  requests=page.evaluate('lockResults.requests.length');page.mouse.click(410,400);assert page.evaluate('lockResults.requests.length')==requests
  page.wait_for_timeout(1220);page.evaluate("lockResults.mode='denied'");page.mouse.click(410,400)
  page.wait_for_function('n=>lockResults.requests.length===n',arg=requests+1);assert not page.evaluate('!!document.pointerLockElement')
  drag()
  page.evaluate("lockResults.mode='silent'");page.mouse.click(410,400);page.wait_for_timeout(860)
  assert not page.evaluate('!!document.pointerLockElement')
  page.evaluate("setTestLock(document.querySelector('#world-canvas'))");page.wait_for_function('!document.pointerLockElement')
  page.evaluate("lockResults.mode='legacy'");page.mouse.click(410,400);page.wait_for_function('!!document.pointerLockElement');page.keyboard.press('h');panel.wait_for()
  sensitivity.evaluate("el=>{el.value='1';el.dispatchEvent(new Event('input'))}")
  invert.evaluate("el=>{el.checked=false;el.dispatchEvent(new Event('change'))}")
  page.locator('[data-action=sync]').click();assert page.locator('[data-action=sync]').get_attribute('aria-pressed')=='true'
  page.locator('label:has([name="world-flow"][value="3600"])').click();assert page.locator('[data-action=sync]').get_attribute('aria-pressed')=='false';readout=page.locator('#out-solar');clock=readout.inner_text();page.wait_for_function("t=>document.querySelector('#out-solar').textContent!==t",arg=clock)
  page.locator('label:has([name="world-flow"][value="0"])').click();page.wait_for_timeout(275);clock=readout.inner_text();page.wait_for_timeout(600);assert readout.inner_text()==clock
  page.locator('#world-solar').evaluate("el=>{el.value='12';el.dispatchEvent(new Event('input'))}")
  page.locator('[data-weather="3"]').click();page.wait_for_function('frameData[44]>.8 && frameData[45]>.75 && frameData[46]>.7');page.locator('[data-weather="1"]').click()
  page.locator('#world-quality').select_option('low');page.wait_for_function('window.__worldStats.fftSize===128');page.locator('#world-quality').select_option('auto');page.wait_for_function('window.__worldStats.fftSize===256');
  shot('drawer');
  for name in ['pool','salt','reef','ocean']:
   page.locator(f'[data-preset="{name}"]').click();page.keyboard.press('Escape');page.wait_for_timeout(1250);shot(name);page.keyboard.press('h');assert panel.is_visible()
  page.locator('[data-flash]').click();assert panel.is_visible();page.wait_for_function('frameData[55]>30');report['boltSegments']=page.evaluate('frameData[55]');page.keyboard.press('Escape');
  page.keyboard.down('q');page.wait_for_function('window.__worldStats.underwaterDepth>.35',timeout=9000);report['dive']=page.evaluate('window.__worldStats.underwaterDepth');page.mouse.move(640,750);page.mouse.down();page.mouse.move(640,240,steps=6);page.mouse.up();page.wait_for_function('frameData[13]>.8');shot('dive');page.keyboard.up('q');page.keyboard.down('e');page.wait_for_function('window.__worldStats.underwaterDepth===0',timeout=9000);page.keyboard.up('e');
  gpu=page.evaluate('window.__browserGpuObservability');assert not gpu['shaderErrors'] and not gpu['uncapturedErrors'],gpu['shaderErrors'];report['modules']=len(gpu['shaderModules']);
  page.wait_for_function('navigator.serviceWorker.controller');ctx.set_offline(True)
  for lang in ['zh/','']:
   page.goto(url+lang,wait_until='domcontentloaded');running();assert page.locator('html').get_attribute('lang')==('zh-CN' if lang else 'en')
   page.keyboard.press('Space');page.wait_for_function('window.__worldStats?.audioReady');page.keyboard.press('h');panel.wait_for();page.keyboard.press('Escape')
  ctx.set_offline(False);page.set_viewport_size({'width':360,'height':740});page.goto(url+'zh/');running();page.locator('#start').click();page.keyboard.press('h');panel.wait_for();rect=panel.bounding_box();assert rect and rect['x']>=0 and rect['x']+rect['width']<=361
  shot('mobile');assert not errors,errors;ctx.close()
  no=browser.new_context(viewport={'width':320,'height':568});no.add_init_script("Object.defineProperty(navigator,'gpu',{value:undefined});sessionStorage.setItem('kannmu:detected-language','en')");fallback=no.new_page();fallback.goto(url+'zh/');assert fallback.locator('#unsupported').is_visible() and fallback.locator('#start').is_hidden();no.close();browser.close()
  (out/'results.json').write_text(json.dumps(report,indent=2),encoding='utf8');print(json.dumps(report,indent=2));print('PASS: auto-start, entry audio, quality swap, drawer + movement, landscapes, lightning, dive/surface, offline bilingual entry, narrow + no-GPU fallback')
if __name__=='__main__':main()
