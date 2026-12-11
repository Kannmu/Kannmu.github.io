"""Exercise the published compute renderer, live viewport, idle and core-only fallback."""

import argparse
from importlib import import_module
from io import BytesIO
from math import dist, isfinite
from pathlib import Path
from statistics import correlation
from urllib.parse import parse_qs, urljoin, urlsplit

from PIL import Image, ImageChops, ImageFilter, ImageStat
from playwright.sync_api import expect, sync_playwright

smoke = import_module('strata-courts-smoke')


def pixels(page):
    # The temporary screenshot stylesheet hides overlays, not the live WebGPU canvas.
    raw = page.locator('#city').screenshot(style='#start-screen,#play-hud,#stick{visibility:hidden!important}')
    return Image.open(BytesIO(raw)).convert('RGB').resize((120, 80))


def delta(before, after):
    return sum(ImageStat.Stat(ImageChops.difference(before, after)).mean) / 3


def ready(page):
    stage = page.locator('#game')
    page.wait_for_function("['ready','error'].includes(document.querySelector('#game')?.dataset.state)", timeout=90000)
    expect(stage).to_have_attribute('data-state', 'ready')
    return stage


def completed(page, expression='true', *, arg=None):
    return page.wait_for_function(
        f'arg => strataSmoke.frames.findLast(f => f.completionMs !== null && ({expression}))',
        arg=arg, timeout=60000).json_value()


def check_localized_navigation(page, route):
    stage = page.locator('#game')
    pause = page.locator('#pause-menu')
    plan = page.locator('#stage-atlas')
    plan_level = page.locator('#map-layer')
    diagnostics = page.locator('#diagnostics-toggle')
    page.goto(smoke.safe_url(route, seed='sun+court', debug=1, inspect='geometry'))
    ready(page)
    expect(page.locator('html')).to_have_attribute('lang', 'en')
    expect(stage).to_have_attribute('data-inspect-view', 'geometry')
    page.locator('#start-game').click()
    page.keyboard.press('Escape')
    expect(diagnostics).to_be_checked()
    history_length = page.evaluate('history.length')
    diagnostics.uncheck()
    page.locator('#inspect-sdf').select_option('lit')
    assert page.evaluate('history.length') == history_length
    smoke.assert_guards(page)
    page.locator('#resume-game').click()
    expect(pause).not_to_be_visible()
    page.locator('#siteHeader [data-site-language]').click()
    expect(page.locator('html')).to_have_attribute('lang', 'zh-CN')
    expected = {'seed': ['sun+court'], 'no-pointer-lock': ['']}
    assert parse_qs(urlsplit(page.url).query, keep_blank_values=True) == expected, page.url
    ready(page)
    expect(stage).to_have_attribute('data-inspect-view', 'lit')
    smoke.check_modes(page)

    page.locator('#start-game').click()
    page.keyboard.press('m')
    expect(plan).to_be_hidden()
    page.keyboard.press('Escape')
    expect(diagnostics).not_to_be_checked()
    expect(plan_level).to_be_hidden()
    diagnostics.check()
    expect(plan_level).to_be_visible()
    page.locator('#resume-game').click()
    page.keyboard.press('m')
    expect(plan).to_be_visible()
    page.locator('#toggle-map').click()
    expect(plan).to_be_hidden()
    page.keyboard.press('Escape')
    smoke.assert_guards(page)
    page.locator('#manual').click()
    expect(page.get_by_role('heading', name='平面图')).to_be_visible()
    smoke.assert_guards(page)
    page.locator('#back-to-city').click()
    assert parse_qs(urlsplit(page.url).query, keep_blank_values=True) == {**expected, 'debug': ['1']}, page.url
    smoke.assert_guards(page)
    print('Localized reproduction URLs and diagnostics plan controls verified.', flush=True)


