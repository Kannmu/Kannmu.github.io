"""Regress Chinese default-seed Start and metric court streaming in WebGPU Chromium."""

import argparse
from contextlib import nullcontext
from importlib import import_module
import json
from math import dist
from pathlib import Path
from urllib.parse import parse_qsl, urljoin, urlsplit

from playwright.sync_api import expect, sync_playwright

smoke = import_module('strata-courts-smoke')

# Observe the real worker and the renderer's residency tag without changing
# requests, replies, scheduling, or scene state.
OBSERVE_STREAM = r'''() => {
  const stream = globalThis.strataDefaultStream = {jobs: [], uploadAfter: null, clicked: false};
  window.addEventListener('click', event => {
    if (event.isTrusted && event.target.closest('#start-game')) stream.clicked = true;
  }, {capture: true});
  const workers = new WeakMap();
  const send = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function(job, ...args) {
    if (job?.cy === 0 && Number.isInteger(job.epoch)) {
      if (!workers.has(this)) {
        const pending = new Map();
        workers.set(this, pending);
        this.addEventListener('message', ({data}) => {
          const entry = pending.get(data?.id);
          if (!entry) return;
          pending.delete(data.id);
          const {cx, cy, cz, tiles} = data.chunk ?? {};
          entry.words = cx === entry.cx && cy === entry.cy && cz === entry.cz ? tiles?.length ?? 0 : 0;
          entry.error = data.error ?? null;
        });
      }
      const entry = {cx:job.cx, cy:job.cy, cz:job.cz, id: job.id, seed: job.seed, afterClick: stream.clicked};
      workers.get(this).set(job.id, entry);
      stream.jobs.push(entry);
    }
    return send.call(this, job, ...args);
  };
  if (!globalThis.GPUQueue) return;
  const requestDevice = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = async function(...args) {
    const device = await requestDevice.apply(this, args);
    const {vendor, architecture, device: adapterId, description} = this.info;
    stream.adapter = {vendor, architecture, adapterId, description};
    return device;
  };
  const write = GPUQueue.prototype.writeTexture;
  GPUQueue.prototype.writeTexture = function(destination, data, ...args) {
    const value = write.call(this, destination, data, ...args);
    if (destination.texture.label === 'Chunk occupancy' && (data[3] & 256) && stream.jobs.some(j => j.afterClick && j.words===512 && [j.cx,j.cy,j.cz].every((v,k)=>(v&65535)===data[k]))) {
      stream.uploadAfter ??= strataSmoke.frameCount;
    }
    return value;
  };
}'''


def check_default_stream(page, base, errors):
    entry = urljoin(base.rstrip('/') + '/', 'games/strata-courts/zh/')
    url = smoke.safe_url(entry)
    response = page.goto(url, wait_until='domcontentloaded')
    assert response and response.ok, response
    expect(page.locator('html')).to_have_attribute('lang', 'zh-CN')
    assert parse_qsl(urlsplit(page.url).query, keep_blank_values=True) == [('no-pointer-lock', '')], page.url
    expect(page.locator('#seed')).to_have_value('0')

    def wait_for(condition, *, arg=None, timeout=120000):
        result = page.wait_for_function(f'''arg => {{
          const game = document.querySelector('#game');
          const failedJob = strataDefaultStream.jobs.find(job => job.error);
          if (game?.dataset.state === 'error' || strataSmoke.violations.length || failedJob)
            return {{failed: true, detail: failedJob?.error ?? game?.dataset.state}};
          return ({condition});
        }}''', arg=arg, timeout=timeout).json_value()
        assert not result.get('failed') and not errors, errors or ascii(result['detail'])
        return result

    first = wait_for("strataSmoke.frames.find(f => f.session === 'title' && f.completionMs !== null)")
    smoke.check_lit_passes(first['passes'])
    page.locator('#start-game').click()
    assert page.evaluate('strataDefaultStream.clicked'), 'Start did not receive a trusted click'
    wait_for("game.dataset.session === 'playing' && {playing: true}")

    page.keyboard.down('w')
    try:
        moved = wait_for('''strataSmoke.frames.find(f => f.session === 'playing' && f.completionMs !== null &&
          f.camera && Math.hypot(...f.camera.position.map((v, i) => v - arg[i])) > .05)''',
                         arg=first['camera']['position'], timeout=30000)
    finally:
        page.keyboard.up('w')

    print(f"Trusted Start and WebGPU camera movement: "
          f"{dist(first['camera']['position'], moved['camera']['position']):.3f} m (frame {moved['number']})", flush=True)
    page.keyboard.down('Shift'); page.keyboard.down('d')
    try:
        streamed = wait_for('''strataDefaultStream.jobs.some(job => job.afterClick && job.seed === '0' && job.words === 512) &&
      strataDefaultStream.uploadAfter !== null && strataSmoke.frames.find(f => f.session === 'playing' &&
        f.number > strataDefaultStream.uploadAfter && f.number >= arg && f.completionMs !== null)''',
                        arg=moved['number'])
    finally:
        page.keyboard.up('d'); page.keyboard.up('Shift')
    smoke.check_lit_passes(streamed['passes'])
    assert page.evaluate('strataDefaultStream.clicked'), 'Start did not receive a trusted click'
    expect(page.locator('#game')).to_have_attribute('data-state', 'ready')
    expect(page.locator('#game')).to_have_attribute('data-session', 'playing')
    smoke.assert_guards(page)
    assert not errors, errors
    print(f"PASS default seed 0, moved {dist(first['camera']['position'], moved['camera']['position']):.3f} m, "
          f"surveyed district uploaded, WebGPU frame {streamed['number']} completed", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument('--site', type=Path, help='Built site to serve on loopback')
    source.add_argument('--base', help='Base URL of the build to test')
    parser.add_argument('--chromium', help='Path to a local Chromium executable')
    args = parser.parse_args()
    site = import_module('strata-courts-capture').serve_site(args.site) if args.site else nullcontext(args.base)
    with site as base, sync_playwright() as pw:
        browser = smoke.launch_chromium(pw, args.chromium)
        try:
            with smoke.guarded_context(browser, viewport={'width': 800, 'height': 600},
                                       locale='zh-CN', reduced_motion='reduce', service_workers='block') as context:
                target = urlsplit(base)

                def route_request(route):
                    request = urlsplit(route.request.url)
                    if (request.scheme, request.netloc) != (target.scheme, target.netloc):
                        route.abort()
                    elif request.path == '/site-locale':
                        route.fulfill(json={'language': 'zh'})
                    else:
                        route.continue_()

                context.route('**/*', route_request)
                context.add_init_script(f'({OBSERVE_STREAM})();')
                page = context.new_page()
                errors = []
                smoke.watch_errors(page, errors)
                print(f'Chromium {browser.version} testing {base}', flush=True)
                try:
                    check_default_stream(page, base, errors)
                finally:
                    if errors:
                        print('Browser errors:', *errors, sep='\n', flush=True)
                    evidence = page.evaluate('''() => ({...globalThis.strataDefaultStream,
                      state: document.querySelector('#game')?.dataset.state,
                      session: document.querySelector('#game')?.dataset.session,
                      status: document.querySelector('#status')?.textContent,
                      completedFrames: globalThis.strataSmoke?.frames.filter(f => f.completionMs !== null).length
                    })''')
                    print('Stream evidence:', json.dumps(evidence), flush=True)
        finally:
            browser.close()


if __name__ == '__main__':
    main()
