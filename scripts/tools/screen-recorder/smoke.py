#!/usr/bin/env python3
"""Run against a built site: python -B scripts/tools/screen-recorder/smoke.py ORIGIN.

Install Python Playwright and its Chromium (``python -m playwright install chromium``).
For the headless, real browser-tab capture and optional reproducible cover (requires Pillow):
    python -B scripts/tools/screen-recorder/smoke.py ORIGIN --mode native --cover-output TEMP_FILE.webp
The picker selects only a unique-title benign local QA tab in an isolated browser. No
preview server is started here. See scripts/site/preview/README.md to create one.
"""

import argparse
import hashlib
from io import BytesIO
import ipaddress
import math
from pathlib import Path
import re
import tempfile
from urllib.parse import urlsplit
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright


ROUTE = "/tools/screen-recorder/"
WORKTREE = Path(__file__).resolve().parents[3]
FIXTURE = Path(__file__).with_name("fixture.js").resolve()
WEBM = b"\x1a\x45\xdf\xa3"
COVER_SIZE = (960, 540)
COVER_MAX_BYTES = 110 * 1024


def preview_origin(value):
    parts = urlsplit(value)
    try:
        loopback = parts.hostname == "localhost" or ipaddress.ip_address(parts.hostname).is_loopback
        _ = parts.port
    except ValueError:
        loopback = False
    if not (loopback and parts.scheme in {"http", "https"} and parts.netloc
            and not (parts.username or parts.password or parts.query or parts.fragment)
            and parts.path in {"", "/"}):
        raise argparse.ArgumentTypeError("expected a loopback HTTP(S) preview origin with no path")
    return value.rstrip("/")


def cover_path(value):
    path = Path(value).resolve()
    temp = Path(tempfile.gettempdir()).resolve()
    if path.suffix.lower() != ".webp" or not path.is_relative_to(temp) or path.is_relative_to(WORKTREE):
        raise argparse.ArgumentTypeError(f"cover output must be a .webp file under {temp}, outside the worktree")
    return path


def browser_context(browser, base, *, mobile=False, synthetic=False):
    context = browser.new_context(
        viewport={"width": 360 if mobile else 1280, "height": 800 if mobile else 960},
        color_scheme="dark" if mobile else "light", device_scale_factor=1,
        is_mobile=mobile, has_touch=mobile, accept_downloads=True, service_workers="block",
        reduced_motion="reduce",
    )
    expected = urlsplit(base)[:2]

    def loopback_only(route):
        url = urlsplit(route.request.url)
        if url[:2] == expected or url.scheme in {"blob", "data"}:
            route.continue_()
        else:
            route.abort()

    context.route("**/*", loopback_only)
    if synthetic:
        context.add_init_script(path=FIXTURE)
    return context


def tab_to(page, locator):
    for _ in range(45):
        if locator.evaluate("node => node === document.activeElement"):
            assert locator.evaluate("node => node.matches(':focus-visible')"), "No keyboard focus-visible state"
            return
        page.keyboard.press("Tab")
    raise AssertionError(f"Not reachable by Tab: {locator}")


