"""Smoke-test Infinite Castle rendering, input handoff and compact layouts."""
import argparse
from io import BytesIO
from pathlib import Path
from statistics import pstdev

from PIL import Image
from playwright.sync_api import expect, sync_playwright


def frame_stats(page, output=None, name='castle'):
    image = Image.open(BytesIO(page.locator('#city').screenshot())).convert('RGB')
    if output:
        image.save(output / (name + '.png'))
    w, h = image.size
    crop = image.crop((w // 8, h // 5, w * 7 // 8, h * 4 // 5)).convert('L')
    values = list(crop.getdata())
    return image.size, round(pstdev(values), 2)


def new_context(browser, **options):
    context = browser.new_context(service_workers='block', **options)
    context.route('**/site-locale', lambda route: route.fulfill(json={'language': 'en'}))
    context.add_init_script('''
      const BrowserWorker = window.Worker;
      window.testVistaPackets = 0;
      window.Worker = class extends BrowserWorker {
        constructor(...args) {
          super(...args);
          this.addEventListener('message', ({data}) => {
            window.testVistaPackets += data.vistaPackets?.length ?? 0;
          });
        }
      };
      Object.defineProperty(Element.prototype, 'requestPointerLock', {value() {
        window.testPointerLockRequests = (window.testPointerLockRequests ?? 0) + 1;
        return Promise.reject(new DOMException('Blocked by smoke test', 'NotAllowedError'));
      }});
    ''')
    return context


def check_page(page, errors):
    page.on('pageerror', lambda error: errors.append(f'pageerror: {error}'))
    page.on('response', lambda response: errors.append(f'http {response.status}: {response.url}')
            if response.status >= 400 else None)
    page.on('console', lambda message: errors.append(f'console: {message.text}')
            if message.type == 'error' else None)


def check_voxel_shadow(page):
    # Exercise the shipped GLSL in WebGL2. At 15 m, the old six taps skipped x=3.
    result = page.evaluate('''async () => {
      const {radianceGLSL} = await import('/games/infinite-castle/radiance.js');
      const canvas = Object.assign(document.createElement('canvas'), {width: 1, height: 1});
      const gl = canvas.getContext('webgl2', {antialias: false});
      const program = gl.createProgram();
      function shader(type, source) {
        const s = gl.createShader(type);
        gl.shaderSource(s, source);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
        gl.attachShader(program, s);
      }
      shader(gl.VERTEX_SHADER, `#version 300 es
        void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`);
      shader(gl.FRAGMENT_SHADER, `#version 300 es
        precision highp float;
        ${radianceGLSL}
        out vec4 color;
        void main() {
          float axis = lampVisibility(vec3(.25, .5, .5), vec3(1.,0.,0.), vec3(15.7,.5,.5));
          float diagonal = lampVisibility(vec3(.25, .5, .5), vec3(0.,1.,0.), vec3(9.5,8.5,.5));
          color = vec4(axis, diagonal, 0., 1.);
        }`);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.uniform1f(gl.getUniformLocation(program, 'uCastleVoxelEnabled'), 1);
      gl.uniform4f(gl.getUniformLocation(program, 'uCastleVoxelNearOrigin'), 0, 0, 0, 1);
      gl.uniform4f(gl.getUniformLocation(program, 'uCastleVoxelFarOrigin'), 0, 0, 0, 4);
      const levels = ['uCastleVoxelNear', 'uCastleVoxelFar'].map((name, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_3D, t);
        gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, 64, 64, 64);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.uniform1i(gl.getUniformLocation(program, name), i);
        return t;
      });
      function draw() {
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const p = new Uint8Array(4);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p);
        return Array.from(p.slice(0,2));
      }
      const open = draw();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_3D, levels[0]);
      const wall = new Uint8Array(64 * 64 * 4);
      for (let i = 3; i < wall.length; i += 4) wall[i] = 255;
      gl.texSubImage3D(gl.TEXTURE_3D, 0, 3, 0, 0, 1, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, wall);
      const blocked = draw(), error = gl.getError();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return {open, blocked, error};
    }''')
    assert result == {'open': [255, 255], 'blocked': [0, 0], 'error': 0}, result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base', help='base URL of a built site')
    parser.add_argument('--screenshots', type=Path, help='retain the actual browser frames in this directory')
    args = parser.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    base = args.base.rstrip('/')
    errors, workers = [], []

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        desktop = new_context(browser, viewport={'width': 1100, 'height': 700}, device_scale_factor=1)
        page = desktop.new_page()
        check_page(page, errors)
        page.on('worker', lambda worker: workers.append(worker.url))
        page.goto(f'{base}/games/infinite-castle/?seed=lantern-court', wait_until='domcontentloaded')
        expect(page.locator('#castle')).to_have_attribute('data-preview', 'true', timeout=60000)
        expect(page.locator('#enter')).to_be_enabled()
        title_size, title_contrast = frame_stats(page, args.screenshots, 'title')
        assert title_contrast > 6, (title_size, title_contrast)
        assert page.evaluate('document.pointerLockElement === null && !window.testPointerLockRequests')
        check_voxel_shadow(page)

        page.locator('#enter').click()
        expect(page.locator('#castle')).to_have_attribute('data-session', 'playing', timeout=60000)
        playing_size, playing_contrast = frame_stats(page, args.screenshots, 'walk')
        assert playing_contrast > 6, (playing_size, playing_contrast)
        assert page.evaluate('document.pointerLockElement === null && !window.testPointerLockRequests')
        page.keyboard.press('v')
        expect(page.locator('#castle')).to_have_attribute('data-mode', 'fly')
        page.keyboard.down('ArrowLeft')
        page.evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))')
        page.keyboard.up('ArrowLeft')
        page.locator('#pause').click()
        expect(page.locator('#pause-menu')).to_have_attribute('open', '', timeout=5000)
        page.locator('#resume').click()
        expect(page.locator('#castle')).to_have_attribute('data-session', 'playing', timeout=5000)

        page.set_viewport_size({'width': 900, 'height': 600})
        page.wait_for_function('''([w, h]) => {
          const canvas = document.querySelector('#city');
          return canvas.width > 0 && canvas.height > 0 && canvas.clientWidth === w && canvas.clientHeight === h;
        }''', arg=[900, 600], timeout=10000)
        resized_size, resized_contrast = frame_stats(page, args.screenshots, 'glide')
        assert resized_contrast > 6, (resized_size, resized_contrast)
        assert any('/games/infinite-castle/district.worker.min.js' in url for url in workers), workers

        page.goto(f'{base}/games/infinite-castle/?seed=lantern-court&vista=well', wait_until='domcontentloaded')
        expect(page.locator('#castle')).to_have_attribute('data-preview', 'true', timeout=60000)
        page.locator('#enter').click()
        expect(page.locator('#castle')).to_have_attribute('data-session', 'playing', timeout=60000)
        expect(page.locator('#position')).not_to_have_text('X 0 / Z 0')
        page.wait_for_function('window.testVistaPackets >= 24', timeout=30000)
        well_size, well_contrast = frame_stats(page, args.screenshots, 'well')
        assert well_contrast > 6, (well_size, well_contrast)
        desktop.close()

        mobile = new_context(browser, viewport={'width': 430, 'height': 900}, is_mobile=True,
                             has_touch=True, device_scale_factor=2, reduced_motion='reduce')
        page = mobile.new_page()
        check_page(page, errors)
        page.goto(f'{base}/games/infinite-castle/zh/?seed=ember-well', wait_until='domcontentloaded')
        expect(page.locator('#castle')).to_have_attribute('data-preview', 'true', timeout=60000)
        page.locator('#enter').tap()
        expect(page.locator('#castle')).to_have_attribute('data-session', 'playing', timeout=60000)
        page.locator('#toggle-mode').tap()
        expect(page.locator('#castle')).to_have_attribute('data-mode', 'fly')
        mobile_size, mobile_contrast = frame_stats(page, args.screenshots, 'touch')
        assert mobile_contrast > 5, (mobile_size, mobile_contrast)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        mobile.close()
        browser.close()

    assert not errors, errors
    print('Infinite Castle browser smoke passed')
    print({'desktop_title': (title_size, title_contrast), 'desktop_playing': (playing_size, playing_contrast),
           'desktop_resized': (resized_size, resized_contrast), 'mobile': (mobile_size, mobile_contrast)})


if __name__ == '__main__':
    main()
