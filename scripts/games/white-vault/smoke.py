"""First-person smoke and timing run on the locally built site."""

from argparse import ArgumentParser
from pathlib import Path

from playwright.sync_api import sync_playwright

# Observe the camera used by the final pass without adding a debug API to the game.
PROBE = """
// No native capture: even a headless browser can take over a Windows cursor.
let target=null;
window.requests=[];
window.setLock=node=>{target=node;document.dispatchEvent(new Event('pointerlockchange'))};
Object.defineProperty(document,'pointerLockElement',{get:()=>target});
document.exitPointerLock=()=>queueMicrotask(()=>setLock(null));
window.fakeLock=Element.prototype.requestPointerLock=function(){
  if(arguments.length)throw Error('Unexpected raw mouse request');
  requests.push([window.event?.type, navigator.userActivation.isActive]);
  if(window.cooling)return Promise.reject(new DOMException('Too soon after Esc','SecurityError'));
  if(!window.allowLock)return Promise.reject(new DOMException('Denied','NotAllowedError'));
  queueMicrotask(()=>setLock(this));return Promise.resolve();
};
// Observe submitted cameras in world coordinates, including changes of origin.
const queue=GPUQueue.prototype, write=queue.writeBuffer, submit=queue.submit;
const create=GPUDevice.prototype.createBuffer;
let device, exposure, pending=false;
GPUDevice.prototype.createBuffer=function(spec){
  if(spec.label!=='Exposure')return create.call(this,spec);
  device=this;
  return exposure=create.call(this,{...spec,usage:spec.usage|GPUBufferUsage.COPY_SRC});
};
queue.writeBuffer=function(b,offset,d,...args){
  if(b.label==='Camera'){
    window.eye=[d[0]+d[16],d[1],d[2]+d[17]];
    window.axes=d.slice(4,7);pending=true;
  }
  return write.call(this,b,offset,d,...args);
};
queue.submit=function(commands){
  submit.call(this,commands);
  if(!pending)return;
  pending=false;
  this.onSubmittedWorkDone().then(()=>t.push(performance.now()));
  if(window.sampleExposure){
    const read=sampleExposure;window.sampleExposure=null;
    const buffer=device.createBuffer({size:4,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
    const encoder=device.createCommandEncoder();encoder.copyBufferToBuffer(exposure,0,buffer,0,4);
    submit.call(this,[encoder.finish()]);
    buffer.mapAsync(GPUMapMode.READ).then(()=>{
      read(new Float32Array(buffer.getMappedRange())[0]);buffer.destroy();
    });
  }
};
// Monitor the actual output rather than merely counting source nodes.
const connect=AudioNode.prototype.connect, start=AudioBufferSourceNode.prototype.start;
window.meter={peak:0, footsteps:0, hrtf:0, clipped:0};
AudioNode.prototype.connect=function(node){
  if(this instanceof PannerNode && this.panningModel==='HRTF')meter.hrtf++;
  if(this.context instanceof AudioContext && node===this.context.destination && !window.probe){
    const a=window.probe=this.context.createAnalyser(), samples=new Float32Array(2048);
    connect.call(this,a);
    requestAnimationFrame(function read(){
      a.getFloatTimeDomainData(samples);
      for(const v of samples) {meter.peak=Math.max(meter.peak,Math.abs(v));if(Math.abs(v)>=1) meter.clipped++;}
      requestAnimationFrame(read);
    });
  }
  return connect.apply(this,arguments);
};
AudioBufferSourceNode.prototype.start=function(){
  if(this.loop) throw Error('Unexpected looping audio');
  meter.footsteps++;
  return start.apply(this,arguments);
};
window.t=[];

"""


def check_decay(page):
    # Drive a unit impulse through just the wet path. Verify causality,
    # stable decay and a longer tail on BOTH channels, not just node counts.
    short, long = page.evaluate("""async()=>{
      const {diffuseTail}=await import('/games/shared/diffuse-tail.mjs');
      async function impulse(t){
        const rate=48000, ctx=new OfflineAudioContext(2,rate*2,rate);
        const tail=diffuseTail(ctx,[.009,.013,.017,.021,.025,.032,.039,.045],t,t*.6);
        const src=ctx.createBufferSource();
        src.buffer=ctx.createBuffer(1,100,rate);
        src.buffer.getChannelData(0)[0]=1;
        src.connect(tail.input);
        tail.output.connect(ctx.destination);
        src.start();
        const samples=await ctx.startRendering();
        tail.dispose();
        return [0,1].map(k=>{
          const a=samples.getChannelData(k);
          const power=(t,u)=>a.slice(t*rate,u*rate).reduce((s,v)=>s+v*v,0);
          return [power(0,.008),power(.008,.1),power(.3,.6),power(1.7,2)];
        });
      }
      return [await impulse(.7),await impulse(2.2)];
    }""")
    for near, far in zip(short, long):
        for before, onset, middle, end in (near, far):
            assert before == 0 and 1 > onset > middle > end >= 0
        assert far[2] > near[2] * 10


