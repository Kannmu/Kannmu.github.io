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
window.t=[];
requestAnimationFrame(function frame(now){if(window.eye) t.push(now);requestAnimationFrame(frame)});
"""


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

    def capture(name):
        if args.frames:
            page.screenshot(path=args.frames / f"{slug}-{name}.png")

    def loaded():
        page.wait_for_function("window.t.length>12")
        assert not page.locator('script[src*="adsbygoogle.js"]').count()
        assert page.evaluate(
            "document.activeElement===vault && getComputedStyle(access).clipPath!=='none'"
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
            ("eye[2]<-26.85", "bend"),
        ]:
            page.wait_for_function(gate)
            capture(name)
        page.keyboard.up("w")
        page.keyboard.down("a")
        page.wait_for_function("eye[0]<-4.5")
        page.keyboard.up("a")
        page.keyboard.down("w")
        page.wait_for_function("eye[2]>29")
        page.wait_for_function("eye[2]<28.65")
        page.keyboard.up("w")
        page.keyboard.up("Shift")
        capture("threshold")
        page.mouse.move(950, 560)
        page.mouse.down()
        page.mouse.move(1412, 540, steps=10)
        page.mouse.up()
        page.wait_for_function("axes[2]>.8")
        capture("new")
        page.keyboard.down("Shift")
        page.keyboard.down("w")
        page.wait_for_function("eye[0]>5.3")
        page.keyboard.up("w")
        page.keyboard.up("Shift")
        capture("second-door")
        page.mouse.move(1412, 540)
        page.mouse.down()
        page.mouse.move(950, 535, steps=10)
        page.mouse.up()
        page.keyboard.down("Shift")
        page.keyboard.down("w")
        page.wait_for_function("eye[2]<13.8")
        page.keyboard.up("w")
        page.keyboard.up("Shift")
        capture("second-hall")
    print(
        slug,
        page.evaluate(
            """()=>{const d=t.slice(1).map((v,i)=>v-t[i]).sort((a,b)=>a-b);return {eye,frames:d.length,p50:d[d.length>>1],p95:d[Math.floor(d.length*.95)],max:d.at(-1)}}"""
        ),
    )
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    frozen = page.evaluate("eye")
    page.keyboard.down("s")
    page.wait_for_timeout(220)
    page.keyboard.up("s")
    assert frozen == page.evaluate("eye")
    page.keyboard.press("Enter")
    page.keyboard.down("s")
    page.wait_for_function("p=>eye.some((v,i)=>Math.abs(v-p[i])>.05)", arg=frozen)
    page.keyboard.up("s")
    page.keyboard.press("Tab")
    assert page.evaluate("access.contains(document.activeElement)")
    capture("access")
    page.keyboard.press("Tab")
    page.keyboard.press("Enter")
    page.wait_for_url("**/games/white-vault/" + ("" if mobile else "zh/"))
    loaded()
    page.keyboard.press("Tab")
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