def check_scene(page, route, fallback, shots):
    page.goto(smoke.safe_url(route, seed='sun-court'))
    stage = ready(page)
    expect(stage).to_have_attribute('data-session', 'title')
    expect(page.locator('#start-screen')).to_be_visible()
    page.wait_for_function("performance.getEntriesByName('strata-courts-first-gpu-frame').length === 1")
    first = completed(page, "f.number === 1 && f.session === 'title'")
    smoke.check_lit_passes(first['passes'])
    mark_times = page.evaluate('''() => ['origin-ready','first-submit','first-gpu-frame'].map(name =>
      performance.getEntriesByName(`strata-courts-${name}`)[0]?.startTime)''')
    assert all(t is not None and isfinite(t) for t in mark_times) and mark_times == sorted(mark_times), mark_times
    assert first['camera'] and first['camera']['size'] == first['target'], first
    assert page.evaluate('strataSmoke.frames[0].history') is False
    canvas = page.locator('#city')
    canvas.evaluate('c => { window.titleCanvasForSmoke = c; }')
    # Compare against a converged title. The entry can expose the same live
    # viewport long before adaptation and its initial streaming tail settle.
    page.wait_for_function('strataSmoke.lastSubmit && performance.now()-strataSmoke.lastSubmit > 1400', timeout=90000)
    settled_title = completed(page, "f.session === 'title'")
    assert settled_title['target'] == first['target']
    assert dist(settled_title['camera']['position'], first['camera']['position']) < .0001
    assert dist(settled_title['camera']['front'], first['camera']['front']) < .0001
    title = pixels(page)
    assert ImageStat.Stat(title.convert('L')).stddev[0] > 7, 'Title does not display a live scene'
    assert page.evaluate('strataSmoke.audio.length') == 0, 'Audio started without a player gesture'
    page.locator('#start-game').click()
    expect(stage).to_have_attribute('data-session', 'playing')
    expect(page.locator('#start-screen')).to_be_hidden()
    expect(canvas).to_be_focused()
    assert canvas.evaluate('c => c === window.titleCanvasForSmoke && strataSmoke.configures === 1')
    view = pixels(page)
    t, v = title.convert('L'), view.convert('L')
    stats_t, stats_v = ImageStat.Stat(t), ImageStat.Stat(v)
    assert stats_v.stddev[0] > 7, 'Start produced a blank or near-uniform canvas'
    # Start extends streaming, so distant surfaces and exposure can change.
    # Preserve both spatial luma structure and local edge layout (not exact
    # exposure), and separately compare the actual submitted pose above/below.
    structure = correlation(t.getdata(), v.getdata())
    edges = correlation(t.filter(ImageFilter.FIND_EDGES).getdata(), v.filter(ImageFilter.FIND_EDGES).getdata())
    brightness = abs(stats_t.mean[0] - stats_v.mean[0])
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
        suffix = 'core' if fallback else 'sdf'
        title.save(shots / f'{suffix}-title-canvas.png')
        view.save(shots / f'{suffix}-start-canvas.png')
    start_trace = {'initial': first, 'settled': settled_title, 'afterStart': completed(page),
                   'playingLumaStdDev': stats_v.stddev[0], 'titleToPlayLumaMAE': delta(title, view),
                   'lumaCorrelation': structure, 'edgeCorrelation': edges, 'brightnessDelta': brightness}
    print('Title to Start:', start_trace, flush=True)
    assert structure > .95 and edges > .80 and brightness < 20, start_trace
    frames = page.evaluate("strataSmoke.frames.filter(f => f.session === 'playing')")
    for frame in frames:
        camera = frame['camera']
        assert frame['target'] == settled_title['target'], frame
        assert camera and dist(camera['position'], settled_title['camera']['position']) < .0001, camera
        assert dist(camera['front'], settled_title['camera']['front']) < .0001, camera
    page.wait_for_function("strataSmoke.audio.some(a => a.state === 'running' && a.session === 'playing')")
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=shots / ('core.png' if fallback else 'sdf.png'))

    n = page.evaluate('strataSmoke.frameCount')
    page.keyboard.down('w')
    try:
        moved = completed(page, 'f.number >= arg + 9', arg=n)
    finally:
        page.keyboard.up('w')
    assert dist(moved['camera']['position'], first['camera']['position']) > .05, moved
    page.wait_for_function('n=>strataSmoke.frames.some(f=>f.number>n && f.history && f.completionMs!==null)', arg=n)
    assert delta(view, pixels(page)) > 1, 'Moving the camera did not change the rendered scene'

    # Resize a settled canvas, then require a fresh completed dispatch to the
    # actual new texture, rather than a CSS stretch of the prior submission.
    n = page.evaluate('strataSmoke.frameCount')
    page.set_viewport_size({'width': 541, 'height': 367})
    resized = completed(page, 'f.number > arg.number && f.target[0] !== arg.old[0] && f.target[1] !== arg.old[1]',
                        arg={'number': n, 'old': moved['target']})
    dims = canvas.evaluate('c => [c.width,c.height,c.clientWidth,c.clientHeight]')
    assert resized['target'] == resized['camera']['size'] == dims[:2], (resized, dims)
    first_resized = page.evaluate('f=>strataSmoke.frames.find(x=>x.target[0]===f.target[0]&&x.target[1]===f.target[1])', resized)
    assert first_resized['history'] is False, first_resized
    page.wait_for_function('f=>strataSmoke.frames.some(x=>x.number>f.number && x.target.join()===f.target.join() && x.history)',
                           arg=first_resized)
    assert abs(dims[0] / dims[1] - dims[2] / dims[3]) < .02, dims
    assert ImageStat.Stat(pixels(page).convert('L')).stddev[0] > 7

    page.wait_for_function('strataSmoke.lastSubmit && performance.now()-strataSmoke.lastSubmit > 1400', timeout=90000)
    counts = page.evaluate('[strataSmoke.frameCount, strataSmoke.submitCount, strataSmoke.lastSubmit]')
    page.wait_for_timeout(550)
    assert page.evaluate('[strataSmoke.frameCount, strataSmoke.submitCount, strataSmoke.lastSubmit]') == counts, 'Idle game still submits GPU work'
    data = page.evaluate('''() => ({stages: strataSmoke.frames.map(f => f.passes),
      completionMs: strataSmoke.frames.slice(-10).map(f => f.completionMs), frames: strataSmoke.frameCount})''')
    for passes in data.pop('stages'):
        smoke.check_lit_passes(passes)
    assert all(ms is not None and isfinite(ms) and ms > 0 for ms in data['completionMs']), data
    page.keyboard.press('Escape')
    expect(page.locator('#pause-menu')).to_be_visible()
    page.wait_for_function("strataSmoke.audio.at(-1)?.state === 'suspended'")
    if fallback:
        assert page.evaluate('strataSmoke.workerAttempts') > 0
        assert page.evaluate('strataSmoke.coreOnlyDevices') > 0
    smoke.assert_guards(page)
    print('Core-only / no worker' if fallback else 'Published WebGPU',
          {'launchMs': mark_times, 'resized': dims, **data}, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('--chromium')
    parser.add_argument('--shots', type=Path)
    parser.add_argument('--profile-only', action='store_true')
    args = parser.parse_args()
    route = urljoin(args.base.rstrip('/') + '/', 'games/strata-courts/')
    errors = []
    with sync_playwright() as pw:
        browser = smoke.launch_chromium(pw, args.chromium)
        try:
            for fallback in ([False] if args.profile_only else [False, True]):
                with smoke.guarded_context(browser, viewport={'width': 480, 'height': 320},
                                           reduced_motion='reduce') as context:
                    context.route('**/site-locale', lambda request: request.fulfill(json={'language': 'en'}))
                    if fallback:
                        context.add_init_script('''
                          window.Worker = class {constructor() {
                            strataSmoke.workerAttempts = (strataSmoke.workerAttempts ?? 0) + 1;
                            throw Error('No worker');
                          }};
                          const original = GPUAdapter.prototype.requestDevice;
                          GPUAdapter.prototype.requestDevice = async function(desc) {
                            const device = await original.call(this, {...desc,requiredFeatures:[]});
                            if (!device.features.has('shader-f16') && !device.features.has('timestamp-query'))
                              strataSmoke.coreOnlyDevices = (strataSmoke.coreOnlyDevices ?? 0) + 1;
                            return device;
                          };
                        ''')
                    page = context.new_page()
                    smoke.watch_errors(page, errors)
                    check_scene(page, route, fallback, args.shots)
                    assert not errors, errors
            if not args.profile_only:
                with smoke.guarded_context(browser, viewport={'width': 800, 'height': 600},
                                           reduced_motion='reduce') as context:
                    context.route('**/site-locale', lambda request: request.fulfill(json={'language': 'en'}))
                    page = context.new_page()
                    smoke.watch_errors(page, errors)
                    check_localized_navigation(page, route)
        except Exception:
            if errors:
                print('Browser errors:', *errors, sep='\n', flush=True)
            raise
        finally:
            browser.close()
    assert not errors, errors


if __name__ == '__main__':
    main()
