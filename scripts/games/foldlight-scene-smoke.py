"""Walk real lower and elevated routes in the rendered Foldlight city."""
import argparse
from io import BytesIO
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from math import pi

from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import TimeoutError as PlaywrightTimeoutError, expect, sync_playwright


def monitor(page):
    # Test-only pose and measurement hooks. The production game has no teleport API.
    def instrument(route):
        response = route.fetch()
        route.fulfill(response=response, body=response.text() + '''
          // A deterministic checkpoint may be outside the streamed neighborhood.
          // Keep focus on its feet until collision geometry arrives, then place the player.
          const installedBands = new Set(), install = Land.prototype.install;
          Land.prototype.install = function(chunk) {
            const result = install.call(this, chunk);
            installedBands.add(chunk.cy ?? 0);
            return result;
          };
          const follow = DistrictStream.prototype.focus;
          let checkpoint;
          DistrictStream.prototype.focus = function(x, z, motion) {
            if (checkpoint) return follow.call(this, checkpoint.x, checkpoint.z, {y: checkpoint.y, yaw: checkpoint.yaw});
            return follow.call(this, x, z, motion);
          };
          window.review = {
            prepare(x, y, z, yaw) {
              checkpoint = { x, y, z, yaw };
              wake();
            },
            place(x, floor, z, yaw, pitch) {
              if (!land.clear(x, floor * LEVEL, z) || Math.abs((land.floor(x, z, floor * LEVEL + .1) ?? Infinity) - floor * LEVEL) > .05) return false;
              checkpoint = undefined;
              input.clear();
              explorer.place({x, y: floor * LEVEL + EYE, z, yaw, pitch});
              refreshHud(); wake(); return true;
            },
            turn(yaw, pitch) { input.clear(); explorer.yaw = yaw; explorer.pitch = pitch; wake(); },
            loaded(x, z, y) { return land.at(x, z, y)?.detail === true; },
            gate(x, z, y, d, floor) {
              const edge = (d === 1 || d === 2) ? SIZE - 1 : 0;
              for (const [level, cells] of land.at(x, z, y)?.map ?? []) {
                if (floor !== undefined && level !== floor) continue;
                const gate = cells.find(c => c && (d & 1 ? c.x : c.z) === edge && c.ports & (1 << d));
                if (gate) return [Math.floor(x / WIDTH) * WIDTH + (gate.x + .5) * TILE, level,
                  Math.floor(z / WIDTH) * WIDTH + (gate.z + .5) * TILE];
              }
            },
            fold(y) {
              const bands = land.at(4, 4, y)?.map;
              if (!bands) return null;
              for (const [level, cells] of bands) for (const stair of cells) {
                if (stair?.kind !== 'stair') continue;
                const {x, z, dir} = stair, [dx, dz] = DIRECTIONS[dir];
                const crest = bands.get(level + 1);
                const a = crest?.[(z + dz) * SIZE + x + dx];
                if (!a) continue;
                for (const side of [(dir + 1) & 3, (dir + 3) & 3]) {
                  const [sx, sz] = DIRECTIONS[side];
                  let top = a;
                  for (let n = 1; n <= 3 && top?.ports & (1 << side); n++) {
                    const bx = x + sx * n, bz = z + sz * n;
                    top = crest[(bz + dz) * SIZE + bx + dx];
                    const b = cells[bz * SIZE + bx];
                    if (top?.ports & (1 << ((dir + 2) & 3)) && b?.kind === 'stair' && b.dir === dir) {
                      return {level, dir, side, dx, dz, sx, sz, n, x: (x + .5) * TILE, z: (z + .5) * TILE};
                    }
                  }
                }
              }
              return null;
            },
            mapLevel() { return plan.layerAt(land, explorer).level; },
            loadedBands() { return [...installedBands].sort((a,b) => a-b); },
            pose() { return {x: explorer.x, y: explorer.y, z: explorer.z, yaw: explorer.yaw, foot: explorer.footY}; },
            stop() { explorer.stop(); wake(); },
            sample() {
              this.frames = [];
              cancelAnimationFrame(this.frame);
              let previous;
              const tick = now => {
                if (previous !== undefined) this.frames.push(now - previous);
                previous = now;
                this.frame = requestAnimationFrame(tick);
              };
              this.frame = requestAnimationFrame(tick);
            },
            endSample() {
              cancelAnimationFrame(this.frame);
              const sorted = this.frames.toSorted((a,b) => a-b);
              const p = q => +(sorted[Math.min(sorted.length - 1, Math.round(q * sorted.length))] || 0).toFixed(1);
              return {samples: sorted.length, medianMs: p(.5), p95Ms: p(.95), maxMs: p(1)};
            },
            report() {
              const gl = view.renderer.getContext(), debug = gl.getExtension('WEBGL_debug_renderer_info');
              return {districts: land.chunks.size, bands: new Set([...land.chunks.values()].map(c => c.cy ?? 0)).size,
                detail: [...land.chunks.values()].filter(c => c.detail).length,
                readyMs: Math.round(window.sceneReady ?? 0),
                draws: view.renderer.info.render.calls, triangles: view.renderer.info.render.triangles,
                scale: +view.scale.toFixed(2), renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'unreported'};
            }
          };
        ''')
    page.route('**/games/foldlight/app.js*', instrument)
    page.add_init_script('''
      const readiness = new MutationObserver(() => {
        if (document.querySelector('#game')?.dataset.state === 'ready') {
          window.sceneReady = performance.now();
          readiness.disconnect();
        }
      });
      readiness.observe(document, {subtree:true, attributes:true, attributeFilter:['data-state']});
      window.longFrames = [];
      if (PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')) {
        new PerformanceObserver(list => longFrames.push(...list.getEntries().map(({duration, scripts}) => ({
          duration, scripts: scripts.filter(s => s.sourceURL?.includes('/games/foldlight/')).map(s => s.duration)
        })))).observe({type:'long-animation-frame'});
      }
    ''')


