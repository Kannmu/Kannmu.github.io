"""Exercise the real Worker, MP3 decoder, Web Audio output and stage on Astro preview."""
import sys

from playwright.sync_api import expect, sync_playwright


# Observe the existing signal and real Worker; do not mock playback or the score.
PROBE = """
// Isolate Web Audio measurements from the site guide and navigation clicks.
localStorage.setItem('kannmu-ui-sound-muted', 'true');
window.takes = [];
window.attacks = [];
window.cancelled = [];
const startTimes = new WeakMap();
const stopSource = AudioBufferSourceNode.prototype.stop;
AudioBufferSourceNode.prototype.stop = function(at) {
  const start = startTimes.get(this);
  // During a switch, even notes less than one fade length away must stop
  // before their scheduled onset. Ignore normal releases at the note end.
  if (start > this.context.currentTime + .005 && at <= this.context.currentTime + .321 &&
      at < start) cancelled.push(at - this.context.currentTime);
  return stopSource.call(this, at);
};
window.workers = 0;
window.progress = [];
const startSource = AudioBufferSourceNode.prototype.start;
AudioBufferSourceNode.prototype.start = function(at, ...args) {
  attacks.at(-1).push(at);
  startTimes.set(this, at);
  return startSource.call(this, at, ...args);
};
window.Worker = class extends Worker {
  constructor(...args) {
    super(...args);
    workers++;
    this.jobs = new Map();
    this.addEventListener('message', ({data}) => {
      if (data.percent) progress.push(data.percent);
      if (data.batch) this.jobs.get(data.id)?.push(...data.batch);
      this.jobs.delete(data.id);
    });
  }
  postMessage(data, ...args) {
    if (!data.close && !data.preview) {
      if (data.seed !== undefined) { takes.push([]); attacks.push([]); }
      this.jobs.set(data.id, takes.at(-1));
    }
    return super.postMessage(data, ...args);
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
  registerTool(tool) { if (tool.name === (location.pathname.includes('/infinite-jazz/') ? 'infinite_jazz_preview' : 'infinite_radio_preview')) window.preview = tool; }
}});
"""


def dock(page):
    page.wait_for_function('''() => {
      const play = document.querySelector('.ir-play').getBoundingClientRect();
      const rects = [...document.querySelectorAll('.ir-play,.ir-controls button')]
        .map(b => b.getBoundingClientRect()).filter(b => b.width).sort((a,b) => a.left-b.left);
      return Math.abs(play.left + play.width/2 - innerWidth/2) < 1 && play.bottom > innerHeight-55 &&
        rects.length >= 6 && rects.at(-1).right - rects[0].left <= 460 &&
        rects.every((r,i) => r.left >= 0 && r.right <= innerWidth && r.width >= 34 &&
          Math.abs((r.top+r.bottom-play.top-play.bottom)/2) < 1 && (!i || rects[i-1].right+2 <= r.left));
    }''')


def check_samples(browser, base):
    page = browser.new_page()
    page.goto(base + '/tools/infinite-radio/', wait_until='domcontentloaded')
    # Decode every indexed file, including rare articulations and the upper
    # register. Use a different device rate from the 44.1 kHz source.
    page.evaluate("""async () => {
      const {default: voices, bank} = await import('./samples.mjs');
      const data = new ArrayBuffer(bank.bytes);
      for (const part of bank.parts) {
        const response = await fetch('./recordings/' + part.file);
        new Uint8Array(data, part.offset, part.bytes).set(new Uint8Array(await response.arrayBuffer()));
      }
      const ctx = new OfflineAudioContext(2, 1, 48000);
      for (const [voice, rows] of voices.entries()) {
        for (const [key, velocity, short, offset, length, start, end] of rows) {
          const audio = await ctx.decodeAudioData(data.slice(offset, offset + length));
          if (end > audio.duration || audio.duration < .08 ||
              ([0, 3, 4].includes(voice) && audio.numberOfChannels !== 2)) {
            throw Error('Invalid recording at ' + offset);
          }
          for (let channel = 0; channel < audio.numberOfChannels; channel++) {
            const x = audio.getChannelData(channel);
            let peak = 0;
            for (const value of x) peak = Math.max(peak, Math.abs(value));
            if (!(peak > .01 && peak < 1)) throw Error('Invalid peak at ' + offset);
            if (end && Math.abs(x[Math.round(start*48000)] - x[Math.round(end*48000)]) > .055) {
              throw Error('Loop discontinuity at ' + offset);
            }
          }
        }
      }
    }""")
    page.close()


