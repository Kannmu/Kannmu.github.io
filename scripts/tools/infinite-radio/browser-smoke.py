"""Exercise the real Worker, MP3 decoder, Web Audio output and stage on Astro preview."""
import sys

from playwright.sync_api import expect, sync_playwright


# Observe the existing signal and real Worker; do not mock playback or the score.
PROBE = """
window.takes = [];
window.attacks = [];
const startSource = AudioBufferSourceNode.prototype.start;
AudioBufferSourceNode.prototype.start = function(at, ...args) {
  attacks.push(at);
  return startSource.call(this, at, ...args);
};
window.Worker = class extends Worker {
  constructor(...args) {
    super(...args);
    const notes = [];
    takes.push(notes);
    this.addEventListener('message', e => notes.push(...e.data.batch));
  }
};
const connect = AudioNode.prototype.connect;
AudioNode.prototype.connect = function(target, ...args) {
  if (target === this.context.destination) {
    window.clock = this.context;
    const meter = clock.createAnalyser();
    connect.call(this, meter);
    window.peak = () => {
      const values = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(values);
      return Math.max(...values.map(Math.abs));
    };
  }
  return connect.call(this, target, ...args);
};
Object.defineProperty(document, 'modelContext', { value: {
  registerTool(tool) { if (tool.name === 'infinite_radio_preview') window.preview = tool; }
}});
"""