def check_shore(page):
    # Wait out footsteps and their tails. Sample both output channels during
    # a stationary listen and turn. A node count cannot detect cut-off audio.
    page.wait_for_timeout(6600)
    page.keyboard.down("l")
    result = page.evaluate("""async()=>{
      const ctx=probe.context, split=ctx.createChannelSplitter(2);
      probe.connect(split);
      const pair=[0,1].map(i=>{
        const a=ctx.createAnalyser();a.fftSize=4096;
        split.connect(a,i);return a;
      });
      const samples=new Float32Array(4096), ratios=[];
      let min=1, max=0;
      for(let i=0;i<64;i++){
        await new Promise(resolve=>setTimeout(resolve,65));
        const [l,r]=pair.map(a=>{
          a.getFloatTimeDomainData(samples);
          const power=Math.sqrt(samples.reduce((s,x)=>s+x*x,0)/samples.length);
          min=Math.min(min,power);max=Math.max(max,power);return power;
        });
        ratios.push(l/r);
      }
      probe.disconnect(split);split.disconnect();
      return {min,max,left:Math.max(...ratios),right:Math.min(...ratios)};
    }""")
    page.keyboard.up("l")
    print("Shore", result)
    assert 0.00001 < result["min"] < result["max"] < 0.25
    assert result["left"] > 1.04 and result["right"] < 0.96


def without_gpu(browser, origin):
    page = browser.new_page()
    page.add_init_script("""Element.prototype.requestPointerLock=undefined;
        Object.defineProperty(navigator,'gpu',{value:undefined});""")
    for locale in ('', 'zh/'):
        page.goto(origin.rstrip('/') + '/games/white-vault/' + locale)
        page.wait_for_selector('html.failed #access .fallback')
        assert 'WebGPU' in page.locator('.fallback').inner_text()
        assert not page.locator('#resume').is_visible()
        assert page.locator('#access nav a').first.is_visible()
    page.close()


def twin_pools(browser, args):
    # Change only the starting court and the view. Use the real walker and
    # renderer, including streaming, deep water and rapid pitch/yaw changes.
    def spawn(route):
        response = route.fetch()
        body = (response.text().replace("court(0, 3)", "court(11, -13)")
                .replace("hall.length + 6.2", "hall.length - 4")
                .replace("pitch: 0.025", "pitch: -0.42"))
        route.fulfill(response=response, body=body)

    page = browser.new_page(viewport={"width": 1920, "height": 1080})
    page.add_init_script(PROBE)
    page.route("**/games/white-vault/walk.mjs*", spawn)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda e: errors.append(e.text) if e.type == "error" else None)
    page.goto(args.origin.rstrip("/") + "/games/white-vault/")
    page.wait_for_function("window.t?.length>20 && eye[0]>770")
    if args.frames:
        page.screenshot(path=args.frames / 'twin-entry.png')
    page.evaluate('t.length=0')
    page.keyboard.down('Shift')
    page.keyboard.down('w')
    page.wait_for_function('eye[2]<-901')
    page.keyboard.down('l')
    page.wait_for_function('eye[1]<.18')
    if args.frames:
        page.screenshot(path=args.frames / 'twin-turn.png')
    page.wait_for_timeout(8200)
    print('Twin pools', page.evaluate('''()=>{
      const d=t.slice(1).map((v,i)=>v-t[i]).sort((a,b)=>a-b);
      return {size:[vault.width,vault.height],eye,frames:d.length,p50:d[d.length>>1],p95:d[Math.floor(d.length*.95)],max:d.at(-1),meter};
    }'''))
    assert not errors, errors
    assert page.evaluate('!meter.clipped && meter.footsteps>8')
    page.close()


