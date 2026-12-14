"""First-person smoke and timing run on the locally built site."""

from argparse import ArgumentParser
from pathlib import Path

from playwright.sync_api import sync_playwright

# Observe the camera used by the final pass without adding a debug API to the game.
PROBE = """
Element.prototype.requestPointerLock=undefined;
const p=WebGL2RenderingContext.prototype, u=p.uniform3f, m=p.uniformMatrix3fv;
p.uniform3f=function(loc,x,y,z){window.eye=[x,y,z];return u.apply(this,arguments)};
p.uniformMatrix3fv=function(loc,transpose,data){window.axes=data;return m.apply(this,arguments)};
// Read the actual one-pixel exposure target only on requested snapshots.
const viewport=p.viewport, draw=p.drawArrays;
p.viewport=function(x,y,w,h){this.onePixel=w===1&&h===1;return viewport.apply(this,arguments)};
p.drawArrays=function(){
  const result=draw.apply(this,arguments);
  if(this.onePixel && window.sampleExposure){
    const b=new Uint8Array(4);
    this.readPixels(0,0,1,1,this.RGBA,this.UNSIGNED_BYTE,b);
    sampleExposure(4*(b[0]+b[1]/255)/255);
    window.sampleExposure=null;
  }
  return result;
};
// Monitor the actual output rather than merely counting source nodes.
const connect=AudioNode.prototype.connect, start=AudioBufferSourceNode.prototype.start;
window.meter={peak:0, footsteps:0, laps:0, clipped:0};
AudioNode.prototype.connect=function(node){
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
  meter[this.buffer.duration>.7?'laps':'footsteps']++;
  return start.apply(this,arguments);
};
window.t=[];
requestAnimationFrame(function frame(now){if(window.eye) t.push(now);requestAnimationFrame(frame)});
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


def run(browser, mobile, args):
    width, height = (390, 844) if mobile else (1920, 1080)
    page = browser.new_page(
        viewport={"width": width, "height": height},
        device_scale_factor=3 if mobile else 1,
        is_mobile=mobile,
        has_touch=mobile,
        color_scheme="dark" if mobile else "light",
    )
    page.set_default_timeout(13000)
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
        page.wait_for_function("window.t.length>12")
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
            """()=>{const g=vault.getContext('webgl2');return [g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),vault.width,vault.height,t[0]]}"""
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
        page.wait_for_function("eye[2]<14.7 && axes[2]>.035")
        touch("End")
        capture("two-finger")
    else:
        page.keyboard.down("Shift")
        page.keyboard.down("w")
        for gate, name in [
            ("eye[2]<14.8", "pool"),
            ("eye[2]<-3", "bridge"),
            ("eye[2]<-24.25", "well"),
            ("eye[2]<-30.5", "threshold"),
            ("eye[2]>29", "across"),
            ("eye[2]<19.4", "second-door"),
        ]:
            page.wait_for_function(gate)
            capture(name)
        page.keyboard.up("w")
        page.keyboard.down("d")
        page.wait_for_function("eye[0]>2.5")
        page.keyboard.up("d")
        page.keyboard.down("w")
        page.wait_for_function("eye[2]<12.9")
        page.keyboard.up("w")
        page.keyboard.up("Shift")
        capture("second-hall")
        page.mouse.move(950, 560)
        page.mouse.down()
        page.mouse.move(1412, 540, steps=10)
        page.mouse.up()
        page.wait_for_function("axes[2]>.8")
        capture("turn")
        if args.frames:
            print("Exposure", stops)
            assert max(stops.values()) - min(stops.values()) > 0.25
    print(
        slug,
        page.evaluate(
            """()=>{const d=t.slice(1).map((v,i)=>v-t[i]).sort((a,b)=>a-b);return {eye,meter,frames:d.length,p50:d[d.length>>1],p95:d[Math.floor(d.length*.95)],max:d.at(-1)}}"""
        ),
    )
    assert page.evaluate(
        "meter.footsteps>3 && meter.laps>0 && meter.peak>.001 && !meter.clipped"
    )
    assert page.evaluate("vault.getContext('webgl2').getError()===0")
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
        page.keyboard.press("Enter")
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
    args = cli.parse_args()
    if args.frames:
        args.frames.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(
            channel="chromium", args=["--enable-gpu", "--ignore-gpu-blocklist"]
        )
        for mobile in (False, True):
            run(browser, mobile, args)
        browser.close()
