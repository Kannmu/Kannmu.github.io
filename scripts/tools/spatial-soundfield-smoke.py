"""Check that a recording is lazy-loaded, cached and decoded again offline."""

import argparse
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin", help="Origin serving the built Jekyll site")
    parser.add_argument("--channel", help="Installed Chromium channel, such as msedge")
    args = parser.parse_args()
    tool = urljoin(args.origin, "/tools/spatial-soundfield/")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=args.channel)
        context = browser.new_context(locale="en-US")
        # A visible orb alone is not evidence that the cached recording decoded.
        context.add_init_script("""(() => {
          window.decodedRecordings = [];
          const decode = BaseAudioContext.prototype.decodeAudioData;
          BaseAudioContext.prototype.decodeAudioData = function (...args) {
            const result = decode.apply(this, args);
            result.then(buffer => window.decodedRecordings.push(buffer.duration), () => {});
            return result;
          };
        })()""")
        page = context.new_page()
        errors, audio_requests = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("request", lambda req: audio_requests.append(req.url) if req.url.endswith(".opus") else None)
        page.goto(tool, wait_until="domcontentloaded")
        expect(page.get_by_role("button", name="Rain on glass", exact=True)).to_be_visible(timeout=15000)
        page.wait_for_function("!!navigator.serviceWorker.controller")
        assert not audio_requests, "Downloading recordings before Play"
        page.get_by_role("button", name="Play sound field", exact=True).click()
        page.wait_for_function("window.decodedRecordings.some(duration => duration > 1)")
        stored = page.evaluate("async () => (await Promise.all((await caches.keys()).map(async key => "
                               "(await (await caches.open(key)).keys()).map(req => req.url)))).flat()")
        assert any(url.endswith("loop-window-rain.opus") for url in stored), "Recording was not cached"

        context.set_offline(True)
        page.goto(tool + "zh/", wait_until="domcontentloaded")
        expect(page.get_by_role("heading", name="空间声场", exact=True)).to_be_visible()
        page.get_by_role("button", name="恢复你的专注声场").click()
        page.wait_for_function("window.decodedRecordings.some(duration => duration > 1)")
        rain = page.get_by_role("button", name="雨打玻璃窗", exact=True)
        page.wait_for_function("orb => Number(orb.dataset.energy) > 0", arg=rain.element_handle())
        assert not errors, errors
        print("Recording stayed off the network before Play and decoded with audible track energy offline.")
        browser.close()


if __name__ == "__main__":
    main()