class Recorder:
    def __init__(self, page, base, lang="en"):
        self.page = page
        self.errors = []
        page.on("pageerror", lambda error: self.errors.append(str(error)))
        page.set_default_timeout(10000)
        path = ROUTE if lang == "en" else ROUTE + "zh/"
        response = page.goto(base + path, wait_until="domcontentloaded")
        assert response and response.ok and urlsplit(page.url).path == path, page.url
        self.state("idle")
        expect(self.loc("start")).to_be_enabled()
        expect(page.locator("html")).to_have_attribute("lang", lang)

    def loc(self, name):
        return self.page.locator(f"#sr-{name}")

    def state(self, name, timeout=10000):
        expect(self.page.locator("#tool-app")).to_have_attribute("data-state", name, timeout=timeout)

    def set_options(self, **options):
        summary = self.loc("settings").locator("summary")
        if self.loc("settings").get_attribute("open") is None:
            summary.click()
        for name, value in options.items():
            self.loc(name).select_option(str(value))
        summary.click()

    def qa(self, expression, arg=None):
        return self.page.evaluate(f"arg => window.__recorderQA.{expression}", arg)

    def click_start(self, keyboard=False):
        if keyboard:
            tab_to(self.page, self.loc("start"))
            self.page.keyboard.press("Enter")
        else:
            self.loc("start").click()

    def start(self, keyboard=False):
        self.click_start(keyboard)
        if self.loc("replace").is_visible():
            self.loc("replace-go").click()
        self.state("recording")

    def wait_tick(self):
        initial = self.loc("timer").inner_text()
        self.page.wait_for_function("time => document.querySelector('#sr-timer').innerText !== time", arg=initial)

    def stop(self, keyboard=False):
        if keyboard:
            tab_to(self.page, self.loc("stop"))
            self.page.keyboard.press("Enter")
        else:
            self.loc("stop").click()
        return self.result()

    def result(self):
        self.state("ready")
        expect(self.loc("result")).to_be_visible()
        expect(self.loc("download")).to_be_enabled()
        self.page.wait_for_function("""() => {
          const video = document.querySelector('#sr-video');
          return video.currentSrc.startsWith('blob:') && !video.srcObject &&
            Number.isFinite(video.duration) && video.duration > 0 && video.videoWidth > 0;
        }""")
        attrs = self.loc("video").evaluate("""video => ({
          url: video.currentSrc, duration: video.duration, width: video.videoWidth,
          height: video.videoHeight, controls: video.controls
        })""")
        assert attrs["controls"], "Result has no native playback/seek controls"
        return attrs

    def assert_play_and_seek(self, duration):
        self.loc("video").evaluate("video => { video.muted = true; return video.play(); }")
        self.page.wait_for_function("document.querySelector('#sr-video').currentTime >= 0.18")
        target = duration * 0.64
        self.loc("video").evaluate("(video, seek) => { video.pause(); video.currentTime = seek; }", target)
        self.page.wait_for_function("""seek => {
          const video = document.querySelector('#sr-video');
          return video.readyState >= 2 && !video.seeking && Math.abs(video.currentTime - seek) < 0.12;
        }""", arg=target)

    def blob(self):
        return self.loc("video").evaluate("""async video => {
          const response = await fetch(video.currentSrc);
          const data = await response.arrayBuffer();
          const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
          return { size: data.byteLength, mime: response.headers.get('Content-Type'),
            sha256: Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('') };
        }""")

    def assert_download(self, *, keyboard=False):
        expected = self.blob()
        with self.page.expect_download() as downloaded:
            if keyboard:
                tab_to(self.page, self.loc("download"))
                self.page.keyboard.press("Enter")
            else:
                self.loc("download").click()
        download = downloaded.value
        assert download.failure() is None, download.failure()
        content = download.path().read_bytes()
        ext = ".webm" if "webm" in expected["mime"] else ".mp4"
        assert download.suggested_filename.endswith(ext), (download.suggested_filename, expected)
        assert content.startswith(WEBM) if ext == ".webm" else content[4:8] == b"ftyp"
        assert len(content) == expected["size"] > 4096, (len(content), expected)
        assert hashlib.sha256(content).hexdigest() == expected["sha256"], "Download is not the complete result Blob"
        return expected

    def check_cleanup(self):
        self.page.wait_for_function("window.__recorderQA.sourceStates().every(state => state === 'ended')")

    def assert_scene_frame(self):
        result = self.loc("video").evaluate("""video => {
          const canvas = document.createElement('canvas');
          canvas.width = 320; canvas.height = 180;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(video, 0, 0, 320, 180);
          const bytes = ctx.getImageData(0, 0, 320, 180).data;
          let teal = 0, violet = 0;
          for (let i = 0; i < bytes.length; i += 4) {
            const [r, g, b] = [bytes[i], bytes[i + 1], bytes[i + 2]];
            if (r < 155 && g > 170 && b > 155 && g > r + 55) teal++;
            if (r > 120 && g > 95 && b > 185 && b > g + 55 && Math.abs(r - g) < 45) violet++;
          }
          return { teal, violet };
        }""")
        assert min(result.values()) > 120, f"Decoded frame is not the harmless signal dashboard: {result}"