def check_mix(browser, base):
    # Render one short gate, a dense chord and its tail through the real
    # sampler, room and compressor. Offline rendering avoids device gain.
    page = browser.new_page()
    page.goto(base + '/tools/infinite-radio/', wait_until='domcontentloaded')
    levels = page.evaluate("""async () => {
      const { createRadio, createRecordings } = await import('./audio.mjs');
      const rate = 48000, ctx = new OfflineAudioContext(2, 4*rate, rate);
      ctx.resume = async () => {};
      ctx.close = async () => {};
      const gate = {seconds:0, voice:3, pitch:60, velocity:90, duration:.005};
      const chord = [36,36,52,60,67,48,65].map((pitch, voice) =>
        ({seconds:1, voice, pitch, velocity:112, duration:.35}));
      const done = Promise.withResolvers();
      const radio = createRadio(ctx, {
        ready:done.resolve, failed:done.reject, buffering() {}, recordings:createRecordings(),
        pull:async () => [gate, ...chord, {...gate, seconds:8}],
      });
      radio.level(1);
      await radio.start('mix', () => {});
      await done.promise;
      const start = radio.performance().events[0].at;
      const audio = await ctx.startRendering();
      radio.close();
      function rms(channel, from, to) {
        const x = audio.getChannelData(channel).subarray(Math.round((start+from)*rate), Math.round((start+to)*rate));
        return Math.sqrt(x.reduce((sum,v)=>sum+v*v,0)/x.length);
      }
      return [0,1].map(channel => {
        let peak = 0;
        for (const v of audio.getChannelData(channel)) peak = Math.max(peak, Math.abs(v));
        return [peak, rms(channel, .01, .05), rms(channel, .06, .12),
          rms(channel, 1, 1.3), rms(channel, 3.2, 3.5)];
      });
    }""")
    for peak, onset, release, chord, tail in levels:
        assert .05 < peak < 1 and onset > .003 and .0001 < release < onset, levels
        assert chord > .01 and tail < .001, levels
    page.close()