def run(browser, base):
    page = browser.new_page(viewport={'width': 1366, 'height': 850}, color_scheme='light')
    page.set_default_timeout(10000)
    errors, requests = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('request', lambda request: requests.append(request.url))
    page.add_init_script(PROBE)
    page.route('**/site-locale', lambda route: route.fulfill(json={'language': 'en'}))
    page.route('https://pagead2.googlesyndication.com/**', lambda route: route.abort())
    page.goto(base + '/tools/infinite-radio/', wait_until='domcontentloaded')
    play = page.locator('.ir-play')
    expect(play).to_have_accessible_name('Play')
    assert not page.locator('body').inner_text().strip()
    assert page.get_by_role('button').count() == 1
    score = page.evaluate("async () => (await preview.execute({seed:'月光', limit:48})).events")
    assert len(score) == 48 and page.evaluate('!window.clock && !takes.length')
    assert not any('studio.mp3' in url for url in requests)
    key = page.keyboard.press
    key('Tab')
    expect(play).to_be_focused()
    assert play.evaluate("b => b.matches(':focus-visible') && getComputedStyle(b).outlineStyle !== 'none'")
    key('Enter')
    expect(play).to_have_accessible_name('Pause')
    page.wait_for_function('peak() > .005')
    expect(page.locator('.ir-player:visible')).to_have_count(7)
    # Each part has its own initially transparent live layer over the still.
    page.wait_for_function('''() => {
      window.painted ??= new Set();
      document.querySelectorAll('.ir-player canvas').forEach((c,i) => {
        if (!painted.has(i) && c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(x=>x)) painted.add(i);
      });
      return painted.size === 7;
    }''', polling=70)
    key('Space')
    page.wait_for_function("clock.state === 'suspended'")
    stopped = page.evaluate('clock.currentTime')
    view = page.locator('.ir-view')
    key('Tab')
    key('Tab')
    expect(view).to_be_focused()
    expect(view).to_have_accessible_name('Note waterfall')
    key('Enter')
    expect(view).to_have_accessible_name('Instrument stage')
    lanes = page.locator('.ir-lane')
    expect(lanes).to_have_count(7)
    expect(page.locator('.ir-player').first).to_be_hidden()
    frozen = page.locator('.ir-fall').inner_html()
    page.wait_for_timeout(175)
    assert page.evaluate('clock.currentTime') == stopped
    assert frozen == page.locator('.ir-fall').inner_html()
    key('Enter')
    key('Enter')
    assert frozen == page.locator('.ir-fall').inner_html()
    page.locator('.ir-play').focus()
    key('Enter')
    page.wait_for_function("clock.state === 'running' && peak() > .005")
    # Read the SVG itself, not a second invocation of the rendering code. Each
    # falling edge must point at an actual scheduled onset in its own voice.
    page.wait_for_function('''() => {
      const now = clock.getOutputTimestamp().contextTime;
      const ribbons = [...document.querySelectorAll('.ir-ribbon')];
      let count = 0, horizon = 0, witness;
      for (const [voice, svg] of ribbons.entries()) {
        const {height, bottom} = svg.getBoundingClientRect();
        for (const bar of svg.querySelectorAll('rect')) {
          const box = bar.getBoundingClientRect();
          const lead = (bottom-box.bottom)*4/height;
          if (lead <= .1) continue;
          const index = attacks.findIndex((at,i) => takes[0][i].voice === voice &&
            Math.abs(at-now-lead) < .09 && Math.abs(takes[0][i].duration-box.height*4/height) < .02);
          if (index < 0) return false;
          count++;
          horizon = Math.max(lead, horizon);
          if (voice === 1 && lead > .4 && lead < 1.6) witness = {bar, at: attacks[index]};
        }
      }
      if (count < 24 || horizon < 3.6 || !witness) return false;
      window.witness = witness;
      window.oldBars = [...document.querySelectorAll('.ir-ribbon rect')];
      return true;
    }''')
    page.wait_for_function('''() => witness.bar.classList.contains('ir-down') &&
      witness.bar.closest('.ir-lane').querySelector('.ir-keys .ir-down')''')
    assert abs(page.evaluate('clock.getOutputTimestamp().contextTime - witness.at')) < .2
    page.wait_for_function('!witness.bar.isConnected')
    page.wait_for_function("[...document.querySelectorAll('.ir-ribbon rect')].some(b=>!oldBars.includes(b))")
    assert page.evaluate('takes.length === 1 && peak() > 0')
    for _ in range(4):
        key('Tab')
    expect(page.locator('.ir-seed')).to_be_focused()
    key('Enter')
    field = page.get_by_role('textbox')
    original = field.input_value()
    assert original
    key('Backspace')
    key('Enter')
    expect(field).to_be_visible()
    field.fill('月光')
    key('Enter')
    page.wait_for_function('takes.length === 2 && takes[1].length >= 48')
    assert page.evaluate('takes[1].slice(0,48)') == score
    page.wait_for_function('oldBars.every(b=>!b.isConnected)')
    expect(view).to_have_accessible_name('Instrument stage')
    page.locator('.ir-seed').click()
    assert field.input_value() == '月光'
    key('Enter')
    page.wait_for_function('takes.length === 3 && takes[2].length >= 48')
    assert page.evaluate('takes[2].slice(0,48)') == score
    for count in range(4, 7):
        page.locator('.ir-roll').click()
        page.wait_for_function('n => takes.length === n && takes.at(-1).length >= 48', arg=count)
    assert page.evaluate('takes.at(-1).slice(0,48)') != score
    page.locator('.ir-seed').click()
    assert field.input_value() not in ('月光', original)
    key('Escape')
    page.locator('.ir-level').click()
    key('Home')
    page.wait_for_function('peak() < .00001')
    key('End')
    page.wait_for_function('peak() > .005')
    key('Escape')
    assert sum('studio.mp3' in url for url in requests) == 1
    assert not any('.onnx' in url or 'onnxruntime' in url for url in requests)
    key('Escape')
    expect(page.get_by_role('heading', name='Infinite Radio')).to_be_visible()
    page.locator('.tool-guide summary').click()
    expect(page.locator('.tool-guide li:visible')).to_have_count(3)
    page.locator('.locale-control').click()
    page.wait_for_url('**/tools/infinite-radio/zh/')
    expect(play).to_have_accessible_name('播放')
    # Resizing the snapshot viewport aborts Chromium's cross-document
    # transition. Finish navigating before switching to phone dimensions.
    page.wait_for_function('!document.activeViewTransition')
    page.set_viewport_size({'width': 390, 'height': 844})
    page.emulate_media(color_scheme='dark', reduced_motion='reduce')
    # A missing reel must be retryable, not leave a muted, inert player.
    page.route('**/studio.mp3*', lambda route: route.abort(), times=1)
    play.click()
    expect(page.locator('.ir-error')).to_contain_text('重试')
    play.click()
    expect(play).to_have_accessible_name('暂停')
    page.wait_for_function('peak() > .005')
    for i in range(7):
        instrument = page.locator('.ir-player').nth(i)
        expect(instrument).to_be_in_viewport(ratio=.98)
        instrument.click()
        expect(instrument).to_have_attribute('aria-pressed', 'true')
        expect(instrument).to_be_in_viewport(ratio=.98)
        key('Escape')
        expect(instrument).to_be_focused()
    page.locator('.ir-player').nth(3).click()
    expect(view).to_have_accessible_name('音符瀑布')
    view.click()
    expect(view).to_have_accessible_name('乐器舞台')
    expect(page.locator('.ir-back')).to_be_hidden()
    expect(lanes.nth(3)).to_have_accessible_name('三角钢琴')
    lanes.nth(3).click()
    expect(lanes.nth(3)).to_have_attribute('aria-pressed', 'true')
    assert lanes.nth(3).bounding_box()['width'] > 2*lanes.first.bounding_box()['width']
    for i in range(7):
        expect(lanes.nth(i)).to_be_in_viewport(ratio=.98)
    key('Escape')
    expect(lanes.nth(3)).to_have_attribute('aria-pressed', 'false')
    view.click()
    expect(page.locator('.ir-player').nth(3)).to_have_attribute('aria-pressed', 'true')
    key('Escape')
    page.locator('.ir-menu').click()
    page.locator('#navBurger').click()
    page.locator('a[href="/zh/tools/"]').first.click()
    page.wait_for_url('**/zh/tools/')
    assert not errors, errors
    page.close()
    print('Passed live audio, stage, timed waterfall, seed replay, keyboard, mobile, retry and locale navigation.')


if __name__ == '__main__':
    with sync_playwright() as pw:
        chromium = pw.chromium.launch()
        run(chromium, (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:4321').rstrip('/'))
        chromium.close()