def primary_flow(recorder):
    r = recorder
    r.set_options(surface="browser", resolution="720", fps=24, quality="high", format="webm")
    expect(r.loc("pause")).to_be_hidden()
    expect(r.loc("stop")).to_be_hidden()
    mic_count = len(r.qa("calls.microphone"))
    r.start(keyboard=True)
    assert r.loc("video").evaluate("video => !video.srcObject && !video.currentSrc"), "Live preview default is not off"
    recording_since = r.page.evaluate("performance.now()")
    r.wait_tick()
    tab_to(r.page, r.loc("pause"))
    r.page.keyboard.press("Space")
    r.state("paused")
    first_segment_ms = r.page.evaluate("performance.now()") - recording_since
    paused_time = r.loc("timer").inner_text()
    r.page.wait_for_timeout(1300)  # Deliberately keep paused for a full timer tick.
    expect(r.loc("timer")).to_have_text(paused_time)
    tab_to(r.page, r.loc("pause"))
    r.page.keyboard.press("Space")
    r.state("recording")
    resumed_at = r.page.evaluate("performance.now()")
    r.wait_tick()
    active_seconds = (first_segment_ms + r.page.evaluate("performance.now()") - resumed_at) / 1000
    result = r.stop(keyboard=True)
    assert 1.0 < result["duration"] < 4.5 and abs(result["duration"] - active_seconds) < 0.6, (result, active_seconds)
    expect(r.loc("meta")).to_contain_text("WEBM")
    r.assert_play_and_seek(result["duration"])
    r.assert_scene_frame()
    downloaded = r.assert_download(keyboard=True)
    r.check_cleanup()
    calls = r.qa("calls")
    assert calls["display"][-1] == {
        "video": {"frameRate": {"ideal": 24}, "displaySurface": "browser"},
        "audio": False, "selfBrowserSurface": "exclude", "surfaceSwitching": "exclude",
        "systemAudio": "exclude", "windowAudio": "exclude",
    }, calls
    assert len(calls["microphone"]) == mic_count, calls
    assert calls["videoConstraints"], "Explicit size/FPS were not applied to the chosen track"
    constraints = calls["videoConstraints"][-1]
    assert constraints["frameRate"] == {"ideal": 24, "max": 24}, constraints
    assert all(0 < constraints[key]["max"] <= maximum for key, maximum in [("width", 1280), ("height", 720)]), constraints
    clip = calls["recordings"][0]
    assert clip["tracks"] == ["video"] and clip["events"] == ["start", "pause", "resume", "stop"], clip
    assert 4096 < sum(clip["chunks"]) <= downloaded["size"], (clip, downloaded)
    print(f"Keyboard pause/resume, seek and complete download: {result['duration']:.2f}s, {downloaded['size']} bytes")
    return downloaded


def failed_capture(r, *, error, state, hold=False):
    r.qa("options.displayError = arg", error)
    r.qa("options.holdDisplay = arg", hold)
    old_count = len(r.qa("calls.recordings"))
    r.click_start()
    if r.loc("replace").is_visible():
        r.loc("replace-go").click()
    if hold:
        r.state("choosing")
        expect(r.loc("start")).to_be_hidden()
        r.qa("releaseDisplay()")
    r.state(state)
    warning = "Nothing was shared" if error == "NotAllowedError" else "couldn’t read that source"
    expect(r.page.locator("#tool-status")).to_contain_text(warning)
    assert len(r.qa("calls.recordings")) == old_count, "A failed picker created a recording"
    r.qa("options.displayError = ''")
    r.qa("options.holdDisplay = false")


def audio_tones(r):
    # Inspect the user-playable file, not just the input or mixer track list.
    return r.loc("video").evaluate("""async video => {
      const samples = 8192, rate = 48000;
      const offline = new OfflineAudioContext(1, samples, rate);
      const data = await fetch(video.currentSrc).then(response => response.arrayBuffer());
      const decoded = await offline.decodeAudioData(data);
      const wave = decoded.getChannelData(0);
      const start = Math.max(0, Math.floor((wave.length - samples) / 2));
      function strength(frequency) {
        let real = 0, imag = 0;
        for (let i = 0; i < samples; i++) {
          const angle = 2 * Math.PI * frequency * i / rate;
          const value = (wave[start + i] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / samples));
          real += value * Math.cos(angle);
          imag += value * Math.sin(angle);
        }
        return 4 * Math.hypot(real, imag) / samples;
      }
      return { mic: strength(523.25), shared: strength(880) };
    }""")