def run(browser, base, jazz=False):
    tool = 'infinite-jazz' if jazz else 'infinite-radio'
    model = 'jazz' if jazz else 'continuo'
    size = '11.1 MB' if jazz else '26.2 MB'
    voices = [0, 1, 2, 3, 4, 6] if jazz else list(range(7))
    page = browser.new_page(viewport={'width': 1366, 'height': 850}, color_scheme='light')
    page.set_default_timeout(20000)
    errors, requests = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('request', lambda request: requests.append(request.url))
    page.add_init_script(PROBE)
    page.route('**/site-locale', lambda route: route.fulfill(json={'language': 'en'}))
    page.route('https://pagead2.googlesyndication.com/**', lambda route: route.abort())
    page.goto(base + f'/tools/{tool}/', wait_until='domcontentloaded')
    play = page.locator('.ir-play')
    bar = page.locator('.ir-loading progress')
    expect(play).to_have_accessible_name('Play')
    expect(bar).to_be_hidden()
    back = page.locator('.kt-title .kt-nav-link')
    expect(back).to_have_accessible_name('All tools')
    expect(back).to_have_attribute('href', '/tools/')
    expect(back).to_be_in_viewport(ratio=1)
    expect(page.locator('#siteHeader')).to_be_visible()
    expect(page.locator('.ir-hint')).to_contain_text(size)
    key = page.keyboard.press
    back.focus()
    key('Tab')
    key('Enter')
    expect(page.locator('.tool-guide li:visible')).to_have_count(3)
    key('Escape')
    key('Tab')
    expect(play).to_be_focused()
    page.wait_for_function('workers === 1')
    assert not any('.bin' in url or '.wasm' in url for url in requests)
    score = page.evaluate("async () => (await preview.execute({seed:'月光', limit:48})).events")
    assert len(score) == 48 and page.evaluate('!window.clock && !takes.length')
    expect(bar).to_be_hidden()
    assert not any('/recordings/' in url or ('/infinite-radio/' in url and '.webp' in url) for url in requests)
    expect(play).to_be_focused()
    assert play.evaluate("b => b.matches(':focus-visible') && getComputedStyle(b).outlineStyle !== 'none'")
    key('Enter')
    expect(play).to_have_accessible_name('Pause', timeout=20000)
    dock(page)
    expect(back).to_be_in_viewport(ratio=1)
    expect(page.locator('#siteHeader')).to_be_hidden()
    expect(bar).to_be_hidden()
    expect(bar).to_have_attribute('value', '100')
    assert page.evaluate('progress.at(-1) === 100 && workers === 1')
    assert 0 < sum('/recordings/' in url for url in requests) < 60
    page.evaluate('ids => window.voiceIds = ids', voices)
    expect(page.locator('.ir-player')).to_have_count(len(voices))
    assert page.evaluate('''() => [...document.querySelectorAll('.ir-player img')].every((img, i) =>
      !!img.getAttribute("src") === takes[0].some(n => n.voice === voiceIds[i]))''')
    for _ in range(2):
        key('Tab')
    expect(page.locator('.ir-seed')).to_be_focused()
    key('Enter')
    field = page.get_by_role('textbox')
    original = field.input_value()
    assert original
    field.fill('6')
    key('Enter')
    page.wait_for_function('takes.length === 2 && attacks[1].length >= 12')
    page.wait_for_function('peak() > .005')
    # The model decides which of the parts actually enter this take.
    page.wait_for_function('''() => {
      window.painted ??= new Set();
      const voices = new Set(takes[1].map(n=>n.voice));
      const players = [...document.querySelectorAll('.ir-player')];
      if (!players.every((p,i) => p.hidden !== voices.has(voiceIds[i]))) return false;
      players.forEach((p,i) => {
        const c = p.querySelector('canvas');
        if (!p.hidden && !painted.has(i) && c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(x=>x)) painted.add(i);
      });
      return painted.size >= 1;
    }''', polling=70)
    play.focus()
    key('Space')
    page.wait_for_function("clock.state === 'suspended'")
    stopped = page.evaluate('clock.currentTime')
    view = page.locator('.ir-view')
    for _ in range(4):
        key('Tab')
    expect(view).to_be_focused()
    expect(view).to_have_accessible_name('Note waterfall')
    key('Enter')
    expect(view).to_have_accessible_name('Instrument stage')
    expect(back).to_be_in_viewport(ratio=1)
    lanes = page.locator('.ir-lane')
    expect(lanes).to_have_count(len(voices))
    expect(lanes.last).to_have_accessible_name('Alto saxophone')
    if jazz:
        assert not any('cello' in url or '/assets/continuo-' in url for url in requests)
    expect(page.locator('.ir-player').first).to_be_hidden()
    frozen = page.locator('.ir-fall').inner_html()
    page.wait_for_timeout(175)
    assert page.evaluate('clock.currentTime') == stopped
    assert frozen == page.locator('.ir-fall').inner_html()
    # A preview interleaved with a live station must leave its KV cache intact.
    assert page.evaluate("async () => (await preview.execute({seed:'月光', limit:48})).events") == score
    assert page.evaluate('clock.currentTime') == stopped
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
          const index = attacks[1].findIndex((at,i) => takes[1][i].voice === voiceIds[voice] &&
            Math.abs(at-now-lead) < .09 && Math.abs(takes[1][i].duration-box.height*4/height) < .025);
          if (index < 0) return false;
          count++;
          horizon = Math.max(lead, horizon);
          if (lead > .4 && lead < 1.6 && takes[1][index].duration < 2) witness = {bar, at: attacks[1][index]};
        }
      }
      if (count < 4 || horizon < 3.6 || !witness) return false;
      window.witness = witness;
      window.oldBars = [...document.querySelectorAll('.ir-ribbon rect')];
      return true;
    }''')
    page.wait_for_function('''() => witness.bar.classList.contains('ir-down') &&
      witness.bar.closest('.ir-lane').querySelector('.ir-keys .ir-down')''')
    assert abs(page.evaluate('clock.getOutputTimestamp().contextTime - witness.at')) < .2
    page.wait_for_function('!witness.bar.isConnected')
    page.wait_for_function("[...document.querySelectorAll('.ir-ribbon rect')].some(b=>!oldBars.includes(b))")
    assert page.evaluate('takes.length === 2 && peak() > 0')
    assert page.evaluate('attacks[1].every((at,i)=>Math.abs(at-attacks[1][0]-takes[1][i].seconds) < .001)')
    for _ in range(2):
        key('Tab')
    expect(page.locator('.ir-seed')).to_be_focused()
    key('Enter')
    assert field.input_value() == '6'
    key('Backspace')
    key('Enter')
    expect(field).to_be_visible()
    field.fill('月光')
    key('Enter')
    page.wait_for_function('takes.length === 3 && takes[2].length >= 48')
    assert page.evaluate('takes[2].slice(0,48)') == score
    page.wait_for_function('oldBars.every(b=>!b.isConnected)')
    expect(view).to_have_accessible_name('Instrument stage')
    page.locator('.ir-seed').click()
    assert field.input_value() == '月光'
    key('Enter')
    page.wait_for_function('takes.length === 4 && takes[3].length >= 48')
    assert page.evaluate('takes[3].slice(0,48)') == score
    for count in range(5, 8):
        page.locator('.ir-roll').click()
        page.wait_for_function('n => takes.length === n && takes.at(-1).length >= 12 && attacks.at(-1).length', arg=count)
    assert page.evaluate('cancelled.length > 0 && cancelled.every(delay => delay <= .005)')
    assert page.evaluate('takes.at(-1).slice(0,12)') != score[:12]
    page.locator('.ir-seed').click()
    assert field.input_value() not in ('月光', original)
    key('Escape')
    page.locator('.ir-level').click()
    key('Home')
    page.wait_for_function('peak() < .00001')
    key('End')
    page.wait_for_function('peak() > .005')
    key('Escape')
    samples = [url for url in requests if '/recordings/' in url]
    assert 0 < len(samples) == len(set(samples)) <= 60
    assert page.evaluate('workers === 1')
    assert sum('.wasm' in url.split('?')[0][-5:] for url in requests) == 1
    chunks = [url for url in requests if f'/assets/{model}-' in url]
    assert len(chunks) == len(set(chunks)) == 2
    assert sum(url.endswith('.bin') for url in chunks) == 1
    assert sum(url.endswith('.wasm') for url in chunks) == 1
    assert not any('/runtime/ort/' in url for url in requests)
    key('Escape')
    expect(page.get_by_role('heading', name='Infinite Jazz' if jazz else 'Infinite Radio')).to_be_visible()
    page.locator('.tool-guide summary').click()
    expect(page.locator('.tool-guide li:visible')).to_have_count(3)
    page.locator('.locale-control').click()
    page.wait_for_url(f'**/tools/{tool}/zh/')
    expect(play).to_have_accessible_name('播放')
    # Resizing the snapshot viewport aborts Chromium's cross-document
    # transition. Finish navigating before switching to phone dimensions.
    page.wait_for_function('!document.activeViewTransition')
    page.set_viewport_size({'width': 390, 'height': 844})
    page.emulate_media(color_scheme='dark', reduced_motion='reduce')
    expect(back).to_have_accessible_name('全部工具')
    expect(back).to_have_attribute('href', '/zh/tools/')
    expect(back).to_be_in_viewport(ratio=1)
    # A corrupt model must fail closed. Never fall back to scripted music.
    page.route(f'**/assets/{model}-*.bin', lambda route: route.fulfill(body=b'bad'), times=1)
    play.click()
    page.wait_for_function('workers === 1 && !document.querySelector(".ir-play").hasAttribute("aria-busy")')
    expect(page.locator('.ir-error')).to_contain_text('重试')
    expect(bar).to_be_hidden()
    assert page.evaluate('!attacks.flat().length')
    # Hold the model, then a recording range. The player must not
    # claim to be ready while either download or the opening buffer is pending.
    held, bank = [], []
    page.route(f'**/assets/{model}-*.bin', lambda route: held.append(route), times=1)
    page.route('**/recordings/*.bin', lambda route: bank.append(route), times=1)
    bar.evaluate('''bar => {
      window.readings = [];
      new MutationObserver(() => readings.push(bar.value)).observe(bar, {attributeFilter: ['value']});
    }''')
    play.click()
    expect(bar).to_have_accessible_name('正在加载模型')
    expect(bar).to_be_in_viewport(ratio=1)
    expect(page.locator('.ir-bytes')).to_contain_text('/ ' + size)
    assert bar.evaluate('b => b.value < 85 && b.parentElement.innerText.includes(b.value + "%")')
    expect(back).to_be_in_viewport(ratio=1)
    page.set_viewport_size({'width': 740, 'height': 320})
    assert page.evaluate('''() => document.querySelector('.ir-loading').getBoundingClientRect().bottom <
      document.querySelector('.site-header__inner').getBoundingClientRect().top''')
    page.set_viewport_size({'width': 390, 'height': 844})
    held[0].continue_()
    expect(bar).to_have_accessible_name('正在准备乐器', timeout=20000)
    # Even with the bank stalled we can finish generating the first four seconds.
    expect(bar).to_have_attribute('value', '95', timeout=20000)
    assert page.evaluate('takes.at(-1).at(-1).seconds >= 4 && !attacks.flat().length')
    # Fail one actual sample request. Keep the verified model and other
    # instrument ranges on retry, including when a batch is still in flight.
    missing = bank[0].request.url
    bank[0].abort()
    expect(page.locator('.ir-error')).to_contain_text('重试')
    expect(bar).to_be_hidden()
    assert page.evaluate('!attacks.flat().length')
    downloads = len([url for url in requests if f'/assets/{model}-' in url or '.wasm' in url])
    play.click()
    expect(play).to_have_accessible_name('暂停', timeout=20000)
    expect(bar).to_be_hidden()
    readings = page.evaluate('readings')
    split = readings.index(95) + 1
    assert readings[:split] == sorted(readings[:split]) and readings[0] == 0
    assert readings[split:] == sorted(readings[split:]) and readings[-1] == 100
    assert page.evaluate('workers === 2')
    assert len([url for url in requests if f'/assets/{model}-' in url or '.wasm' in url]) == downloads
    assert requests.count(missing) >= 2
    expect(page.locator('#ir-phase')).to_have_text('正在生成音乐')
    page.wait_for_function('peak() > .005')
    dock(page)
    for instrument in page.locator('.ir-player:visible').all():
        expect(instrument).to_be_in_viewport(ratio=.98)
        instrument.click()
        expect(instrument).to_have_attribute('aria-pressed', 'true')
        expect(instrument).to_be_in_viewport(ratio=.98)
        dock(page)
        key('Escape')
        expect(instrument).to_be_focused()
    chosen = page.locator('.ir-player:visible').first.get_attribute('aria-label')
    instrument = page.locator(f'.ir-player[aria-label="{chosen}"]')
    instrument.click()
    page.set_viewport_size({'width': 320, 'height': 568})
    dock(page)
    expect(view).to_have_accessible_name('音符瀑布')
    view.click()
    expect(view).to_have_accessible_name('乐器舞台')
    expect(page.locator('.ir-back')).to_be_hidden()
    expect(lanes.nth(3)).to_have_accessible_name('三角钢琴')
    lanes.nth(3).click()
    expect(lanes.nth(3)).to_have_attribute('aria-pressed', 'true')
    assert lanes.nth(3).bounding_box()['width'] > 2*lanes.first.bounding_box()['width']
    for i in range(len(voices)):
        expect(lanes.nth(i)).to_be_in_viewport(ratio=.98)
    dock(page)
    page.set_viewport_size({'width': 844, 'height': 390})
    dock(page)
    key('Escape')
    expect(lanes.nth(3)).to_have_attribute('aria-pressed', 'false')
    view.click()
    expect(instrument).to_have_attribute('aria-pressed', 'true')
    page.locator('.ir-back').click()
    expect(instrument).to_have_attribute('aria-pressed', 'false')
    page.set_viewport_size({'width': 390, 'height': 844})
    page.locator('.ir-menu').click()
    expect(page.locator('#navBurger')).to_be_in_viewport(ratio=1)
    page.locator('.ir-menu').click()
    expect(back).to_be_in_viewport(ratio=1)
    back.click()
    page.wait_for_url('**/zh/tools/')
    assert not errors, errors
    page.close()
    print(f'Passed {model}/WASM, live audio, stage, timed waterfall, dock, seed replay, keyboard, mobile, retry and navigation.')


if __name__ == '__main__':
    with sync_playwright() as pw:
        chromium = pw.chromium.launch()
        base = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:4321').rstrip('/')
        run(chromium, base, jazz=True)
        run(chromium, base)
        check_samples(chromium, base)
        check_mix(chromium, base)
        chromium.close()
