"""Check real controls and fallback paths on an isolated local preview."""
import argparse
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('origin')
parser.add_argument('--channel')
args = parser.parse_args()
origin = args.origin.rstrip('/')

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=args.channel, args=['--autoplay-policy=no-user-gesture-required'])
    page = browser.new_page(viewport={'width': 320, 'height': 720}, reduced_motion='reduce')
    page.set_default_timeout(12000)
    page.add_init_script("sessionStorage.setItem('kannmu:detected-language','en')")
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
    errors, downloads = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: downloads.append(r.url) if '/js/kuro/assets/' in r.url else None)
    find = page.locator

    def visit(path, quiet=False):
        downloads.clear()
        page.goto(origin+path)
        page.wait_for_timeout(250)
        if quiet:
            assert not downloads and not page.evaluate('!!window.kannmuKuro'), path
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), path

    def playing():
        page.wait_for_function("window.kannmuKuro?.state==='speaking'")
        assert find('.kr-face:visible').count() == 1
        assert find('.kr-face:visible').bounding_box()['width'] >= 100
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')

    for path in ['/tools/', '/zh/games/', '/gyms/', '/zh/archive/', '/tools/']:
        visit(path)
        playing()
        assert not page.evaluate('kannmuKuro.silent')
        assert find('.kr-words').inner_text() and find('.kr-presence').count() == 1
        assert not any('/assets/'+name+'-' in url for url in downloads for name in ('moves','mouth','wasm','dict'))
        find('[data-stop]').click()
    assert not downloads, downloads  # revisit with HTTP cache disabled by Playwright routing
    first = find('.toolbox-open').first
    first.hover()
    page.wait_for_function("name=>document.querySelector('.kr-words').textContent===name",arg=first.locator('h3').inner_text())
    playing()
    page.mouse.move(0, 0)
    page.wait_for_function("kannmuKuro.state==='idle'")
    print('Directories: automatic short guides, dwell, leave, persistent clip and atlas cache')

    visit('/tools/calcflow/zh/', quiet=True)
    assert not find('.tool-guide .kr-face').count()
    find('.tool-guide summary').first.click()
    playing()
    assert find('.tool-guide p[data-kr-line]').is_visible() and not find('.kr-words').is_visible()
    step = find('.tool-guide li').first
    before = step.bounding_box()
    step.hover()
    page.wait_for_selector('li[data-kr-line]')
    playing()
    page.mouse.move(0, 0)
    page.wait_for_function("kannmuKuro.state==='idle' && !document.querySelector('[data-kr-line]')")
    assert before == step.bounding_box()
    print('Quick start: original paragraph and steps double as captions without layout shifts')

    page.add_init_script("if(location.pathname==='/zh/' && !sessionStorage.saveChecked){sessionStorage.saveChecked=1;Object.defineProperty(navigator,'connection',{value:{saveData:true}})}")
    visit('/zh/', quiet=True)
    assert find('.station').count() == 6
    assert not find('.kr-face').evaluate('el=>el.getAnimations().length')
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

    visit('/zh/tools/', quiet=True)
    visit('/tools/kuro/#lang=ja&text=Kuroです。', quiet=True)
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
    playing()
    find('[data-article-speech] button').click()
    page.wait_for_function("CSS.highlights.has('kuro-reading')")
    assert not any('/assets/'+name+'-' in url for url in downloads for name in ('moves','mouth','wasm','atlas')), downloads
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
    print('Reader: cached model, seek, matching highlight, collapse, restore, stop')

    visit('/zh/')
    page.evaluate("""() => {
      window.cancelAnimationFrame = clearTimeout;
      window.requestAnimationFrame = fn => setTimeout(()=>fn(performance.now()),90);
    }""")
    page.wait_for_function("window.kannmuKuro?.state==='speaking' && kannmuKuro.renderer!=='poster'")
    page.wait_for_function("kannmuKuro.state==='speaking' && kannmuKuro.renderer==='poster'")
    assert find('.kr-face img').is_visible() and find('.kr-words').text_content()
    find('[data-stop]').click()
    print('Slow display: stop drawing but keep playback and captions')

    page.evaluate("caches.delete('kannmu-kuro')")
    page.route('**/js/kuro/assets/*', lambda r: r.abort())
    visit('/zh/404.html')
    playing()
    assert page.evaluate("kannmuKuro.renderer==='poster'")
    assert find('.kr-words').text_content() and downloads
    assert not errors, errors
    print('Unavailable face assets: Mandarin and captions still work')
    browser.close()