def audio_matrix(r):
    r.set_options(surface="any", resolution="source", fps=30, quality="balanced")
    for label, mic, shared, offered, source_end, mic_denied in [
        ("shared only", False, True, True, False, False),
        ("mic only", True, False, True, False, False),
        ("mic and shared", True, True, True, True, False),
        ("shared requested but not supplied", False, True, False, False, False),
        ("mic permission denied with shared audio", True, True, True, False, True),
    ]:
        r.loc("mic").set_checked(mic)
        r.loc("system").set_checked(shared)
        r.qa("options.systemProvided = arg", offered)
        r.qa("options.microphoneError = arg", "NotAllowedError" if mic_denied else "")
        if label == "mic only":
            summary = r.loc("settings").locator("summary")
            summary.click()
            r.loc("device").select_option("qa-mic")
            summary.click()
        mic_count = len(r.qa("calls.microphone"))
        r.start()
        r.wait_tick()
        if source_end:
            r.qa("endDisplay()")
            r.result()
        else:
            r.stop()
        r.check_cleanup()
        calls = r.qa("calls")
        display = calls["display"][-1]
        assert display["audio"] is shared and "displaySurface" not in display["video"], display
        assert display["systemAudio"] == ("include" if shared else "exclude"), display
        assert display["windowAudio"] == ("window" if shared else "exclude"), display
        assert len(calls["microphone"]) == mic_count + int(mic), calls["microphone"]
        if mic:
            audio = {"echoCancellation": True, "noiseSuppression": True, "deviceId": {"exact": "qa-mic"}}
            assert calls["microphone"][-1] == {"video": False, "audio": audio}, calls["microphone"]
        status = r.page.locator("#tool-status")
        if source_end:
            expect(status).to_contain_text("Sharing stopped")
        if shared and not offered:
            expect(status).to_contain_text("No shared audio was provided")
        if mic_denied:
            expect(status).to_contain_text("The microphone was not available")
        tracks = calls["recordings"][-1]["tracks"]
        expect_audio = (mic and not mic_denied) or (shared and offered)
        assert sorted(tracks) == (["audio", "video"] if expect_audio else ["video"]), (label, tracks)
        if expect_audio:
            tones = audio_tones(r)
            for tone, present in [("mic", mic and not mic_denied), ("shared", shared and offered)]:
                amplitude = tones[tone]
                assert math.isfinite(amplitude) and (amplitude > 0.025 if present else amplitude < 0.012), (label, tones)
            print(f"Audio {label}: decoded mic={tones['mic']:.3f}, shared={tones['shared']:.3f}")
        else:
            print(f"Audio {label}: video-only result")


def check_locales(r, browser, base):
    page = r.page
    expect(page.locator("h1")).to_have_text("Screen Recorder")
    root = page.locator("html")
    expect(root).to_have_attribute("data-theme", "light")
    page.locator("#themeToggle").click()
    expect(root).to_have_attribute("data-theme", "dark")
    page.locator("[data-tool-language][hreflang='zh-CN']").click()
    expect(root).to_have_attribute("lang", "zh-CN")
    expect(root).to_have_attribute("data-theme", "dark")
    expect(page.locator("h1")).to_have_text(re.compile(r"录屏|屏幕录制"))
    expect(r.loc("start")).to_have_accessible_name(re.compile(r"开始录制|开始录屏"))
    page.locator("[data-tool-language][hreflang='en']").click()
    expect(root).to_have_attribute("lang", "en")
    expect(root).to_have_attribute("data-theme", "dark")
    assert not r.errors, r.errors

    mobile = browser_context(browser, base, mobile=True, synthetic=True)
    try:
        phone = Recorder(mobile.new_page(), base, lang="zh-CN")
        expect(phone.page.locator("html")).to_have_attribute("data-theme", "dark")
        assert phone.page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Mobile document overflows"
        summary = phone.loc("settings").locator("summary")
        tab_to(phone.page, summary)
        phone.page.keyboard.press("Enter")
        expect(phone.loc("settings")).to_have_attribute("open", "")
        assert phone.page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Expanded mobile settings overflow"
        phone.page.keyboard.press("Space")
        expect(phone.loc("settings")).not_to_have_attribute("open", "")
        phone.start()
        phone.loc("preview").set_checked(True)
        phone.page.wait_for_function("""() => {
          const video = document.querySelector('#sr-video');
          return video.srcObject instanceof MediaStream && video.muted && video.videoWidth > 0;
        }""")
        phone.wait_tick()
        phone.stop()
        expect(phone.loc("download")).to_be_visible()
        assert phone.page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Mobile result overflows"
        phone.check_cleanup()
        assert not phone.errors, phone.errors
    finally:
        mobile.close()
    print("English/Chinese language links, persisted theme, narrow dark layout and optional live preview passed")


