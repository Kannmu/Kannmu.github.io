"""Check Foldlight's live rendering and walk real routes through the city."""
import argparse
from io import BytesIO
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from math import pi
import re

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
          const canPlace = (x, floor, z) => land.clear(x, floor * LEVEL, z) &&
            Math.abs((land.floor(x, z, floor * LEVEL + .1) ?? Infinity) - floor * LEVEL) <= .05;
          const centerOf = (chunk, {x, z}) => [chunk.cx * WIDTH + (x + .5) * TILE, chunk.cz * WIDTH + (z + .5) * TILE];
          const coverPose = () => {
            const {x, y, z, yaw, pitch, cameraX, cameraY, cameraZ} = explorer;
            return {x, y, z, yaw, pitch, cameraX, cameraY, cameraZ};
          };
          const opacity = () => {
            let value = 1;
            for (let element = canvas; element; element = element.parentElement) value *= getComputedStyle(element).opacity;
            return value;
          };
          const canvasFades = () => {
            for (let element = canvas; element; element = element.parentElement) {
              if (element.getAnimations().some(animation => animation.effect?.getKeyframes().some(key => 'opacity' in key))) return true;
            }
            return false;
          };
          let trace, loseContext;
          window.review = {
            prepare(x, y, z, yaw) {
              checkpoint = { x, y, z, yaw };
              wake();
            },
            place(x, floor, z, yaw, pitch) {
              if (!canPlace(x, floor, z)) return false;
              checkpoint = undefined;
              input.clear();
              explorer.place({x, y: floor * LEVEL + EYE, z, yaw, pitch});
              refreshHud(); wake(); return true;
            },
            turn(yaw, pitch) { input.clear(); explorer.yaw = yaw; explorer.pitch = pitch; wake(); },
            loaded(x, z, y) { return land.at(x, z, y)?.detail === true; },
            grid() { return {width: WIDTH, tile: TILE, level: LEVEL}; },
            gate(x, z, y, d, floor) {
              const edge = (d === 1 || d === 2) ? SIZE - 1 : 0;
              for (const [level, cells] of land.at(x, z, y)?.map ?? []) {
                if (floor !== undefined && level !== floor) continue;
                const gate = cells.find(c => c && (d & 1 ? c.x : c.z) === edge && c.ports & (1 << d));
                if (gate) return [Math.floor(x / WIDTH) * WIDTH + (gate.x + .5) * TILE, level,
                  Math.floor(z / WIDTH) * WIDTH + (gate.z + .5) * TILE];
              }
            },
            mapLevel() { return plan.layerAt(land, explorer).level; },
            audio() { return sound.ctx?.state ?? 'cold'; },
            trail() { return plan.steps; },
            skySite() {
              for (let ring = 0; ring < 6; ring++) for (let cz = -ring; cz <= ring; cz++) for (let cx = -ring; cx <= ring; cx++) {
                if (Math.max(Math.abs(cx), Math.abs(cz)) === ring && skyBandPresent(seed, cx, cz)) return [cx, cz];
              }
              return null;
            },
            coreRoute(cx, cz, floor) {
              const chunk = land.at((cx + .5) * WIDTH, (cz + .5) * WIDTH, floor * LEVEL);
              const core = chunk?.map.get(floor)?.find(c => c?.kind === 'core' && !c.cap);
              if (!core) return null;
              const [x, z] = centerOf(chunk, core), [dx, dz] = DIRECTIONS[core.dir];
              return [[2.12,1.65],[2.12,6.86],[5.86,6.86],[5.86,1.65]].map(([u,v]) =>
                [x - dz * (u - 4) - dx * (v - 4), z + dx * (u - 4) - dz * (v - 4)]);
            },
            environment() { return sampleSoundscape(land, explorer); },
            skyDeck(cx, cz) {
              const chunk = land.chunks.get(coord(cx, cz, 1));
              for (const [level, cells] of chunk?.map ?? []) for (const c of cells) {
                if (c?.kind === 'deck' && canPlace(...[centerOf(chunk,c)[0], level, centerOf(chunk,c)[1]])) return [...centerOf(chunk,c), level];
              }
              return null;
            },
            loadedBands() { return [...installedBands].sort((a,b) => a-b); },
            pose() { return {x: explorer.x, y: explorer.y, z: explorer.z, yaw: explorer.yaw, foot: explorer.footY}; },
            stop() { explorer.stop(); wake(); },
            watchStart() {
              this.start = {};
              startButton.addEventListener('click', () => { this.start.before = {pose: coverPose(), opacity: opacity()}; },
                {capture: true, once: true});
              startButton.addEventListener('click', () => {
                this.start.after = {pose: coverPose(), opacity: opacity(), fades: canvasFades()};
              }, {once: true});
            },
            buffer() {
              const gl = view.renderer.getContext();
              return {css: [canvas.clientWidth, canvas.clientHeight], size: [canvas.width, canvas.height],
                drawing: [gl.drawingBufferWidth, gl.drawingBufferHeight], dpr: devicePixelRatio,
                tier: view.quality.tier, sameCanvas: $('city') === canvas, opacity: opacity()};
            },
            traceDraws(step = 0) {
              if (!trace) {
                for (const method of ['resize', 'draw']) {
                  const original = view[method];
                  view[method] = function(...args) {
                    if (!trace.active) return original.apply(this, args);
                    if (method === 'draw' && trace.step) args[0] = trace.now = (trace.now ?? args[0]) + trace.step;
                    trace.events.push({method, frame: window.reviewFrame ?? null, tier: this.quality.tier});
                    return original.apply(this, args);
                  };
                }
                for (const method of ['setDrawingBufferSize', 'render']) {
                  const original = view.renderer[method];
                  view.renderer[method] = function(...args) {
                    const result = original.apply(this, args);
                    if (trace.active) trace.events.push({method, frame: window.reviewFrame ?? null, tier: view.quality.tier,
                      size: [canvas.width, canvas.height]});
                    return result;
                  };
                }
              }
              trace = {active: true, step, events: [], startTier: view.quality.tier};
              wake();
            },
            traceState() { return trace; },
            endTrace() { trace.active = false; return trace; },
            loseGraphics() {
              loseContext = view.renderer.getContext().getExtension('WEBGL_lose_context');
              if (!loseContext) return false;
              loseContext.loseContext();
              return true;
            },
            restoreGraphics() { loseContext.restoreContext(); },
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
                skyline: [...land.chunks.values()].filter(c => c.skyline).length,
                horizon: view.scene.fog.far,
                shadows: view.renderStats?.shadowCalls ?? 0,
                readyMs: Math.round(window.sceneReady ?? 0),
                draws: view.renderer.info.render.calls, triangles: view.renderer.info.render.triangles,
                scale: +view.scale.toFixed(2), renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'unreported'};
            }
          };
        ''')
    page.route('**/games/foldlight/app.js*', instrument)
    page.add_init_script('''
      // Identify each callback, rather than sharing a timestamp among unrelated rAF callbacks.
      const requestFrame = window.requestAnimationFrame.bind(window);
      let nextFrame = 0;
      window.requestAnimationFrame = callback => requestFrame(now => {
        window.reviewFrame = ++nextFrame;
        try { callback(now); }
        finally { window.reviewFrame = null; }
      });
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
    image = Image.open(BytesIO(page.screenshot(clip=box, scale='css'))).convert('RGB')
    w, h = image.size
    region = image.crop((w // 8, h // 4, w * 7 // 8, h * 3 // 4)).resize((100, 72))
    luminance = region.convert('L')
    assert ImageStat.Stat(luminance).stddev[0] > 7, 'The rendered city is blank or has too little contrast'
    if neutral:
        # Count strongly saturated pixels, not the warm cast from indirect light.
        colored = sum(max(rgb) - min(rgb) > 48 for rgb in region.getdata())
        assert colored < luminance.width * luminance.height * .025, f'{colored} colored samples in the white city'
    return luminance


def wait_frames(page, count=10):
    page.evaluate('''count => new Promise(resolve => {
      const next = () => --count > 0 ? requestAnimationFrame(next) : resolve();
      requestAnimationFrame(next);
    })''', count)


def wait_for_pan(page, yaw, angle):
    page.wait_for_function('''([yaw, angle]) => {
      const delta = review.pose().yaw - yaw;
      return Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) >= angle;
    }''', arg=[yaw, angle], timeout=30000)


def start_from_live_cover(page, shot):
    page.bring_to_front()
    page.wait_for_function("document.hasFocus() && !matchMedia('(prefers-reduced-motion: reduce)').matches")
    expect(page.locator('#game')).to_have_attribute('data-session', 'title')
    motion = page.locator('#cover-motion')
    expect(motion).to_have_role('button')
    expect(motion).to_have_attribute('aria-pressed', 'true')
    before = pixels(page, neutral=False)
    wait_for_pan(page, page.evaluate('review.pose().yaw'), .08)
    difference = ImageStat.Stat(ImageChops.difference(before, pixels(page, neutral=False))).mean[0]
    assert difference > .7, f'Title yaw changed without visibly redrawing the city: {difference:.2f}'
    shot(page, 'city-title')

    motion.press('Space')
    expect(motion).to_have_attribute('aria-pressed', 'false')
    paused = page.evaluate('review.pose()')
    wait_frames(page)
    assert page.evaluate('review.pose()') == paused, 'The paused cover continued moving'
    motion.press('Space')
    expect(motion).to_have_attribute('aria-pressed', 'true')
    wait_for_pan(page, paused['yaw'], .015)

    # Capture on either side of the same real click, not two Playwright calls separated by another pan tick.
    page.evaluate('review.watchStart()')
    page.locator('#start-game').click()
    expect(page.locator('#game')).to_have_attribute('data-session', 'playing')
    change = page.evaluate('review.start')
    assert change['before']['pose'] == change['after']['pose'], f'Start changed the title camera pose: {change}'
    assert change['before']['opacity'] == change['after']['opacity'] == 1, change
    assert not change['after']['fades'], 'The city canvas or one of its ancestors faded during Start'
    expect(page.locator('#start-game')).to_be_hidden()
    presentation = page.evaluate('review.buffer()')
    assert presentation['sameCanvas'] and presentation['opacity'] == 1, presentation
    print(f'Live cover: {difference:.2f} mean luma difference; Start preserved the exact pose and canvas', flush=True)


def assert_draw_order(trace):
    events = trace['events']
    resizes = [event for event in events if event['method'] == 'setDrawingBufferSize']
    assert resizes, f'No drawing buffer change was observed: {trace}'
    for event in resizes:
        tick = [e for e in events if e['frame'] == event['frame']]
        methods = [e['method'] for e in tick]
        assert event['frame'] is not None and methods == ['draw', 'setDrawingBufferSize', 'render'], tick
        assert tick[1]['size'] == tick[2]['size'], tick
    return resizes


def viewport_frames(page):
    original = page.viewport_size
    sizes = [page.evaluate('review.buffer().size')]
    for viewport in [{'width': 960, 'height': 688}, original]:
        old = page.evaluate('review.buffer()')
        page.evaluate('review.traceDraws()')
        page.set_viewport_size(viewport)
        page.wait_for_function('''([w, h, bw, bh]) => {
          const events = review.traceState().events;
          const {css, size} = review.buffer();
          return events.some(e => e.method === 'resize') && events.some(e => e.method === 'render' &&
            e.size[0] === size[0] && e.size[1] === size[1]) && css[0] === w && css[1] === h &&
            (size[0] !== bw || size[1] !== bh);
        }''', arg=[viewport['width'], viewport['height'], *old['size']], timeout=30000)
        trace = page.evaluate('review.endTrace()')
        assert_draw_order(trace)
        sizes.append(page.evaluate('review.buffer().size'))
    print(f'Viewport buffers in frame order: {sizes}', flush=True)


def adaptive_frame(page):
    old = page.evaluate('review.buffer()')
    assert 0 <= old['tier'] < 3, f'No room to exercise a downshift: {old}'
    page.locator('#city').focus()
    # Drive a real change of camera pose and give only CityView.draw a controlled slow cadence.
    page.evaluate('review.traceDraws(80)')
    page.keyboard.down('l')
    try:
        page.wait_for_function('''() => {
          const {events, startTier} = review.traceState();
          return events.some(e => e.method === 'render' && e.tier > startTier);
        }''', timeout=45000)
    finally:
        page.keyboard.up('l')
        trace = page.evaluate('review.endTrace()')
    transitions = [e for e in assert_draw_order(trace) if e['tier'] > trace['startTier']]
    assert transitions and transitions[0]['tier'] == trace['startTier'] + 1, trace
    assert transitions[0]['size'][0] < old['size'][0] and transitions[0]['size'][1] < old['size'][1], transitions
    page.evaluate('review.stop()')
    print(f'Adaptive buffer on one draw tick: tier {old["tier"]} -> {transitions[0]["tier"]}, '
          f'{old["size"]} -> {transitions[0]["size"]}', flush=True)


def mobile_cover(page):
    page.bring_to_front()
    page.wait_for_function("document.hasFocus() && matchMedia('(prefers-reduced-motion: reduce)').matches")
    expect(page.locator('#game')).to_have_attribute('data-session', 'title')
    before = page.evaluate('review.pose()')
    wait_frames(page)
    assert page.evaluate('review.pose()') == before, 'Cover moved despite reduced motion'

    buffer = page.evaluate('review.buffer()')
    w, h = buffer['css']
    bw, bh = buffer['size']
    assert buffer['dpr'] > 3 and w * h * 9 > 3_145_728, buffer
    assert buffer['drawing'] == [bw, bh] and w <= bw <= w * 3 and h <= bh <= h * 3, buffer
    assert bw * bh <= 3_145_728, buffer
    print(f'Reduced-motion mobile: CSS {w}x{h}, device DPR {buffer["dpr"]}, buffer {bw}x{bh} '
          f'({bw * bh:,} pixels)', flush=True)


def restore_graphics(page):
    if not page.evaluate('review.loseGraphics()'):
        print('Skipped WebGL restoration: WEBGL_lose_context is unavailable.', flush=True)
        return
    game = page.locator('#game')
    expect(game).to_have_attribute('data-graphics', 'lost', timeout=30000)
    page.evaluate('review.traceDraws()')
    page.evaluate('review.restoreGraphics()')
    expect(game).not_to_have_attribute('data-graphics', 'lost', timeout=45000)
    trace = page.evaluate('review.endTrace()')
    assert any(event['method'] == 'render' for event in trace['events']), trace
    assert page.evaluate('review.buffer().sameCanvas'), 'Restoration replaced the city canvas'
    pixels(page, neutral=False)
    print('Restored the original WebGL canvas and verified nonblank pixels.', flush=True)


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


def streaming_walk(page, shot):
    # Use the same seeded street gate walks on both builds. Placement only
    # sets the starting checkpoints; a real Shift+W traverses each boundary.
    width = page.evaluate('review.grid().width')
    route = [(0, 1, 1), (2, 3, -1)]  # district X, gate direction, sign of travel
    for index, (district, direction, sign) in enumerate(route):
        yaw = -direction * pi / 2
        x, z = (district + .5) * width, width / 2
        loaded_checkpoint(page, x, 0, z, yaw)
        gate = page.evaluate('args => review.gate(...args)', [x, z, 0, direction, 0])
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
    assert profile['districts'] <= 126 and profile['detail'] <= 11, profile
    assert profile['skyline'] > 0 and profile['horizon'] > 176, profile
    assert profile['samples'] > 15, profile
    print(f'First-person profile, two street boundary crossings: {profile}', flush=True)


def emergent_routes(page, shot):
    # The blueprint gives a start checkpoint. A real keyboard walk crosses both seams.
    grid = page.evaluate('review.grid()')
    width, tile, level_height = (grid[k] for k in ('width', 'tile', 'level'))
    mid = width / 2
    y = -8 * level_height
    loaded_checkpoint(page, mid, y, mid, -pi / 2, also=[(1.5 * width, mid, y)])
    gate = page.evaluate('args => review.gate(...args)', [mid, mid, y, 1])
    assert gate, 'No port on the deep eastern boundary'
    x, floor, z = gate
    place(page, x + 1.5, floor, z, -pi / 2, -.02, also=[(width + .7, z, floor * level_height)])
    shot(page, 'deep-gallery')
    assert page.evaluate('review.environment().sky') < 10
    advance(page, f'review.pose().x > {width + 1}')
    assert abs(page.evaluate('review.pose().foot') - floor * level_height) < .02

    site = page.evaluate('review.skySite()')
    assert site, 'No sparse sky district in the seed sample'
    cx, cz = site
    floor = 5
    bx, bz = (cx + .5) * width, (cz + .5) * width
    loaded_checkpoint(page, bx, floor * level_height, bz, 0, also=[(bx, bz, (floor + 1) * level_height)])
    route = page.evaluate('args => review.coreRoute(...args)', [cx, cz, floor])
    assert route, 'The sky connection did not expose a through core'
    from math import atan2, hypot
    start = route[0]
    place(page, start[0], floor, start[1], 0, -.10, also=[(start[0], start[1], (floor + 1) * level_height)])
    for (px, pz), (tx, tz) in zip(route, route[1:]):
        dx, dz = tx - px, tz - pz
        distance = hypot(dx, dz)
        page.evaluate('yaw => review.turn(yaw, .05)', atan2(-dx, -dz))
        advance(page, f'{dx} * (review.pose().x - {tx}) + {dz} * (review.pose().z - {tz}) > {-distance * .11}')
    assert abs(page.evaluate('review.pose().foot') - (floor + 1) * level_height) < .02
    deck = page.evaluate('args => review.skyDeck(...args)', [cx, cz])
    assert deck, 'The upper band needs a traversable deck'
    x, z, floor = deck
    place(page, x, floor, z, .46, .14)
    pixels(page, neutral=False)
    shot(page, 'sky-deck')


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('--chromium')
    parser.add_argument('--shots', type=Path)
    parser.add_argument('--profile-only', action='store_true')
    parser.add_argument('--context-loss', action='store_true', help='also exercise WebGL context restoration')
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
        ctx, page = context(viewport={'width': 1280, 'height': 800},
                            device_scale_factor=1 if args.profile_only else 1.5)
        monitor(page)
        worker_urls, image_requests = [], []
        page.on('worker', lambda worker: worker_urls.append(worker.url))
        page.on('request', lambda request: image_requests.append(request.url)
                if '/games/foldlight/' in request.url and (request.resource_type == 'image'
                    or urlsplit(request.url).path.lower().endswith(('.glb', '.gltf', '.obj', '.fbx'))) else None)
        page.goto(route + '?seed=sun-court')
        expect(page.locator('#game')).to_have_attribute('data-state', 'ready', timeout=45000)
        assert page.evaluate('review.audio()') == 'cold', 'The cover must not start audio'
        if args.profile_only:
            shot(page, 'city-title')
            page.locator('#start-game').click()
            expect(page.locator('#game')).to_have_attribute('data-session', 'playing')
        else:
            start_from_live_cover(page, shot)
            viewport_frames(page)
        expect(page.locator('#game')).to_have_attribute('data-locked', 'false')
        expect(page.locator('#render-perf')).to_be_visible()
        expect(page.locator('#render-calls')).to_have_text(re.compile(r'^\d'))
        expect(page.locator('#render-triangles')).to_have_text(re.compile(r'^\d'))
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
        page.wait_for_function('review.trail() > 1 && review.audio() === "running"')
        page.keyboard.press('Escape')
        page.wait_for_function('review.audio() === "suspended"')
        page.get_by_role('checkbox', name='City sounds').uncheck()
        page.locator('#resume-game').click()
        assert page.evaluate('review.audio()') == 'suspended'
        adaptive_frame(page)
        emergent_routes(page, shot)
        streaming_walk(page, shot)
        bands = page.evaluate('review.loadedBands()')
        assert {-1, 0, 1} <= set(bands) and max(bands) == 1, f'Unexpected streamed bands: {bands}'
        assert not image_requests, image_requests
        ctx.close()

        ctx, mobile = context(viewport={'width': 430, 'height': 900}, is_mobile=True,
                              has_touch=True, device_scale_factor=4, reduced_motion='reduce')
        monitor(mobile)
        mobile.goto(route + 'zh/?seed=sun-court')
        expect(mobile.locator('#game')).to_have_attribute('data-state', 'ready', timeout=45000)
        mobile_cover(mobile)
        shot(mobile, 'mobile-title-reduced')
        if args.context_loss:
            restore_graphics(mobile)
            shot(mobile, 'mobile-context-restored')
        mobile.locator('#start-game').tap()
        expect(mobile.locator('#game')).to_have_attribute('data-session', 'playing')
        expect(mobile.locator('#game')).to_have_attribute('data-touch', 'true')
        mobile.locator('#toggle-map').tap()
        expect(mobile.locator('#stage-atlas')).to_be_visible()
        expect(mobile.locator('#bearing-value')).not_to_have_text('')
        expect(mobile.locator('#render-perf')).to_be_visible()
        expect(mobile.locator('#render-triangles')).to_have_text(re.compile(r'^\d'))
        panel, atlas = (mobile.locator(selector).bounding_box() for selector in ('#render-perf', '#stage-atlas'))
        assert panel['y'] + panel['height'] <= atlas['y'], (panel, atlas)
        before = pixels(mobile)
        shot(mobile, 'mobile-street-zh')
        bearing = mobile.locator('#bearing-value').inner_text()
        cdp = ctx.new_cdp_session(mobile)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': 260, 'y': 425}]})
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': 360, 'y': 395}]})
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        expect(mobile.locator('#bearing-value')).not_to_have_text(bearing)
        # A real look may reveal more of the colored sky than the initial street view.
        assert ImageStat.Stat(ImageChops.difference(before, pixels(mobile, neutral=False))).mean[0] > 4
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
        pixels(fallback, neutral=False)
        ctx.close()
        browser.close()
    assert not errors, errors
    print('Passed: live title and Start continuity, frame-ordered buffers and mobile cap, '
          'audio lifecycle and plan trail, grade and basement crossings, '
          'walk up a live sky connection, and local fallback.')


if __name__ == '__main__':
    main()