def run(browser, mobile, args):
    width, height = (390, 844) if mobile else (1920, 1080)
    page = browser.new_page(
        viewport={"width": width, "height": height},
        device_scale_factor=3 if mobile else 1,
        is_mobile=mobile,
        has_touch=mobile,
        color_scheme="dark" if mobile else "light",
    )
    page.set_default_timeout(30000)

    # In this context only, permit requests exclusively to the JS stand-in.
    # Production navigation otherwise prohibits all webdriver capture.
    def mock_lock(route):
        response = route.fetch()
        body = response.text().replace(
            "allowed: () => nativePointerLockAllowed(win)",
            "allowed: () => canvas.requestPointerLock === window.fakeLock",
        )
        route.fulfill(response=response, body=body)

    page.route("**/games/shared/navigation.js*", mock_lock)
    page.add_init_script(PROBE)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on(
        "response",
        lambda r: errors.append(f"{r.status} {r.url}") if r.status >= 400 else None,
    )
    page.on(
        "console", lambda e: errors.append(e.text[:400]) if e.type == "error" else None
    )
    slug = "touch" if mobile else "desk"
    stops = {}

    def capture(name):
        if args.frames:
            if name in ("pause", "access"):
                page.evaluate(
                    "Promise.all(document.getAnimations().map(a=>a.finished))"
                )
            elif name != "directory":
                stops[name] = round(
                    page.evaluate(
                        "new Promise(resolve=>{window.sampleExposure=resolve})"
                    ),
                    3,
                )
            page.screenshot(path=args.frames / f"{slug}-{name}.png")

    def loaded():
        page.wait_for_function("window.t?.length>12 || document.documentElement.classList.contains('failed')")
        assert page.evaluate('window.t?.length>12'), errors
        assert not page.locator('script[src*="adsbygoogle.js"]').count()
        assert page.evaluate(
            "document.activeElement===vault && !access.open && !window.probe"
        )

    page.goto(
        args.origin.rstrip("/") + "/games/white-vault/" + ("zh/" if mobile else "")
    )
    loaded()
    print(
        slug,
        page.evaluate(
            """async()=>{const {info}=await navigator.gpu.requestAdapter();return [info.vendor,info.architecture,vault.width,vault.height,t[0]]}"""
        ),
    )
    capture("start")
    page.wait_for_timeout(240)
    page.evaluate("t.length=0")
    if mobile:
        cdp = page.context.new_cdp_session(page)

        def touch(phase, *points):
            cdp.send(
                "Input.dispatchTouchEvent",
                {
                    "type": "touch" + phase,
                    "touchPoints": [
                        {"id": i, "x": x, "y": y} for i, (x, y) in enumerate(points)
                    ],
                },
            )

        touch("Start", (90, 630), (266, 460))
        touch("Move", (90, 555), (279, 449))
        page.wait_for_function("eye[2]<217 && axes[2]>.035")
        touch("End")
        capture("two-finger")
    else:
        assert page.evaluate("getComputedStyle(vault).cursor!=='none'")
        page.keyboard.down("Shift")
        page.keyboard.down("w")
        for gate, name in [
            ("eye[2]<218 && eye[1]<.2", "pool"),
            ("eye[2]<185", "door"),
            ("eye[2]<176", "dark"),
            ("eye[2]<169", "rise"),
            ("eye[2]<153", "second-hall"),
            ("eye[2]<138.5 && eye[1]<2.4", "bridge"),
        ]:
            page.wait_for_function(gate)
            capture(name)
        page.keyboard.up("w")
        page.keyboard.down("s")
        page.wait_for_function("eye[2]>151")
        page.keyboard.up("Shift")
        page.wait_for_function("eye[2]>154")
        page.keyboard.up("s")
        page.keyboard.down("d")
        page.wait_for_function("eye[0]>15.2")
        page.keyboard.up("d")
        page.keyboard.down("w")
        page.wait_for_function("eye[1]>4.2")
        capture("stairs")
        page.wait_for_function("eye[2]<138.4 && eye[1]>7.7")
        page.keyboard.up("w")
        page.keyboard.down("a")
        page.wait_for_function("eye[0]<5.4")
        page.keyboard.up("a")
        capture("above")
        page.mouse.move(950, 560)
        page.mouse.down()
        page.mouse.move(1412, 540, steps=10)
        page.mouse.up()
        page.wait_for_function("axes[2]>.8")
        assert page.evaluate("requests.length===1 && requests[0].join()==='pointerdown,true' && !document.pointerLockElement")
        assert page.evaluate("getComputedStyle(vault).cursor!=='none'")
        capture("turn")
        if args.frames:
            print("Exposure", stops)
            assert stops['pool'] + 0.25 < stops['rise'] <= 1.68
    print(
        slug,
        page.evaluate(
            """()=>{const d=t.slice(1).map((v,i)=>v-t[i]).sort((a,b)=>a-b);return {eye,meter,frames:d.length,p50:d[d.length>>1],p95:d[Math.floor(d.length*.95)],max:d.at(-1)}}"""
        ),
    )
    assert page.evaluate(
        "meter.footsteps>3 && meter.hrtf>meter.footsteps && meter.peak>.001 && !meter.clipped"
    )
    if mobile:
        check_shore(page)
    assert not errors, errors
    if mobile:
        touch("Start", (70, 450), (185, 450), (290, 450))
        touch("End")
    else:
        page.keyboard.press("Escape")
    page.wait_for_function('access.open && probe.context.state==="suspended"')
    assert page.evaluate(
        'document.activeElement.id==="resume" && access.scrollWidth===access.clientWidth'
    )
    capture("pause")
    page.locator("#sound").click()
    assert page.locator("#sound").get_attribute("aria-checked") == "false"
    page.locator("#volume").press("ArrowLeft")
    assert page.locator("#sound").get_attribute("aria-checked") == "true"
    page.locator("#resume").focus()
    page.wait_for_timeout(200)
    frozen = page.evaluate("eye")
    page.keyboard.down("s")
    page.wait_for_timeout(220)
    page.keyboard.up("s")
    assert frozen == page.evaluate("eye")
    if mobile:
        page.locator("#resume").tap()
    else:
        page.evaluate('allowLock=true')
        page.locator("#resume").click()
        page.wait_for_function("document.pointerLockElement===vault")
        assert page.evaluate("requests.at(-1).join()==='click,true'")
        page.evaluate("setLock(null)")  # user release while locked
        page.wait_for_function("access.open")
        page.evaluate('cooling=true')
        page.locator('#resume').click()
        assert page.evaluate('!document.pointerLockElement && !access.open')
        page.evaluate('cooling=false')
        page.wait_for_function('document.pointerLockElement===vault', timeout=3000)
        page.evaluate('setLock(null)')
        page.wait_for_function('access.open')
        # A second pause cancels the pending retry, even if the player
        # returns to keyboard movement while activation is still valid.
        page.evaluate('cooling=true')
        page.locator('#resume').click()
        page.keyboard.press('Escape')
        page.wait_for_function('access.open')
        page.evaluate('cooling=false')
        page.keyboard.press('Escape')
        attempts = page.evaluate('requests.length')
        page.wait_for_timeout(1450)
        assert page.evaluate('!document.pointerLockElement && !access.open && requests.length') == attempts
        page.keyboard.press('Escape')
        page.wait_for_function('access.open')
        page.keyboard.press("Enter")
        page.evaluate("setLock(null)")
        page.wait_for_function("access.open")
        page.keyboard.press("Escape")
        page.wait_for_function("!access.open")
        page.mouse.move(700, 500)
        page.mouse.down()
        assert page.evaluate("requests.at(-1).join()==='pointerdown,true'")
        page.mouse.move(704, 501)
        page.mouse.up()
        page.wait_for_function("document.pointerLockElement===vault")
        previous = page.evaluate("axes[2]")
        page.mouse.move(860, 501, steps=6)
        page.wait_for_function("v=>Math.abs(axes[2]-v)>.02", arg=previous)
    page.wait_for_function('!access.open && probe.context.state==="running"')
    page.keyboard.down("s")
    page.wait_for_function("p=>eye.some((v,i)=>Math.abs(v-p[i])>.05)", arg=frozen)
    page.keyboard.up("s")
    page.keyboard.press("Tab")
    assert page.evaluate("access.contains(document.activeElement)")
    capture("access")
    page.locator("#access nav a").first.focus()
    page.keyboard.press("Tab")
    page.keyboard.press("Enter")
    page.wait_for_url("**/games/white-vault/" + ("" if mobile else "zh/"))
    loaded()
    page.keyboard.press("Tab")
    check_decay(page)
    page.locator("#access nav a").first.focus()
    # The catalog (not the game) requests a third-party ad. Keep the local
    # navigation check independent of that network, after both no-ads checks.
    page.route(
        "https://pagead2.googlesyndication.com/**", lambda r: r.fulfill(status=204)
    )
    page.keyboard.press("Enter")
    page.wait_for_url("**/games/" if mobile else "**/zh/games/")
    card = page.locator('a[href*="/games/white-vault/"]').first
    card.scroll_into_view_if_needed()
    page.wait_for_timeout(400)
    capture("directory")
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    cli = ArgumentParser()
    cli.add_argument("origin")
    cli.add_argument("--frames", type=Path)
    cli.add_argument("--pools", action="store_true", help="Run only the twin-pool stress route")
    args = cli.parse_args()
    if args.frames:
        args.frames.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(
            channel="chromium", args=["--enable-gpu", "--ignore-gpu-blocklist"]
        )
        if args.pools:
            twin_pools(browser, args)
        else:
            without_gpu(browser, args.origin)
            for mobile in (False, True):
                run(browser, mobile, args)
        browser.close()
