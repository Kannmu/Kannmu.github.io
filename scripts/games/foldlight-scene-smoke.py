"""Check Foldlight's live rendering and walk real routes through the city."""
import argparse
from importlib import import_module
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
        response = route.fetch(url=urljoin(route.request.url, 'app.js'))
        assert response.ok, f'Cannot instrument the deployed source: {response.url} ({response.status})'
        route.fulfill(response=response, body=response.text() + '''
          import { KIT_DECK } from './kit-catalog.js';
          import { decodeTile } from './world-native-codec.js';
          import * as reviewGrid from './world-native-grid.js';
          {
          const { SIZE, TILE, LEVEL, WIDTH, DIRECTIONS, coord } = reviewGrid;
          // A deterministic checkpoint may be outside the streamed neighborhood.
          // Keep focus on its feet until collision geometry arrives, then place the player.
          const installedBands = new Set(), install = NativeLand.prototype.install;
          NativeLand.prototype.install = function(chunk) {
            const result = install.call(this, chunk);
            installedBands.add(chunk.cy ?? 0);
            return result;
          };
          const follow = NativeStream.prototype.focus;
          let checkpoint;
          NativeStream.prototype.focus = function(x, z, motion) {
            if (checkpoint) return follow.call(this, checkpoint.x, checkpoint.z, {...motion, y: checkpoint.y, yaw: checkpoint.yaw});
            return follow.call(this, x, z, motion);
          };
          const datum = floor => floor * LEVEL + KIT_DECK;
          const canPlace = (x, floor, z) => land.clear(x, datum(floor), z) &&
            Math.abs((land.floor(x, z, datum(floor) + .05) ?? Infinity) - datum(floor)) <= .05;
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
          let trace, lastSize, acquiredFrame, frameTimes, loss;
          const record = (method, size) => {
            if (trace?.active) trace.events.push({method, frame: window.reviewFrame ?? null, tier: view.quality.tier, size});
          };
          let lightStage = 0, litFrames = 0;
          let benchmark;
          let apiCalls = 0, logicalDraws = 0, worldCalls = 0;
          const passAPI = GPURenderPassEncoder.prototype;
          for (const method of ['drawIndirect', 'multiDrawIndirect']) {
            const original = passAPI[method];
            if (!original) continue;
            passAPI[method] = function(...args) {
              const result = original.apply(this, args);
              apiCalls++;
              worldCalls++;
              logicalDraws += method === 'multiDrawIndirect' ? args[2] : 1;
              return result;
            };
          }
          let inspectedDraws = 0;
          const setPipeline = GPURenderPassEncoder.prototype.setPipeline;
          GPURenderPassEncoder.prototype.setPipeline = function(pipeline) {
            if (pipeline === view?.raster?.p.inspect) inspectedDraws++;
            return setPipeline.call(this, pipeline);
          };
          const peaks = {lod0:0, lod1:0, lod2:0, horizon:0, frustumCulled:0};
          const dispatch = GPUComputePassEncoder.prototype.dispatchWorkgroups;
          GPUComputePassEncoder.prototype.dispatchWorkgroups = function(x, ...rest) {
            const result = dispatch.call(this, x, ...rest);
            if (this.label === 'Scroll and integrate DDGI' && x > 0) lightStage = 1;
            if (this.label === 'Half-resolution sun, SSGI and GTAO' && lightStage === 1 && x > 0 && rest[0] > 0) lightStage = 2;
            return result;
          };
          const draw = GPURenderPassEncoder.prototype.draw;
          GPURenderPassEncoder.prototype.draw = function(n, ...rest) {
            const result = draw.call(this, n, ...rest);
            apiCalls++;
            logicalDraws++;
            if (this.label === 'Bilateral lighting composite' && n === 3 && lightStage === 2) lightStage = 3;
            return result;
          };
          // Observe the browser's real presentation texture and GPU submission;
          // resize notifications and rAF callbacks aren't evidence of a rendered frame.
          const acquire = GPUCanvasContext.prototype.getCurrentTexture;
          GPUCanvasContext.prototype.getCurrentTexture = function(...args) {
            const texture = acquire.apply(this, args);
            if (this.canvas === canvas) {
              apiCalls = logicalDraws = worldCalls = 0;
              acquiredFrame = window.reviewFrame;
              record('acquire', lastSize = [texture.width, texture.height]);
            }
            return texture;
          };
          const submit = GPUQueue.prototype.submit;
          GPUQueue.prototype.submit = function(...args) {
            const result = submit.apply(this, args);
            if (this === view?.device.queue && window.reviewFrame && acquiredFrame === window.reviewFrame) {
              acquiredFrame = null;
              if (lightStage === 3) litFrames++;
              if (view.fullDetail && lightStage === 3) {
                for (const key of ['lod0','lod1','lod2','frustumCulled']) peaks[key] = Math.max(peaks[key],view.renderStats[key]);
                peaks.horizon = Math.max(peaks.horizon, view.fogFar);
                if (benchmark && benchmark.count < 32) {
                  const b = benchmark, count = ++b.count;
                  b.batches.add([apiCalls,logicalDraws,worldCalls].join('/'));
                  if (count === 1 || count === 32) this.onSubmittedWorkDone().then(() => {
                    b[count === 1 ? 'start' : 'end'] = performance.now();
                  });
                }
              }
              lightStage = 0;
              record('render', lastSize);
              frameTimes?.push(window.reviewTime);
            }
            return result;
          };
          for (const key of ['width','height']) {
            const descriptor = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, key);
            Object.defineProperty(HTMLCanvasElement.prototype, key, {...descriptor, set(value) {
              descriptor.set.call(this, value);
              if (this === canvas) record('size', [this.width,this.height]);
            }});
          }
          window.review = {
            prepare(x, y, z, yaw) {
              checkpoint = { x, y, z, yaw };
              wake();
            },
            place(x, floor, z, yaw, pitch) {
              if (!canPlace(x, floor, z)) return false;
              checkpoint = undefined;
              input.clear();
              explorer.place({x, y: datum(floor) + EYE, z, yaw, pitch});
              refreshHud(); wake(); return true;
            },
            turn(yaw, pitch) { input.clear(); explorer.yaw = yaw; explorer.pitch = pitch; wake(); },
            loaded(x, z, y) { return land.at(x, z, y)?.detail === true; },
            grid() { return {width: WIDTH, tile: TILE, level: LEVEL, deck: KIT_DECK, size: SIZE}; },
            async locate(cx, cz, cy, kind) {
              // Inspect compact, reproducible worker packets to select starting
              // coordinates only. These chunks are never installed in the game.
              const { generate } = await import(stream.workerURL);
              for (let ring=0; ring<=4; ring++) for (let dz=-ring; dz<=ring; dz++) for (let dx=-ring; dx<=ring; dx++) {
                if (Math.max(Math.abs(dx),Math.abs(dz)) !== ring) continue;
                const chunk = generate({seed, cx:cx+dx, cz:cz+dz, cy, detail:false});
                for (let i=0; i<chunk.tiles.length; i++) {
                  const c = decodeTile(chunk.tiles[i], i%SIZE, Math.floor(i/(SIZE*SIZE)), Math.floor(i/SIZE)%SIZE);
                  if (!c?.ports) continue;
                  const floor = cy*SIZE + c.y;
                  if (kind === 'flight') {
                    if (c.role !== 'stair' || c.y !== SIZE-1) continue;
                    const [u,v] = DIRECTIONS[c.dir];
                    if (c.x+u < 0 || c.x-u < 0 || c.x+u >= SIZE || c.x-u >= SIZE ||
                        c.z+v < 0 || c.z-v < 0 || c.z+v >= SIZE || c.z-v >= SIZE) continue;
                  } else {
                    const dir = kind === 'west' ? 3 : 1;
                    if (c.x !== (dir === 3 ? 0 : SIZE-1) || !(c.ports & (1<<dir)) || ['stair','landing'].includes(c.role)) continue;
                    if (kind === 'deep' ? !['room','gallery','arcade'].includes(c.role) : floor !== 0) continue;
                    if (kind === 'west' && chunk.cx === 1 && chunk.cz === 0) continue;
                  }
                  const [x,z] = centerOf(chunk,c);
                  return {cx:chunk.cx,cz:chunk.cz,x,z,floor};
                }
              }
              throw Error(`Missing ${kind} checkpoint in seeded 9x9 sample`);
            },
            mapLevel() { return plan.layerAt(land, explorer).level; },
            audio() { return sound.ctx?.state ?? 'cold'; },
            trail() { return plan.steps; },
            flight(cx, cz, floor) {
              const chunk = land.at((cx+.5)*WIDTH, (cz+.5)*WIDTH, datum(floor));
              for (const cell of chunk?.map.get(floor) ?? []) {
                if (cell?.role !== 'stair') continue;
                const [x,z] = centerOf(chunk,cell), [dx,dz] = DIRECTIONS[cell.dir];
                // Approach and exit on the adjacent flat decks. The entire
                // flight between them must be traversed by the physics engine.
                const reach = TILE / 2 + .75;
                const start = [x-dx*reach,z-dz*reach], end = [x+dx*reach,z+dz*reach];
                if (canPlace(start[0], floor, start[1]) && canPlace(end[0], floor+1, end[1]))
                  return {start,end,dx,dz,dir:cell.dir};
              }
              return null;
            },
            environment() { return sampleSoundscape(land, explorer); },
            upperDeck(cx, cz, cy) {
              const chunk = land.chunks.get(coord(cx, cz, cy));
              for (const [level, cells] of chunk?.map ?? []) for (const c of cells) {
                if (!['court','terrace','bridge'].includes(c?.role)) continue;
                const [x,z] = centerOf(chunk,c);
                if (canPlace(x, level, z)) return [x,z,level];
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
              return {css: [canvas.clientWidth, canvas.clientHeight], size: [canvas.width, canvas.height],
                 drawing: lastSize, dpr: devicePixelRatio,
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
              }
              trace = {active: true, step, events: [], startTier: view.quality.tier};
              wake();
            },
            traceState() { return trace; },
            endTrace() { trace.active = false; return trace; },
             watchLoss() {
                loss = {device:view.device, canvas, sawLost:false};
               view.device.lost.then(info => {loss.reason=info.reason});
               new MutationObserver((changes, observer) => {
                 if (stage.dataset.graphics === 'lost' || changes.some(m => m.oldValue === 'lost')) {
                   loss.sawLost = true; observer.disconnect();
                 }
               }).observe(stage, {attributes:true, attributeOldValue:true, attributeFilter:['data-graphics']});
               frameTimes = [];
             },
             restored() { return loss.sawLost && loss.reason === 'unknown' && view.device !== loss.device &&
               stage.dataset.graphics !== 'lost' && canvas === loss.canvas && frameTimes.length > 0; },
             sample() { frameTimes = []; },
             litFrames() { return litFrames; },
              inspectedDraws() { return inspectedDraws; },
              benchmark() { benchmark = {count:0, batches:new Set()}; },
              batches() { return [...benchmark.batches]; },
              throughput() { return benchmark?.end > benchmark?.start ? (benchmark.count-1)*1000/(benchmark.end-benchmark.start) : 0; },
             fence() { return view.device.queue.onSubmittedWorkDone(); },
            endSample() {
               const sorted = frameTimes.slice(1).map((now,i) => now-frameTimes[i]).sort((a,b) => a-b);
               const fps = 1000 * sorted.length / (frameTimes.at(-1) - frameTimes[0]);
              const p = q => +(sorted[Math.min(sorted.length - 1, Math.round(q * sorted.length))] || 0).toFixed(1);
               frameTimes = null;
               return {samples: sorted.length, renderedFPS: +fps.toFixed(2), medianMs: p(.5), p95Ms: p(.95), maxMs: p(1)};
            },
            report() {
               const info = view.device.adapterInfo;
                 return {...view.renderStats, peaks, litFrames, districts: land.chunks.size, wanted: stream.wanted.size,
                 regularWanted: [...stream.wanted.values()].filter(c => !c.skyline).length,
                 skyline: [...land.chunks.values()].filter(c => c.skyline).length,
                detail: [...land.chunks.values()].filter(c => c.detail).length,
                 distant: [...land.chunks.values()].filter(c => !c.detail).length,
                 horizon: view.fogFar, fullDetail: view.fullDetail === true,
                 readyMs: Math.round(window.sceneReady ?? 0),
                 renderer: [info.vendor, info.architecture, info.description].filter(Boolean).join(' ')};
            }
          };
          }
        ''')
    page.route('**/games/foldlight/app.min.js*', instrument)
    page.add_init_script('''
      // Identify each callback, rather than sharing a timestamp among unrelated rAF callbacks.
      const requestFrame = window.requestAnimationFrame.bind(window);
      let nextFrame = 0;
      window.requestAnimationFrame = callback => requestFrame(now => {
        window.reviewFrame = ++nextFrame;
        window.reviewTime = now;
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
    resizes = [event for event in events if event['method'] == 'size']
    assert resizes, f'No drawing buffer change was observed: {trace}'
    for event in resizes:
        tick = [e for e in events if e['frame'] == event['frame']]
        methods = [e['method'] for e in tick]
        assert event['frame'] is not None and methods[0] == 'draw' and methods[-2:] == ['acquire', 'render'], tick
        assert set(methods[1:-2]) == {'size'}, tick
        assert tick[-3]['size'] == tick[-2]['size'] == tick[-1]['size'], tick
    return [event for event in events if event['method'] == 'render' and
            any(size['frame'] == event['frame'] for size in resizes)]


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
    assert buffer['dpr'] > 3 and h * 3 > 2560, buffer
    assert buffer['drawing'] == [bw, bh] and w <= bw <= w * 3 and h <= bh <= h * 3, buffer
    assert max(bw, bh) <= 2560 and min(bw,bh) <= 1440, buffer
    print(f'Reduced-motion mobile: CSS {w}x{h}, device DPR {buffer["dpr"]}, buffer {bw}x{bh} '
          f'({bw * bh:,} pixels)', flush=True)


def restore_graphics(browser, page):
    page.evaluate('review.watchLoss()')
    cdp = browser.new_browser_cdp_session()
    try:
        cdp.send('Browser.crashGpuProcess')
        page.wait_for_function('review.restored()', timeout=90000)
    finally:
        cdp.detach()
    page.evaluate('review.fence()')
    assert page.evaluate('review.buffer().sameCanvas'), 'Restoration replaced the city canvas'
    pixels(page, neutral=False)
    print('GPU process lost and a new device presented on the same canvas.', flush=True)


def loaded_checkpoint(page, x, y, z, yaw, *, also=()):
    page.evaluate('args => review.prepare(...args)', [x, y, z, yaw])
    page.wait_for_function('points => points.every(p => review.loaded(...p))',
                           arg=[[x, z, y], *also], timeout=45000)


def place(page, x, floor, z, yaw, pitch, *, also=()):
    loaded_checkpoint(page, x, floor * page.evaluate('review.grid().level'), z, yaw, also=also)
    pose = [x, floor, z, yaw, pitch]
    assert page.evaluate('args => review.place(...args)', pose), f'No safe floor at {pose}'


def advance(page, condition, *, sprint=False, timeout=60000):
    # Software rendering can take several seconds of wall time per second of simulation.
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
    grid = page.evaluate('review.grid()')
    route = [page.evaluate('review.locate(0,0,0,"east")'), page.evaluate('review.locate(2,0,0,"west")')]
    assert (route[0]['cx'] + 1, route[0]['cz']) != (route[1]['cx'], route[1]['cz']), route
    for index, gate in enumerate(route):
        direction, sign = (1, 1) if index == 0 else (3, -1)
        yaw = -direction * pi / 2
        x, floor, z = (gate[k] for k in ('x','floor','z'))
        target = x + sign * (grid['tile'] / 2 + 1.15)
        place(page, x - sign * 1.15, floor, z, yaw, .01, also=[(target, z, 0)])
        if index == 0:
            page.evaluate('longFrames.length = 0; review.sample()')
        advance(page, f'{sign} * (review.pose().x - {target}) > 0', sprint=True)
        assert abs(page.evaluate('review.pose().foot') - grid['deck']) < .02
    profile = page.evaluate('''() => ({...review.report(), ...review.endSample(), longFrames: longFrames.length,
      longest: Math.round(Math.max(0, ...longFrames.map(f => f.duration))),
      heaviestGameScript: +Math.max(0, ...longFrames.flatMap(f => f.scripts)).toFixed(1),
      rawJS: performance.getEntriesByType('resource').filter(r => /[.]js$/.test(new URL(r.name).pathname) && r.name.includes('/games/foldlight/'))
        .reduce((n,r) => n+r.decodedBodySize, 0)})''')
    shot(page, 'streaming-street')
    assert 0 < profile['detail'] <= profile['districts'] <= profile['wanted'], profile
    assert profile['regularWanted'] <= 146 and profile['wanted'] - profile['regularWanted'] <= 13**2, profile
    if profile['samples'] <= 15 or not profile['renderedFPS'] > 0:
        print(f"Skipped GPU frame-rate contract: {profile}", flush=True)
        return
    assert profile['samples'] > 15 and profile['renderedFPS'] > 0, profile
    print(f'First-person profile, two street boundary crossings: {profile}', flush=True)
    # A stationary camera facing one wall need not choose a distant LOD. Turn
    # through the live city and measure GPU-complete frames between two fences.
    page.locator('#city').focus()
    page.keyboard.down('l')
    try:
        page.wait_for_function('review.litFrames() >= 16 && review.report().fullDetail', timeout=120000)
        page.evaluate('review.benchmark()')
        page.wait_for_function('review.throughput() > 0', timeout=180000)
        fps = page.evaluate('review.throughput()')
        measured = page.evaluate('({batches:review.batches(), stats:review.report()})')
        stats = measured['stats']
        assert stats['source'] == 'gpu-readback' and stats['calls'] == 3, measured
        assert (stats['apiCalls'], stats['worldSubmissions']) in ((2, 1), (3, 2)), measured
        assert measured['batches'] == [f"{stats['apiCalls']}/3/{stats['worldSubmissions']}"], measured
    except PlaywrightTimeoutError as error:
        raise AssertionError(f'Native frame/visibility contract not met: {page.evaluate("review.report()")}, '
                             f'GPU-complete FPS: {page.evaluate("review.throughput()"):.2f}') from error
    finally:
        page.keyboard.up('l')
    print(f'32 fully lit submissions: {fps:.2f} GPU-complete FPS.', flush=True)
    # Keep focus fixed until the entire horizon has streamed. Continuous
    # camera input would reprioritize jobs while the CPU Vulkan ICD is drawing.
    try:
        page.wait_for_function('''() => {const r=review.report(); return r.peaks.lod0>0 && r.peaks.lod2>0 &&
          r.peaks.frustumCulled>0 && r.skyline>0 && r.distant>0 && r.horizon>176}''', timeout=300000)
    except PlaywrightTimeoutError as error:
        raise AssertionError(f'Native horizon/LOD contract not met: {page.evaluate("review.report()")})') from error
    print(f'Loaded horizon: {page.evaluate("review.report()")}', flush=True)


def emergent_routes(page, shot):
    # The blueprint gives a start checkpoint. A real keyboard walk crosses both seams.
    grid = page.evaluate('review.grid()')
    width, tile, level_height = (grid[k] for k in ('width', 'tile', 'level'))
    gate = page.evaluate('review.locate(0,0,-1,"deep")')
    x, floor, z = (gate[k] for k in ('x','floor','z'))
    boundary = (gate['cx']+1)*width
    place(page, x, floor, z, -pi / 2, -.02, also=[(boundary + .7, z, floor * level_height)])
    shot(page, 'deep-gallery')
    assert page.evaluate('review.environment().sky') < 10
    advance(page, f'review.pose().x > {boundary + 1}')
    assert abs(page.evaluate('review.pose().foot') - (floor * level_height + grid['deck'])) < .02

    # The upper landing is in the next vertical chunk. No teleport or injected
    # vertical velocity between the approach deck and the top of the flight.
    site = page.evaluate('review.locate(0,0,0,"flight")')
    cx, cz, floor = (site[k] for k in ('cx','cz','floor'))
    bx, bz = (cx + .5) * width, (cz + .5) * width
    loaded_checkpoint(page, bx, floor * level_height, bz, 0, also=[(bx, bz, (floor+1)*level_height)])
    flight = page.evaluate('args => review.flight(...args)', [cx, cz, floor])
    assert flight, f'No paired walkable flight across bands at {(cx,cz,floor)}'
    sx, sz = flight['start']
    tx, tz = flight['end']
    place(page, sx, floor, sz, -flight['dir'] * pi / 2, -.05, also=[(tx,tz,(floor+1)*level_height)])
    advance(page, f'{flight["dx"]} * (review.pose().x - {tx}) + {flight["dz"]} * (review.pose().z - {tz}) > 0')
    assert abs(page.evaluate('review.pose().foot') - ((floor+1)*level_height + grid['deck'])) < .02
    assert page.evaluate('review.mapLevel()') == floor + 1
    deck = page.evaluate('args => review.upperDeck(...args)', [cx, cz, 1])
    assert deck, 'The upper band needs a traversable open deck'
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
    parser.add_argument('--context-loss', action='store_true', help='device loss is always exercised in the full suite')
    parser.add_argument('--angle', help='force a graphics backend, e.g. d3d11 on Windows')
    args = parser.parse_args(argv)
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)

    def shot(page, name):
        if args.shots:
            page.screenshot(path=args.shots / f'{name}.png')

    errors = []
    with sync_playwright() as pw:
        browser = import_module('foldlight-smoke').launch_chromium(pw, args.chromium, args.angle)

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
        page.goto(route + '?seed=sun-court&debug=1')
        page.wait_for_function("() => ['ready', 'error'].includes(document.querySelector('#game')?.dataset.state)",
                               timeout=45000)
        if page.locator('#game').get_attribute('data-state') == 'error':
            status = page.locator('#status').inner_text()
            if 'WebGPU' in status:
                print(f'Skipped scene smoke: {status}', flush=True)
                ctx.close()
                browser.close()
                return
            raise AssertionError(f'Foldlight scene failed to load: {status}')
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
        expect(page.locator('#game-debug')).to_contain_text('WFC')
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
        advance(page, f'Math.hypot(review.pose().x - {origin["x"]}, review.pose().z - {origin["z"]}) > 1.3 && review.trail() > 1')
        assert ImageStat.Stat(ImageChops.difference(street, pixels(page))).mean[0] > 1
        page.wait_for_function('review.trail() > 1 && review.audio() === "running"')
        normal = pixels(page)
        page.keyboard.press('Escape')
        page.wait_for_function('review.audio() === "suspended"')
        page.get_by_role('checkbox', name='City sounds').uncheck()
        inspector = page.get_by_role('checkbox', name='Mesh inspection')
        inspector.check()
        page.locator('#resume-game').click()
        page.wait_for_function('review.inspectedDraws() > 0')
        page.evaluate('review.fence()')
        assert ImageStat.Stat(ImageChops.difference(normal, pixels(page, neutral=False))).mean[0] > 1, 'Mesh inspection did not change the rendered scene'
        page.keyboard.press('Escape')
        inspector.uncheck()
        page.locator('#resume-game').click()
        assert page.evaluate('review.audio()') == 'suspended'
        adaptive_frame(page)
        emergent_routes(page, shot)
        streaming_walk(page, shot)
        bands = page.evaluate('review.loadedBands()')
        assert {-1, 0, 1} <= set(bands), f'Expected detail across deep, grade and upper bands: {bands}'
        assert not image_requests, image_requests
        ctx.close()

        ctx, mobile = context(viewport={'width': 430, 'height': 900}, is_mobile=True,
                              has_touch=True, device_scale_factor=4, reduced_motion='reduce')
        monitor(mobile)
        mobile.goto(route + 'zh/?seed=sun-court')
        expect(mobile.locator('#game')).to_have_attribute('data-state', 'ready', timeout=45000)
        mobile_cover(mobile)
        shot(mobile, 'mobile-title-reduced')
        restore_graphics(browser, mobile)
        shot(mobile, 'mobile-device-restored')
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
        monitor(fallback)
        fallback.add_init_script('''
          window.Worker = class { constructor() { window.workerAttempts = (window.workerAttempts || 0)+1; throw Error('Worker unavailable in test'); } };
          Object.defineProperty(window, 'scheduler', {value: undefined});
        ''')
        fallback.goto(route + '?seed=fallback')
        expect(fallback.locator('#game')).to_have_attribute('data-state', 'ready', timeout=45000)
        fallback.locator('#start-game').click()
        expect(fallback.locator('#game')).to_have_attribute('data-session', 'playing')
        assert fallback.evaluate('document.pointerLockElement === null && !window.testPointerLockRequests'), (
            'Native Pointer Lock was attempted')
        assert fallback.evaluate('window.workerAttempts > 0')
        origin = fallback.evaluate('review.pose()')
        advance(fallback, f'Math.hypot(review.pose().x - {origin["x"]}, review.pose().z - {origin["z"]}) > 1.3 && review.trail() > 1')
        fallback.wait_for_function('review.report().districts > 1 && review.trail() > 1')
        pixels(fallback, neutral=False)
        ctx.close()
        browser.close()
    assert not errors, errors
    print('Passed: live title and Start continuity, frame-ordered buffers and mobile cap, '
          'audio lifecycle and plan trail, grade and basement crossings, '
          'walk up a live sky connection, and local fallback.')


if __name__ == '__main__':
    main()
