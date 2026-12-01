"""Walk real lower and elevated routes in the rendered Foldlight city."""
import argparse
from io import BytesIO
from pathlib import Path
from urllib.parse import urljoin
from math import pi

from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import TimeoutError as PlaywrightTimeoutError, expect, sync_playwright


def monitor(page):
    # Test-only pose and measurement hooks. The production game has no teleport API.
    def instrument(route):
        response = route.fetch()
        route.fulfill(response=response, body=response.text() + '''
          window.review = {
            place(x, floor, z, yaw, pitch) {
              if (!land.clear(x, floor * LEVEL, z) || Math.abs((land.floor(x, z, floor * LEVEL + .1) ?? Infinity) - floor * LEVEL) > .05) return false;
              input.clear();
              explorer.place({x, y: floor * LEVEL + EYE, z, yaw, pitch, fly: false});
              mode(); wake(); return true;
            },
            turn(yaw, pitch) { input.clear(); explorer.yaw = yaw; explorer.pitch = pitch; wake(); },
            flight(x, y, z, yaw, pitch) { input.clear(); explorer.place({x, y, z, yaw, pitch, fly: true}); mode(); wake(); },
            loaded(x, z, y) { return land.at(x, z, y)?.detail === true; },
            gate(y, d) {
              const edge = (d === 1 || d === 2) ? SIZE - 1 : 0;
              for (const [level, cells] of land.at(4, 4, y)?.map ?? []) {
                const gate = cells.find(c => c && (d & 1 ? c.x : c.z) === edge && c.ports & (1 << d));
                if (gate) return [gate.x, level, gate.z];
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
    page.route('**/games/foldlight/app.js', instrument)
    page.add_init_script('''
      // Real Pointer Lock stays active; raw test-host mouse events must not
      // steer the scripted camera while the player uses keyboard movement.
      window.addEventListener('mousemove', e => {
        if (document.pointerLockElement) e.stopImmediatePropagation();
      }, true);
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


def pixels(page):
    canvas = page.locator('#city')
    box = canvas.bounding_box()
    assert box and box['width'] > 0 and box['height'] > 0, 'The rendered city canvas has no layout box'
    # Capture a fixed viewport clip instead of asking Locator.screenshot() to
    # wait for a continuously rendered canvas to become stable.
    image = Image.open(BytesIO(page.screenshot(clip=box))).convert('L')
    w, h = image.size
    region = image.crop((w // 8, h // 8, w * 7 // 8, h * 7 // 8)).resize((100, 72))
    assert ImageStat.Stat(region).stddev[0] > 7, 'The rendered city is blank or has too little contrast'
    return region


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
    page.wait_for_function('review.loaded(-36, 28) && review.loaded(68, 36)')
    assert page.evaluate('review.place(24.8, 0, 12, Math.PI/2, -.22)')
    advance(page, 'review.pose().x < 21.3')
    shot(page, 'descent')
    advance(page, 'review.pose().x < 15.6')
    assert abs(page.evaluate('review.pose().foot') + 4.2) < .02
    expect(page.locator('#altitude')).to_have_text('Below street')

    page.evaluate('review.flight(-36, -4.2, 28, Math.PI, .06)')
    page.wait_for_function('review.loaded(-36, 28)')
    assert page.evaluate('review.place(-36, -2, 27, Math.PI, .06)')
    expect(page.locator('#altitude')).to_have_text('Below street 2')
    vault = pixels(page)
    shot(page, 'vault')
    assert page.evaluate('review.place(-36, -1, 28, -2.35, .29)')
    shot(page, 'lightwell')

    for level, x, z, target, label, name in [
        (-1, 69.5, 36, 74.4, 'Below street', 'underpass'),
        (2, -3.4, 12, 3.2, 'Above street 2', 'skybridge'),
    ]:
        page.evaluate(f'review.flight({x}, {level * 4.2 + 1.65}, {z}, -Math.PI/2, -.3)')
        page.wait_for_function(f'review.loaded({x}, {z}) && review.loaded({target}, {z})')
        assert page.evaluate(f'review.place({x}, {level}, {z}, -Math.PI/2, .02)')
        shot(page, name + '-approach')
        advance(page, f'review.pose().x > {target}')
        expect(page.locator('#altitude')).to_have_text(label)
        assert abs(page.evaluate('review.pose().foot') - level * 4.2) < .02
        shot(page, name)
    assert ImageStat.Stat(ImageChops.difference(vault, pixels(page))).mean[0] > 5

    page.evaluate('review.flight(36, 34, 36, -Math.PI/2, -.31)')
    page.evaluate('longFrames.length = 0; review.sample()')
    advance(page, 'review.pose().x > 181', sprint=True, timeout=90000)
    profile = page.evaluate('''() => ({...review.report(), ...review.endSample(), longFrames: longFrames.length,
      longest: Math.round(Math.max(0, ...longFrames.map(f => f.duration))),
      heaviestGameScript: +Math.max(0, ...longFrames.flatMap(f => f.scripts)).toFixed(1)})''')
    shot(page, 'streaming-skyline')
    assert profile['districts'] <= 52 and profile['detail'] <= 11
    assert profile['samples'] > 70
    print(f'Live flight across two district boundaries: {profile}')


def vertical_views(page, shot):
    page.evaluate('review.flight(6.4, 24.9, 3.8, Math.PI/2, -.18)')
    page.wait_for_function('review.loaded(4, 4, 21) && review.loaded(4, 4, 26)')
    assert page.evaluate('review.place(6.35, 5, 2.12, Math.PI/2, -.15)')
    pixels(page)
    shot(page, 'switchback-stair')
    advance(page, 'review.pose().x < 1.18')
    page.evaluate('review.turn(Math.PI, .02)')
    advance(page, 'review.pose().z > 5.83')
    page.evaluate('review.turn(-Math.PI/2, .08)')
    advance(page, 'review.pose().x > 6.10')
    assert abs(page.evaluate('review.pose().foot') - 25.2) < .02
    expect(page.locator('#altitude')).to_have_text('Above street 6')

    for band_y, name in [(33.6, 'skyway'), (-33.6, 'deep-gallery')]:
        page.evaluate(f'review.flight(68, {band_y}, 36, -Math.PI/2, 0)')
        page.wait_for_function(f'review.loaded(68, 36, {band_y}) && review.loaded(76, 36, {band_y})')
        x, floor, z = page.evaluate(f'review.gate({band_y}, 1)')
        z = (z + .5) * 8
        assert page.evaluate(f'review.place({(x + .5) * 8}, {floor}, {z}, -Math.PI/2, -.02)')
        pixels(page)
        shot(page, name)
        advance(page, 'review.pose().x > 73.3')
        assert abs(page.evaluate('review.pose().foot') - floor * 4.2) < .02
    page.evaluate('review.flight(64, 56, 46, 1.07, -.46)')
    page.wait_for_function('review.report().bands >= 4')
    pixels(page)
    shot(page, 'layered-skyline')


def folded_views(page, shot):
    def toward(x, z, dx, dz):
        advance(page, f'{dx} * (review.pose().x - {x}) + {dz} * (review.pose().z - {z}) > -.13')

    for band_y, name in [(33.6, 'sky-fold'), (-33.6, 'vault-fold')]:
        page.evaluate(f'review.flight(36, {band_y}, 36, 0, -.2)')
        page.wait_for_function(f'review.loaded(36, 36, {band_y})')
        fold = page.evaluate(f'review.fold({band_y})')
        assert fold, f'No two-flight circuit in {name}'
        x, z, level, dx, dz, sx, sz, n = (fold[key] for key in ('x', 'z', 'level', 'dx', 'dz', 'sx', 'sz', 'n'))
        turn = -fold['dir'] * pi / 2
        assert page.evaluate(f'review.place({x - dx * 5.4}, {level}, {z - dz * 5.4}, {turn}, .21)')
        before = pixels(page)
        shot(page, name + '-approach')
        toward(x + dx * 8, z + dz * 8, dx, dz)
        assert abs(page.evaluate('review.pose().foot') - (level + 1) * 4.2) < .02
        assert page.evaluate('review.mapLevel()') == level + 1
        page.evaluate(f'review.turn({-fold["side"] * pi / 2}, -.11)')
        assert ImageStat.Stat(ImageChops.difference(before, pixels(page))).mean[0] > 4
        shot(page, name + '-crest')
        toward(x + dx * 8 + sx * 8 * n, z + dz * 8 + sz * 8 * n, sx, sz)
        page.evaluate(f'review.turn({turn + pi}, -.23)')
        shot(page, name + '-descent')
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
            ctx.route('**/site-locale', lambda route: route.fulfill(json={'language': 'en'}))
            page = ctx.new_page()
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.on('console', lambda message: errors.append(message.text)
                    if message.type == 'error' and ('Shader Error' in message.text or 'Strata Courts:' in message.text) else None)
            return ctx, page

        route = urljoin(args.base.rstrip('/') + '/', 'games/foldlight/')
        ctx, page = context(viewport={'width': 1280, 'height': 800})
        monitor(page)
        page.goto(route + '?seed=sun-court')
        expect(page.locator('#game')).to_have_attribute('data-state', 'ready', timeout=45000)
        pixels(page)
        shot(page, 'city-overlook')
        page.locator('#start-game').click()
        expect(page.locator('#game')).to_have_attribute('data-session', 'playing')
        expect(page.locator('#game')).to_have_attribute('data-locked', 'true')
        if args.profile_only:
            page.evaluate('review.flight(36, 34, 36, -Math.PI/2, -.31)')
            page.wait_for_function('review.report().districts >= 22')
            page.evaluate('longFrames.length = 0; review.sample()')
            advance(page, 'review.pose().x > 181', sprint=True, timeout=90000)
            profile = page.evaluate('''() => ({...review.report(), ...review.endSample(),
              longFrames: longFrames.length, heaviestGameScript: +Math.max(0, ...longFrames.flatMap(f => f.scripts)).toFixed(1),
              rawJS: performance.getEntriesByType('resource').filter(r => /\\.js$/.test(r.name) && r.name.includes('/games/foldlight/'))
                .reduce((n,r) => n+r.decodedBodySize, 0)})''')
            shot(page, 'profile-flight')
            print(f'Flight profile: {profile}')
            assert not errors, errors
            ctx.close()
            browser.close()
            return
        street = pixels(page)
        shot(page, 'street')
        assert page.evaluate(r'''() => !performance.getEntriesByType('resource').some(r =>
          /\.(glb|gltf|jpg|webp|png)(\?|$)/i.test(new URL(r.name).pathname) && r.name.includes('/games/foldlight/'))''')
        origin = page.evaluate('review.pose()')
        advance(page, f'Math.hypot(review.pose().x - {origin["x"]}, review.pose().z - {origin["z"]}) > 1')
        assert ImageStat.Stat(ImageChops.difference(street, pixels(page))).mean[0] > 1
        spatial_views(page, shot)
        vertical_views(page, shot)
        folded_views(page, shot)
        ctx.close()

        ctx, mobile = context(viewport={'width': 390, 'height': 844}, is_mobile=True,
                              has_touch=True, device_scale_factor=2)
        mobile.goto(route + 'zh/?seed=sun-court')
        expect(mobile.locator('#game')).to_have_attribute('data-state', 'ready', timeout=45000)
        mobile.locator('#start-game').tap()
        expect(mobile.locator('#game')).to_have_attribute('data-session', 'playing')
        expect(mobile.locator('#game')).to_have_attribute('data-touch', 'true')
        before = pixels(mobile)
        shot(mobile, 'mobile-street-zh')
        mobile.locator('#toggle-view').tap()
        expect(mobile.locator('#game')).to_have_attribute('data-mode', 'fly')
        assert ImageStat.Stat(ImageChops.difference(before, pixels(mobile))).mean[0] > 5
        assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth')
        shot(mobile, 'mobile-skyline-zh')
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
        pixels(fallback)
        ctx.close()
        browser.close()
    assert not errors, errors
    print('Passed: desktop and mobile pixels, vault and sky fold walks, stair towers, B1/L2 crossings, streaming flight, and local fallback.')


if __name__ == '__main__':
    main()