def pixels(page, *, neutral=True):
    box = page.locator('#city').bounding_box()
    assert box and box['width'] > 0 and box['height'] > 0, 'The rendered city canvas has no layout box'
    # Capture the middle of the rendered world, away from the top/bottom HUD.
    image = Image.open(BytesIO(page.screenshot(clip=box))).convert('RGB')
    w, h = image.size
    region = image.crop((w // 8, h // 4, w * 7 // 8, h * 3 // 4)).resize((100, 72))
    luminance = region.convert('L')
    assert ImageStat.Stat(luminance).stddev[0] > 7, 'The rendered city is blank or has too little contrast'
    if neutral:
        # White geometry still picks up the sky, sun and local light colors.
        colored = sum(max(rgb) - min(rgb) > 30 for rgb in region.getdata())
        assert colored < luminance.width * luminance.height * .025, f'{colored} colored samples in the white city'
    return luminance


def loaded_checkpoint(page, x, y, z, yaw, *, also=()):
    page.evaluate('args => review.prepare(...args)', [x, y, z, yaw])
    page.wait_for_function('points => points.every(p => review.loaded(...p))',
                           arg=[[x, z, y], *also], timeout=45000)


def place(page, x, floor, z, yaw, pitch, *, also=()):
    loaded_checkpoint(page, x, floor * 4.2, z, yaw, also=also)
    pose = [x, floor, z, yaw, pitch]
    assert page.evaluate('args => review.place(...args)', pose), f'No safe floor at {pose}'


def advance(page, condition, *, sprint=False, timeout=60000):
    # Software WebGL can take several seconds of wall time per second of simulation.
    page.locator('#city').focus()
    if sprint:
        page.keyboard.down('Shift')
    page.keyboard.down('w')
    try:
        page.wait_for_function(condition, timeout=timeout)
    except PlaywrightTimeoutError as error:
        pose = page.evaluate('review.pose()')
        focused = page.evaluate('document.activeElement?.id')
        raise AssertionError(f'{condition} not reached in {timeout} ms (pose={pose}, focus={focused!r})') from error
    finally:
        page.keyboard.up('w')
        if sprint:
            page.keyboard.up('Shift')
    page.evaluate('review.stop()')


def spatial_views(page, shot):
    # The walkable center port is 3.56 m wide; the full tile used to be open.
    for z in [8.72, 15.28]:
        place(page, 25.2, 0, z, pi / 2, -.24)
        page.keyboard.down('w')
        try:
            page.wait_for_function('review.pose().x < 24.7')
            page.keyboard.press('Space')
            page.wait_for_timeout(650)
            result = page.evaluate('review.pose()')
            assert result['x'] >= 24.4 and result['foot'] >= -.02, result
        finally:
            page.keyboard.up('w')
        page.evaluate('review.stop()')
    shot(page, 'stair-mouth-guard')
    place(page, 24.8, 0, 12, pi / 2, -.22, also=[(15.6, 12, -4.2)])
    advance(page, 'review.pose().x < 21.3')
    shot(page, 'descent')
    advance(page, 'review.pose().x < 15.6')
    assert abs(page.evaluate('review.pose().foot') + 4.2) < .02
    expect(page.locator('#altitude')).to_have_text('Below street')

    place(page, -36, -2, 27, pi, .06)
    expect(page.locator('#altitude')).to_have_text('Below street 2')
    shot(page, 'vault')
    vault = pixels(page)
    place(page, -36, -1, 28, -2.35, .29)
    shot(page, 'lightwell')

    for level, x, z, target, label, name in [
        (-1, 69.5, 36, 74.4, 'Below street', 'underpass'),
        (2, -3.4, 12, 3.2, 'Above street 2', 'rooted-bridge'),
    ]:
        place(page, x, level, z, -pi / 2, .02, also=[(target, z, level * 4.2)])
        shot(page, name + '-approach')
        advance(page, f'review.pose().x > {target}')
        expect(page.locator('#altitude')).to_have_text(label)
        assert abs(page.evaluate('review.pose().foot') - level * 4.2) < .02
        shot(page, name)
    page.evaluate('review.turn(-1.28, .23)')
    assert ImageStat.Stat(ImageChops.difference(vault, pixels(page))).mean[0] > 5


def streaming_walk(page, shot):
    # Use the same seeded street gate walks on both builds. Placement only
    # sets the starting checkpoints; a real Shift+W traverses each boundary.
    route = [(0, 1, 1), (2, 3, -1)]  # district X, gate direction, sign of travel
    for index, (district, direction, sign) in enumerate(route):
        yaw = -direction * pi / 2
        loaded_checkpoint(page, district * 72 + 36, 0, 36, yaw)
        gate = page.evaluate('args => review.gate(...args)', [district * 72 + 36, 36, 0, direction, 0])
        assert gate, f'No street gate in district {district} toward {direction}'
        x, floor, z = gate
        target = x + sign * 6.5
        place(page, x - sign * 2.5, floor, z, yaw, .01, also=[(target, z, 0)])
        if index == 0:
            page.evaluate('longFrames.length = 0; review.sample()')
        advance(page, f'{sign} * (review.pose().x - {target}) > 0', sprint=True)
        assert abs(page.evaluate('review.pose().foot')) < .02
    profile = page.evaluate('''() => ({...review.report(), ...review.endSample(), longFrames: longFrames.length,
      longest: Math.round(Math.max(0, ...longFrames.map(f => f.duration))),
      heaviestGameScript: +Math.max(0, ...longFrames.flatMap(f => f.scripts)).toFixed(1),
      rawJS: performance.getEntriesByType('resource').filter(r => /[.]js$/.test(new URL(r.name).pathname) && r.name.includes('/games/foldlight/'))
        .reduce((n,r) => n+r.decodedBodySize, 0)})''')
    shot(page, 'streaming-street')
    assert profile['districts'] <= 52 and profile['detail'] <= 11, profile
    assert profile['samples'] > 15, profile
    print(f'First-person profile, two street boundary crossings: {profile}', flush=True)


def vertical_views(page, shot):
    # B3 and B2 lie in different chunks even at the same X/Z coordinates.
    place(page, 6.35, -3, 2.12, pi / 2, -.15, also=[(4, 4, -8.4)])
    expect(page.locator('#altitude')).to_have_text('Below street 3')
    pixels(page)
    shot(page, 'basement-switchback')
    advance(page, 'review.pose().x < 1.18')
    page.evaluate('review.turn(Math.PI, .02)')
    advance(page, 'review.pose().z > 5.83')
    page.evaluate('review.turn(-Math.PI/2, .08)')
    advance(page, 'review.pose().x > 6.10')
    assert abs(page.evaluate('review.pose().foot') + 8.4) < .02
    expect(page.locator('#altitude')).to_have_text('Below street 2')
    assert page.evaluate('review.mapLevel()') == -2

    band_y = -33.6
    loaded_checkpoint(page, 68, band_y, 36, -pi / 2, also=[(76, 36, band_y)])
    gate = page.evaluate(f'review.gate(4, 4, {band_y}, 1)')
    assert gate, 'No eastern gate in the deep gallery'
    x, floor, z = gate
    place(page, x, floor, z, -pi / 2, -.02, also=[(76, z, floor * 4.2)])
    pixels(page)
    shot(page, 'deep-gallery')
    advance(page, 'review.pose().x > 73.3')
    assert abs(page.evaluate('review.pose().foot') - floor * 4.2) < .02


def folded_views(page, shot):
    def toward(x, z, dx, dz):
        advance(page, f'{dx} * (review.pose().x - {x}) + {dz} * (review.pose().z - {z}) > -.13')

    band_y = -33.6
    loaded_checkpoint(page, 36, band_y, 36, 0)
    fold = page.evaluate(f'review.fold({band_y})')
    assert fold, 'No two-flight circuit in the deep vault'
    x, z, level, dx, dz, sx, sz, n = (fold[key] for key in ('x', 'z', 'level', 'dx', 'dz', 'sx', 'sz', 'n'))
    turn = -fold['dir'] * pi / 2
    assert page.evaluate(f'review.place({x - dx * 5.4}, {level}, {z - dz * 5.4}, {turn}, .21)')
    before = pixels(page)
    shot(page, 'vault-fold-approach')
    toward(x + dx * 8, z + dz * 8, dx, dz)
    assert abs(page.evaluate('review.pose().foot') - (level + 1) * 4.2) < .02
    assert page.evaluate('review.mapLevel()') == level + 1
    page.evaluate(f'review.turn({-fold["side"] * pi / 2}, -.11)')
    assert ImageStat.Stat(ImageChops.difference(before, pixels(page))).mean[0] > 4
    shot(page, 'vault-fold-crest')
    toward(x + dx * 8 + sx * 8 * n, z + dz * 8 + sz * 8 * n, sx, sz)
    page.evaluate(f'review.turn({turn + pi}, -.23)')
    shot(page, 'vault-fold-descent')
    toward(x - dx * 5.4 + sx * 8 * n, z - dz * 5.4 + sz * 8 * n, -dx, -dz)
    assert abs(page.evaluate('review.pose().foot') - level * 4.2) < .02
    assert page.evaluate('review.mapLevel()') == level


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('--chromium')
    parser.add_argument('--shots', type=Path)
    parser.add_argument('--profile-only', action='store_true')
    parser.add_argument('--angle', help='force a graphics backend, e.g. d3d11 on Windows')
    args = parser.parse_args(argv)
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)

    def shot(page, name):
        if args.shots:
            page.screenshot(path=args.shots / f'{name}.png')

    errors = []
    with sync_playwright() as pw:
        chromeargs = ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
        if args.angle:
            chromeargs.extend(['--enable-gpu', f'--use-angle={args.angle}'])
        chromium = args.chromium or (pw.chromium.executable_path if args.angle else None)
        browser = pw.chromium.launch(executable_path=chromium, args=chromeargs)

        def context(**options):
            ctx = browser.new_context(service_workers='block', **options)
            # Block the native API before navigation, even if the build under test regresses.
            ctx.add_init_script('''
              Object.defineProperty(Element.prototype, 'requestPointerLock', { value() {
                window.testPointerLockRequests = (window.testPointerLockRequests ?? 0) + 1;
                return Promise.reject(new DOMException('Blocked by smoke test', 'NotAllowedError'));
              }});
            ''')
            ctx.route('**/site-locale', lambda route: route.fulfill(json={'language': 'en'}))
            page = ctx.new_page()
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.on('console', lambda message: errors.append(message.text)
                    if message.type == 'error' and ('Shader Error' in message.text or 'Strata Courts:' in message.text) else None)
            return ctx, page

        route = urljoin(args.base.rstrip('/') + '/', 'games/foldlight/')
        ctx, page = context(viewport={'width': 1280, 'height': 800})
        monitor(page)
        worker_urls, image_requests = [], []
        page.on('worker', lambda worker: worker_urls.append(worker.url))
        page.on('request', lambda request: image_requests.append(request.url)
                if '/games/foldlight/' in request.url and (request.resource_type == 'image'
                    or urlsplit(request.url).path.lower().endswith(('.glb', '.gltf', '.obj', '.fbx'))) else None)
        page.goto(route + '?seed=sun-court')
        expect(page.locator('#game')).to_have_attribute('data-state', 'ready', timeout=45000)
        pixels(page, neutral=False)
        shot(page, 'city-title')
        page.locator('#start-game').click()
        expect(page.locator('#game')).to_have_attribute('data-session', 'playing')
        expect(page.locator('#game')).to_have_attribute('data-locked', 'false')
        assert page.evaluate('document.pointerLockElement === null && !window.testPointerLockRequests'), (
            'Native Pointer Lock was attempted')
        if args.profile_only:
            streaming_walk(page, shot)
            assert not errors, errors
            ctx.close()
            browser.close()
            return
        page.keyboard.press('m')
        expect(page.locator('#stage-atlas')).to_be_visible()
        street = pixels(page)
        shot(page, 'street')
        assert any(urlsplit(url).path.endswith('/district.worker.min.js') for url in worker_urls), worker_urls
        origin = page.evaluate('review.pose()')
        advance(page, f'Math.hypot(review.pose().x - {origin["x"]}, review.pose().z - {origin["z"]}) > 1')
        assert ImageStat.Stat(ImageChops.difference(street, pixels(page))).mean[0] > 1
        spatial_views(page, shot)
        vertical_views(page, shot)
        folded_views(page, shot)
        streaming_walk(page, shot)
        bands = page.evaluate('review.loadedBands()')
        assert 0 in bands and -1 in bands and max(bands) == 0, f'Unexpected streamed bands: {bands}'
        assert not image_requests, image_requests
        ctx.close()

        ctx, mobile = context(viewport={'width': 390, 'height': 844}, is_mobile=True,
                              has_touch=True, device_scale_factor=2)
        mobile.goto(route + 'zh/?seed=sun-court')
        expect(mobile.locator('#game')).to_have_attribute('data-state', 'ready', timeout=45000)
        mobile.locator('#start-game').tap()
        expect(mobile.locator('#game')).to_have_attribute('data-session', 'playing')
        expect(mobile.locator('#game')).to_have_attribute('data-touch', 'true')
        mobile.locator('#toggle-map').tap()
        expect(mobile.locator('#stage-atlas')).to_be_visible()
        expect(mobile.locator('#bearing-value')).not_to_have_text('')
        before = pixels(mobile)
        shot(mobile, 'mobile-street-zh')
        bearing = mobile.locator('#bearing-value').inner_text()
        cdp = ctx.new_cdp_session(mobile)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': 260, 'y': 425}]})
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': 360, 'y': 395}]})
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        expect(mobile.locator('#bearing-value')).not_to_have_text(bearing)
        assert ImageStat.Stat(ImageChops.difference(before, pixels(mobile))).mean[0] > 4
        assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth')
        shot(mobile, 'mobile-look-zh')
        ctx.close()

        ctx, fallback = context(viewport={'width': 800, 'height': 540})
        fallback.add_init_script('''
          window.Worker = class { constructor() { throw Error('Worker unavailable in test'); } };
          Object.defineProperty(window, 'scheduler', {value: undefined});
        ''')
        fallback.goto(route + '?seed=fallback')
        expect(fallback.locator('#game')).to_have_attribute('data-state', 'ready', timeout=45000)
        fallback.locator('#start-game').click()
        expect(fallback.locator('#game')).to_have_attribute('data-session', 'playing')
        assert fallback.evaluate('document.pointerLockElement === null && !window.testPointerLockRequests'), (
            'Native Pointer Lock was attempted')
        pixels(fallback)
        ctx.close()
        browser.close()
    assert not errors, errors
    print('Passed: rendered pixels, B3/B2 switchback, deep gallery and vault fold walks, B1/L2 crossings, street and basement streaming, and local fallback.')


if __name__ == '__main__':
    main()
