"""Play on a served build with Chromium. Usage: python smoke.py http://127.0.0.1:4321"""
import json
import sys
from playwright.sync_api import sync_playwright


def saved(page):
    return json.loads(page.evaluate("localStorage.getItem('kannmu-games:understill:walk')"))


def check(browser, base, mobile):
    page = browser.new_page(viewport={"width": 420 if mobile else 1280, "height": 780},
                            has_touch=mobile, is_mobile=mobile)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    # Listen in parallel to the final bus, without changing its signal.
    page.add_init_script("""
        const connect = AudioNode.prototype.connect;
        window.peak = 0;
        AudioNode.prototype.connect = function(dst, ...args) {
          if (dst === this.context.destination) {
            const monitor = this.context.createAnalyser();
            connect.call(this, monitor);
            const samples = new Float32Array(monitor.fftSize);
            setInterval(() => {
              monitor.getFloatTimeDomainData(samples);
              peak = Math.max(peak, ...samples);
            }, 40);
          }
          return connect.call(this, dst, ...args);
        };
    """)
    url = base.rstrip("/") + "/games/understill/" + ("zh/" if mobile else "")
    page.goto(url, wait_until="domcontentloaded")
    page.wait_for_selector("#understill.ready", timeout=25000)
    assert page.locator("body :visible:not(main, canvas)").count() == 0
    if mobile:
        for _ in range(2):
            page.touchscreen.tap(345, 479)
            page.wait_for_timeout(100)
        page.wait_for_timeout(390)
        assert page.evaluate("window.peak") > .03
        cdp = page.context.new_cdp_session(page)
        def touch(event, points):
            cdp.send("Input.dispatchTouchEvent", {"type": event, "touchPoints": [
                {"id": i, "x": x, "y": y} for i, (x, y) in enumerate(points)
            ]})
        touch("touchStart", [(88, 500)])
        touch("touchMove", [(88, 425)])
        page.wait_for_timeout(1450)
        touch("touchEnd", [])
        touch("touchStart", [(362, 480)])
        touch("touchMove", [(259, 458)])
        touch("touchEnd", [])
        page.wait_for_timeout(220)
        page.keyboard.press("Escape")
        state = saved(page)
        assert state["pos"][2] < 11 and state["yaw"] < -.2, state
    else:
        page.mouse.click(622, 300)
        page.keyboard.press("Space")
        page.wait_for_timeout(800)
        assert page.evaluate("window.peak") > .03
        page.keyboard.down("w")
        page.wait_for_timeout(2600)
        page.keyboard.up("w")
        page.keyboard.press("Escape")
        state = saved(page)
        assert state["pos"][2] < 8 and state["pos"][1] == 0, state
    peak = page.evaluate("window.peak")
    assert .001 < peak < 1, peak
    assert page.evaluate("document.querySelector('canvas').getContext('webgl2').getError()") == 0
    page.reload(wait_until="domcontentloaded")
    page.wait_for_selector("#understill.ready", timeout=25000)
    assert saved(page) == state
    if not mobile:
        # Begin in one half of a fold. A single forward crossing must put
        # the player in the exact reverse passage of the northern neighbour.
        page.evaluate("""localStorage.setItem('kannmu-games:understill:walk',
          JSON.stringify({address:[0,0,0],pos:[-4.81,.9,-20.9],yaw:Math.PI*.5,pitch:0}))""")
        page.reload(wait_until="domcontentloaded")
        page.wait_for_selector("#understill.ready", timeout=25000)
        page.keyboard.down("w")
        page.wait_for_timeout(3200)
        page.keyboard.up("w")
        page.keyboard.press("Escape")
        assert saved(page)["address"] == [0, -1, 0], saved(page)
    assert not errors, errors
    print("Passed", url, "peak", round(peak, 3), "position", state["pos"])
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--enable-gpu"])
        for mobile in (False, True):
            check(browser, sys.argv[1], mobile)
        browser.close()
