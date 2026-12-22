"""Play the built bilingual game in Chromium. No production debug hooks."""
import argparse
import struct
from pathlib import Path
from playwright.sync_api import sync_playwright

# Only replace the display clock during the two complete runs. A parallel flight
# using the same fixed-step rules supplies keyboard decisions, never page state.
COURSE = """async steer => {
  const {step,newFlight,rings,END} = await import('/games/skyloom/flight.mjs');
  const sim = newFlight(), native = window.requestAnimationFrame;
  let frames = [], held = false;
  window.requestAnimationFrame = cb => frames.push(cb);
  try {
    document.querySelector('#start').click();
    for (let i=0; i<=Math.ceil(END*10)+1; i++) {
      for (const cb of frames.splice(0)) cb(1000+i*100);
      if (sim.time >= END) continue;
      const up = steer && sim.y > rings[sim.next]?.y;
      if (held !== up) {
        document.activeElement.dispatchEvent(new KeyboardEvent(up ? 'keydown' : 'keyup',
          {code:'Space', bubbles:true}));
        held = up;
      }
      for (let tick=0; tick<12; tick++) step(sim,held);
    }
  } finally { window.requestAnimationFrame = native; }
  return [sim.hits,sim.score];
}"""


def check(browser, args, mobile):
    slug = 'touch' if mobile else 'desk'
    size = (360, 800) if mobile else (1280, 800)
    page = browser.new_page(viewport=dict(zip(('width', 'height'), size)), has_touch=mobile,
                            is_mobile=mobile, reduced_motion='reduce')
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(args.origin + '/') else r.abort())
    page.add_init_script("""Element.prototype.requestPointerLock = undefined;
      window.voices = 0;
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function(...args) {
        window.voices++; return start.apply(this,args);
      };""")
    key = page.keyboard.press
    loc = page.locator

    def state(name):
        assert loc('#game').get_attribute('data-state') == name, errors

    def capture(name):
        if args.frames:
            page.screenshot(path=args.frames / f'{slug}-{name}.png')

    page.goto(args.origin + '/games/skyloom/' + ('zh/' if mobile else ''))
    loc('#start:enabled').wait_for()
    state('title')
    # The art must be painted by the time the start button becomes usable.
    assert loc('#scroll').evaluate("el => el.getContext('2d').getImageData(5,5,1,1).data[2] > 0")
    assert not loc('script[src*="adsbygoogle"]').count()
    assert page.evaluate('voices === 0')
    capture('title')
    loc('#themeToggle').click()
    assert loc('html').get_attribute('data-theme') == 'dark'
    loc('[data-site-sound]').click()
    if mobile:
        loc('#start').tap()
        session = page.context.new_cdp_session(page)
        session.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': 130, 'y': 555}]})
        page.wait_for_timeout(300)
        session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        loc('#pause').tap()
        state('pause')
        loc('#resume').tap()
    else:
        loc('#start').focus()
        key('Enter')
        page.keyboard.down('Space')
        page.wait_for_timeout(300)
        page.keyboard.up('Space')
        key('Escape')
        state('pause')
        key('Tab')
        assert page.evaluate('document.activeElement.id === "resume"')
        key('Enter')
    state('play')
    assert page.evaluate('voices === 0')
    loc('[data-site-sound]').click()
    page.wait_for_function('voices > 0')
    page.mouse.move(160, 360)
    page.mouse.down()
    page.wait_for_timeout(240)
    page.mouse.up()
    capture('play')
    key('p')
    state('pause')
    capture('pause')
    key('Escape')
    state('play')
    page.evaluate("window.dispatchEvent(new Event('blur'))")
    state('pause')
    for _ in range(3):
        key('Tab')
    assert page.evaluate('document.activeElement.id === "quit"')
    key('Enter')
    state('title')
    loc('.locale-control').click()
    lang = 'en' if mobile else 'zh-CN'
    page.wait_for_url('**/games/skyloom/' + ('' if mobile else 'zh/'))
    assert loc('html').get_attribute('lang') == lang
    capture('translation')
    loc('#back').click()
    page.wait_for_url('**/games/' if mobile else '**/zh/games/')
    card = loc('#game-skyloom')
    card.scroll_into_view_if_needed()
    card.locator('img').evaluate('el => el.decode()')
    capture('directory')
    card.locator('a').click()
    loc('#start:enabled').wait_for()
    # Wait for the initial observer and reduced-motion title to settle.
    page.evaluate('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))')
    if not mobile:
        loc('#themeToggle').click()
    hits, score = page.evaluate(COURSE, mobile)
    state('end')
    assert loc('#count').text_content() == f'{hits} / 36'
    assert int(''.join(c for c in loc('#total').text_content() if c.isdigit())) == score
    assert loc('#status').text_content() == ('Daybreak' if mobile else '长夜未尽')
    capture('ending')
    before = page.evaluate('voices')
    loc('#echo').click()
    assert loc('#echo').get_attribute('aria-pressed') == 'true'
    if mobile:
        page.wait_for_function('n => voices > n', arg=before)
        capture('music')
    loc('#echo').click()
    assert loc('#echo').get_attribute('aria-pressed') == 'false'
    with page.expect_download() as download:
        loc('#save').click()
    png = download.value.path().read_bytes()
    assert png[:8] == b'\x89PNG\r\n\x1a\n' and struct.unpack('>II', png[16:24]) == (1920, 1080)
    if args.frames:
        download.value.save_as(args.frames / f'{slug}-scroll.png')
    loc('#retry').click()
    state('play')
    assert loc('#score').text_content() == '0'
    page.reload()
    assert loc('#title .best b').text_content() == loc('#panel .best b').text_content() != ''
    assert not errors, errors
    print(slug, lang, hits, 'rings,', score, 'points, PNG', len(png), 'bytes')
    page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('origin')
    parser.add_argument('--frames', type=Path)
    args = parser.parse_args()
    args.origin = args.origin.rstrip('/')
    if args.frames:
        args.frames.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chromium')
        for mobile in (False, True):
            check(browser, args, mobile)
        browser.close()