def cancel_while_preparing(r):
    seen_tracks = r.qa("sourceStates().length")
    old_count = len(r.qa("calls.recordings"))
    r.loc("mic").check()
    r.qa("options.holdMicrophone = true")
    r.click_start()
    r.state("preparing")
    r.page.wait_for_function("window.__recorderQA.calls.microphone.length === 1")
    r.loc("cancel").click()
    r.state("idle")
    r.qa("releaseMicrophone()")
    r.page.wait_for_function("count => window.__recorderQA.sourceStates().length > count + 1", arg=seen_tracks)
    r.check_cleanup()
    r.qa("options.holdMicrophone = false")
    r.loc("mic").uncheck()
    assert len(r.qa("calls.recordings")) == old_count, "Cancelled preparation started a recording"
    assert r.qa("calls.microphone")[0] == {"video": False, "audio": {"echoCancellation": True, "noiseSuppression": True}}
    print("Preparation cancel stops display and any late-arriving microphone stream")


def check_mp4_and_limit(r):
    r.loc("mic").uncheck()
    r.loc("system").uncheck()
    r.set_options(limit=0)
    if r.loc("format").locator("option[value=mp4]").count():
        r.set_options(format="mp4")
        r.start()
        r.wait_tick()
        result = r.stop()
        r.assert_play_and_seek(result["duration"])
        downloaded = r.assert_download()
        assert downloaded["mime"].startswith("video/mp4"), downloaded
        print(f"Explicit MP4: finite playback, seek and complete {downloaded['size']}-byte download")
    else:
        print("Explicit MP4 unavailable in this Chromium encoder (WebM was verified)")

    r.set_options(format="webm", limit=5)
    r.start()
    r.wait_tick()
    # Advance only the app's active-time clock after recording actual video frames.
    r.qa("advanceClock(300_000)")
    r.result()
    expect(r.page.locator("#tool-status")).to_contain_text("The time limit was reached")
    r.check_cleanup()
    r.assert_download()
    print("Five-minute limit auto-stops and saves after advancing the app clock")


def run_synthetic(browser, base):
    context = browser_context(browser, base, synthetic=True)
    try:
        r = Recorder(context.new_page(), base)
        failed_capture(r, error="NotAllowedError", state="idle", hold=True)
        expect(r.loc("download")).to_be_hidden()
        cancel_while_preparing(r)
        previous = primary_flow(r)
        for name in ("NotAllowedError", "NotReadableError"):
            failed_capture(r, error=name, state="ready")
            r.result()
            assert r.blob() == previous, f"{name} displaced the previous full recording"
        assert r.assert_download() == previous, "The retained result could not be downloaded"
        print("Cancelled/failed chooser preserves the previous downloadable recording")
        audio_matrix(r)
        r.click_start()
        expect(r.loc("replace")).to_be_visible()
        dialog_result = r.blob()
        chooser_calls = len(r.qa("calls.display"))
        r.page.keyboard.press("Escape")
        expect(r.loc("replace")).to_be_hidden()
        expect(r.loc("start")).to_be_focused()
        assert len(r.qa("calls.display")) == chooser_calls and r.blob() == dialog_result
        check_mp4_and_limit(r)
        check_locales(r, browser, base)
    finally:
        context.close()


