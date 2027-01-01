"""Check real controls and fallback paths on an isolated local preview."""
import argparse
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('origin')
parser.add_argument('--channel')
args = parser.parse_args()
origin = args.origin.rstrip('/')

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=args.channel)
    page = browser.new_page(viewport={'width': 320, 'height': 720}, reduced_motion='reduce')
    page.set_default_timeout(12000)
    page.add_init_script("sessionStorage.setItem('kannmu:detected-language','en')")
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
    errors, downloads = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: downloads.append(r.url) if '/js/kuro/assets/' in r.url else None)
    find = page.locator

    def visit(path):
        downloads.clear()
        page.goto(origin+path)
        page.wait_for_timeout(250)
        assert not downloads and not page.evaluate('!!window.kannmuKuro'), path
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), path

    def playing():
        page.wait_for_function("window.kannmuKuro?.state==='speaking'")
        assert find('.kr-face:visible').count() == 1
        assert find('.kr-face:visible').bounding_box()['width'] >= 100
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')

    visit('/zh/')
    assert find('.station').count() == 6
    assert not find('.kr-face').evaluate('el=>el.getAnimations().length')
    page.evaluate("Object.defineProperty(navigator,'connection',{value:{saveData:true}})")
    home = find('[data-kuro-intro]')
    before = home.bounding_box()
    home.click()
    find('[data-decline]').click()
    assert not downloads
    home.click()
    find('[data-accept]').click()
    playing()
    assert downloads and home.bounding_box() == before
    find('[data-mute]').click()
    find('[data-stop]').click()
    print('Home: quiet until opt-in, stable inline portrait, reduced motion and Save-Data')

    visit('/tools/kuro/#lang=ja&text=Kuroです。')
    assert find('#line').input_value() == 'Kuroです。'
    find('#speak').click()
    playing()
    assert find('[data-mute]').get_attribute('aria-pressed') == 'true'
    find('[data-mute]').click()
    find('[data-stop]').click()
    find('#voice').select_option('en')
    find('#example').click()
    find('#speak').click()
    playing()
    find('[data-stop]').click()
    with page.expect_download() as save:
        find('#film').click()
    assert save.value.suggested_filename == 'Kuro.webm' and not save.value.failure()
    print('Tool: private fragment, persistent mute, Japanese, English and WebM')

    visit('/zh/2026/12/31/calcflow/')
    find('[data-article-speech] button').click()
    playing()
    find('[data-pause]').click()
    page.wait_for_function("kannmuKuro.state==='paused'")
    first = find('.kr-words').text_content()
    find('[data-next]').click()
    page.wait_for_function("s=>document.querySelector('.kr-words').textContent!==s", arg=first)
    assert find('.kr-words').text_content() == page.evaluate("CSS.highlights.get('kuro-reading').values().next().value.toString()")
    find('.kr-fold').click()
    assert not find('.kr-face').is_visible()
    find('.kr-orb').click()
    find('[data-stop]').click()
    page.wait_for_function("!CSS.highlights.has('kuro-reading')")
    print('Reader: seek, matching highlight, collapse, restore, stop')

    visit('/zh/')
    page.evaluate("""() => {
      window.cancelAnimationFrame = clearTimeout;
      window.requestAnimationFrame = fn => setTimeout(()=>fn(performance.now()),90);
    }""")
    home.click()
    page.wait_for_function("window.kannmuKuro?.state==='speaking' && kannmuKuro.renderer!=='poster'")
    page.wait_for_function("kannmuKuro.state==='speaking' && kannmuKuro.renderer==='poster'")
    assert find('.kr-face img').is_visible() and find('.kr-words').text_content()
    find('[data-stop]').click()
    print('Slow display: stop drawing but keep playback and captions')

    visit('/zh/404.html')
    page.route('**/js/kuro/manifest.json', lambda r: r.abort())
    find('[data-kuro-intro]').click()
    playing()
    assert page.evaluate("kannmuKuro.renderer==='poster'")
    assert find('.kr-words').text_content() and not downloads
    assert not errors, errors
    print('Unavailable face assets: Mandarin and captions still work')
    browser.close()