def capture_cover(r, path):
    from PIL import Image, ImageOps

    workspace = r.page.locator(".sr-workspace")
    r.page.evaluate("document.fonts.ready")
    png = workspace.screenshot(animations="disabled")
    with Image.open(BytesIO(png)) as image:
        # Preserve the complete workspace; very wide layouts get matching top/bottom padding.
        image = image.convert("RGB")
        background = image.getpixel((image.width // 2, min(5, image.height - 1)))
        cover = ImageOps.pad(image, COVER_SIZE, Image.Resampling.LANCZOS, color=background)
    for quality in (90, 84, 76, 64, 50, 36):
        encoded = BytesIO()
        cover.save(encoded, "WEBP", quality=quality, method=6)
        payload = encoded.getvalue()
        if len(payload) <= COVER_MAX_BYTES:
            break
    else:
        raise AssertionError("Cover cannot fit the 110 KiB budget")
    with Image.open(BytesIO(payload)) as saved:
        assert (saved.format, saved.size) == ("WEBP", COVER_SIZE)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(payload)
    print(f"Native recording cover: {path} (960 × 540 WebP; {len(payload)} bytes; quality={quality})")


def run_native(browser, base, title, output, resolution):
    context = browser_context(browser, base)
    try:
        sample = context.new_page()
        sample.set_viewport_size({"width": 1280, "height": 720})
        url = f"{base}/__screen-recorder-qa/{uuid4().hex}"
        sample.route(url, lambda route: route.fulfill(
            content_type="text/html; charset=utf-8", body=f"""<!doctype html>
            <html lang="en"><meta charset="utf-8"><title>{title}</title>
            <style>body{{margin:0;background:#101f3c;display:grid;place-items:center;min-height:100vh}}
            canvas{{display:block;width:min(100vw,177.7778vh);height:auto}}</style>
            <body data-screen-recorder-qa-sample><canvas aria-label="Harmless animated QA dashboard"></canvas>""",
        ))
        sample.goto(url, wait_until="domcontentloaded")
        sample.add_script_tag(path=FIXTURE)
        expect(sample).to_have_title(title)

        page = context.new_page()
        # Keep the native picker/stream; inspect its track before allowing the app to record it.
        page.add_init_script("""(() => {
          const devices = navigator.mediaDevices;
          if (!devices) return;
          const pick = devices.getDisplayMedia.bind(devices);
          devices.getDisplayMedia = async constraints => {
            const stream = await pick(constraints);
            window.__nativeSettings = stream.getVideoTracks()[0]?.getSettings();
            if (window.__nativeSettings?.displaySurface !== 'browser') {
              for (const track of stream.getTracks()) track.stop();
              throw new DOMException('QA only permits the isolated browser tab', 'NotAllowedError');
            }
            return stream;
          };
        })();""")
        r = Recorder(page, base)
        r.set_options(surface="browser", resolution=resolution, fps=30, quality="high", format="webm")
        r.start()
        settings = page.evaluate("window.__nativeSettings")
        assert settings and settings["displaySurface"] == "browser", settings
        r.wait_tick()
        r.wait_tick()
        result = r.stop()
        if resolution == "720":
            width, height = sorted((result["width"], result["height"]), reverse=True)
            assert width <= 1280 and height <= 720, f"Native 720p cap exceeded: {width}×{height}"
        r.assert_play_and_seek(result["duration"])
        r.assert_scene_frame()
        artifact = r.assert_download()
        assert not r.errors, r.errors
        print(f"Native browser-tab picker passed: {settings['width']}×{settings['height']} @ {settings['frameRate']} fps source, "
              f"{result['width']}×{result['height']} {result['duration']:.2f}s output, {artifact['size']} bytes")
        if output:
            capture_cover(r, output)
    finally:
        context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin", type=preview_origin, help="loopback origin of the built site")
    parser.add_argument("--mode", choices=("synthetic", "native"), default="synthetic", help="native captures a local QA tab without a visible browser")
    parser.add_argument("--cover-output", type=cover_path, metavar="TEMP_WEBP", help="capture a native result cover under the system temp directory")
    parser.add_argument("--native-resolution", choices=("source", "720"), default="source",
                        help="720 also verifies a decoded long/short-side cap of 1280×720")
    parser.add_argument("--channel", help="optional installed Chromium channel, e.g. chrome or msedge")
    args = parser.parse_args()
    if args.mode != "native" and (args.cover_output or args.native_resolution != "source"):
        parser.error("--cover-output and --native-resolution require --mode native")
    native = args.mode == "native"
    title = f"Kannmu Recorder QA {uuid4().hex}"
    flags = [f"--auto-select-tab-capture-source-by-title={title}", "--enable-usermedia-screen-capturing"] if native else []
    with sync_playwright() as runtime:
        # Native capture needs the full Chromium binary, not the legacy headless shell.
        channel = args.channel or ("chromium" if native else None)
        browser = runtime.chromium.launch(headless=True, channel=channel, args=flags)
        try:
            if native:
                run_native(browser, args.origin, title, args.cover_output, args.native_resolution)
            else:
                run_synthetic(browser, args.origin)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
