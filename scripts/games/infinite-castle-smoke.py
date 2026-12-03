"""Smoke-test Infinite Castle rendering, input handoff and compact layouts."""
import argparse
from io import BytesIO
from pathlib import Path
from statistics import pstdev

from PIL import Image
from playwright.sync_api import expect, sync_playwright


def frame_stats(page, output=None, name='castle'):
    # Capture the composited canvas region without waiting for element actionability.
    bounds = page.locator('#city').bounding_box()
    assert bounds and bounds['width'] > 0 and bounds['height'] > 0, bounds
    image = Image.open(BytesIO(page.screenshot(clip=bounds, timeout=90000))).convert('RGB')
    if output:
        image.save(output / (name + '.png'))
    w, h = image.size
    crop = image.crop((w // 8, h // 5, w * 7 // 8, h * 4 // 5)).convert('L')
    values = list(crop.getdata())
    return image.size, round(pstdev(values), 2)


def new_context(browser, *, native_mouse=False, **options):
    context = browser.new_context(service_workers='block', **options)
    if native_mouse:
        # Exercise the native decision branch on a touch-capable machine. Actual
        # capture is deliberately denied below, so dragging must still work.
        context.add_init_script("Object.defineProperty(navigator, 'webdriver', {value: false});")
    context.route('**/site-locale', lambda route: route.fulfill(json={'language': 'en'}))
    context.add_init_script('''
      const BrowserWorker = window.Worker;
      window.testVistaPackets = 0;
      window.Worker = class extends BrowserWorker {
        constructor(...args) {
          super(...args);
          this.addEventListener('message', event => {
            const data = event.data;
            if (data.entry && new URL(location.href).searchParams.has('smoke-hold-entry') && !window.testEntryReleased) {
              event.stopImmediatePropagation();
              window.testReleaseEntry = () => {
                window.testEntryReleased = true;
                this.dispatchEvent(new MessageEvent('message', {data}));
              };
              return;
            }
            window.testVistaPackets += data.vistaPackets?.length ?? 0;
          });
        }
      };
      window.testPointerLockRequests = [];
      Object.defineProperty(Element.prototype, 'requestPointerLock', {value(options) {
        window.testPointerLockRequests.push(Boolean(options?.unadjustedMovement));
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
      gl.uniform4f(gl.getUniformLocation(program, 'uCastleVoxelNearOrigin'), -32, -32, -32, 1);
      gl.uniform4f(gl.getUniformLocation(program, 'uCastleVoxelFarOrigin'), -128, -128, -128, 4);
      const levels = ['uCastleVoxelNear', 'uCastleVoxelFar'].map((name, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 512, 512);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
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
      gl.bindTexture(gl.TEXTURE_2D, levels[0]);
      const wall = new Uint8Array(512 * 512 * 4);
      for (let y=0; y<512; y++) for (let x=35; x<512; x+=64) wall[(x+y*512)*4+3]=255;
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, wall);
      const blocked = draw(), error = gl.getError();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return {open, blocked, error};
    }''')
    assert result['error'] == 0 and result['open'] == [255, 255], result
    assert max(result['blocked']) < 32, result  # integrated opacity, not a binary DDA hit


def check_gpu_propagation(page, require_webgpu):
    # Read a diagnostic copy of the actual published textures. Production frames
    # must never round-trip these results through a CPU lighting implementation.
    samples = page.evaluate('''async requireGPU => {
      const T = await import('/assets/vendor/three/three.module.js');
      const {CastleRadiance} = await import('/games/infinite-castle/radiance.js');
      const src = [0,0,0,4], wall = [...src];
      for (let z=-4; z<=4; z++) for (let y=-4; y<=4; y++) wall.push(1,y,z,1);
      const canvas=document.createElement('canvas'), renderer=new T.WebGLRenderer({canvas});
      const gl=renderer.getContext(), field=new CastleRadiance(renderer), chunk={cx:0,cy:0,cz:0};
      const result={webgl2:[]};
      try {
        for (const data of [src,wall]) {
          field.install(chunk,{lightVoxels:Int16Array.from(data)});
          while(field.update({x:0,y:0,z:0})) { /* advance real render slices */ }
          const l=field.levels[0], pixel=new Float32Array(4);
          renderer.setRenderTarget(l.published);
          const slice=-l.o[2];
          gl.readPixels(2-l.o[0]+(slice&7)*64,-l.o[1]+(slice>>3)*64,1,1,gl.RGBA,gl.FLOAT,pixel);
          if(gl.getError()!==gl.NO_ERROR) throw Error('Could not read published radiance');
          result.webgl2.push(pixel[0]);
          renderer.setRenderTarget(null);
        }
      } finally {field.dispose();renderer.dispose();renderer.forceContextLoss();}
      const adapter = await navigator.gpu?.requestAdapter();
      if (!adapter) {if(requireGPU) throw Error('WebGPU adapter required for this run'); return result;}
      const device=await adapter.requestDevice();
      const {GPUVoxels}=await import('/games/infinite-castle/webgpu-voxels.js');
      const vox=await GPUVoxels.create(device);
      const sector={cx:0,cy:0,cz:0,view:{pos:{x:0,y:0,z:0}}};
      result.webgpu=[];
      try {
        for(const data of [src,wall]) {
          vox.drop(sector);vox.install(sector,{lightVoxels:Int16Array.from(data)});
          const encoder=device.createCommandEncoder();vox.encode(encoder,[0,0,0],[0,0,0]);
          const l=vox.levels[0], out=device.createBuffer({size:256,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
          encoder.copyTextureToBuffer({texture:l.texture,origin:l.origin.map((v,k)=>(k===0?2:0)-v)}, {buffer:out,bytesPerRow:256},[1,1,1]);
          device.queue.submit([encoder.finish()]);await out.mapAsync(GPUMapMode.READ);
          result.webgpu.push(T.DataUtils.fromHalfFloat(new Uint16Array(out.getMappedRange())[0]));out.unmap();out.destroy();
        }
      } finally {vox.dispose();device.destroy();}
      return result;
    }''', require_webgpu)
    for backend, (open_path, blocked_path) in samples.items():
        assert open_path > .05 and abs(blocked_path) < 1e-5, (backend, open_path, blocked_path)
    print('GPU propagation (open, blocked):', samples)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base', help='base URL of a built site')
    parser.add_argument('--screenshots', type=Path, help='retain the actual browser frames in this directory')
    parser.add_argument('--channel', help='Chromium channel, e.g. msedge')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--require-webgpu', action='store_true', help='fail on fallback; require and test the WebGPU backend')
    mode.add_argument('--force-webgl', action='store_true', help='exercise the WebGL2 fallback in every page')
    args = parser.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    base = args.base.rstrip('/')
    errors, workers = [], []

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, channel=args.channel,
                                             args=['--enable-unsafe-webgpu', '--disable-gpu-blocklist'] if args.require_webgpu else [])
        desktop = new_context(browser, viewport={'width': 1100, 'height': 700}, device_scale_factor=1)
        if args.force_webgl:
            desktop.add_init_script("Object.defineProperty(navigator, 'gpu', {value: undefined});")
        page = desktop.new_page()
        check_page(page, errors)
        page.on('worker', lambda worker: workers.append(worker.url))
        # Run the independent lighting probes before the streamed world occupies the GPU.
        page.goto(f'{base}/robots.txt', wait_until='domcontentloaded')
        check_voxel_shadow(page)
        check_gpu_propagation(page, args.require_webgpu)
        page.goto(f'{base}/games/infinite-castle/?seed=lantern-court', wait_until='domcontentloaded')
        expect(page.locator('#castle')).to_have_attribute('data-preview', 'true', timeout=60000)
        expect(page.locator('#enter')).to_be_enabled()
        title_size, title_contrast = frame_stats(page, args.screenshots, 'title')
        assert title_contrast > 6, (title_size, title_contrast)
        assert page.evaluate('document.pointerLockElement === null && !window.testPointerLockRequests.length')
        if args.require_webgpu or args.force_webgl:
            expect(page.locator('#castle')).to_have_attribute('data-backend', 'webgpu' if args.require_webgpu else 'webgl2')

        page.locator('#enter').click()
        expect(page.locator('#castle')).to_have_attribute('data-session', 'playing', timeout=60000)
        expect(page.locator('#title-screen')).to_be_hidden()
        playing_size, playing_contrast = frame_stats(page, args.screenshots, 'walk')
        page.wait_for_function("!document.querySelector('#altitude').textContent.includes('—')")
        walk_height = page.locator('#altitude').inner_text()
        assert playing_contrast > 6, (playing_size, playing_contrast)
        assert page.evaluate('document.pointerLockElement === null && !window.testPointerLockRequests.length')
        details = page.locator('#performance')
        assert not details.evaluate('(node) => node.open')
        page.keyboard.press('p')
        expect(details).to_have_attribute('open', '')
        page.keyboard.down('ArrowLeft')
        try:
            expect(details.locator('code')).to_contain_text('Draw calls / Triangles', timeout=8000)
            print(details.locator('code').inner_text().replace('△', 'tris'), flush=True)
        finally:
            page.keyboard.up('ArrowLeft')
        details.locator('summary').click()
        assert not details.evaluate('(node) => node.open')
        page.locator('#city').focus()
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

        page.goto(f'{base}/games/infinite-castle/?seed=lantern-court&vista=well&smoke-hold-entry', wait_until='domcontentloaded')
        # A cold entry click must be retained while the collision ring warms;
        # do not wait for preview here or click a second time to get in.
        page.wait_for_function("typeof testReleaseEntry === 'function'", timeout=60000)
        page.locator('#enter').click()
        expect(page.locator('#castle')).to_have_attribute('data-session', 'loading')
        page.evaluate('testReleaseEntry()')
        expect(page.locator('#castle')).to_have_attribute('data-session', 'playing', timeout=60000)
        page.wait_for_function("!document.querySelector('#altitude').textContent.includes('—')")
        assert page.locator('#altitude').inner_text() != walk_height, 'well must enter a different gallery level'
        page.wait_for_function('window.testVistaPackets >= 24', timeout=30000)
        well_size, well_contrast = frame_stats(page, args.screenshots, 'well')
        assert well_contrast > 6, (well_size, well_contrast)
        desktop.close()

        mobile = new_context(browser, native_mouse=True, viewport={'width': 430, 'height': 900}, is_mobile=True,
                             has_touch=True, device_scale_factor=2, reduced_motion='reduce')
        if args.force_webgl:
            mobile.add_init_script("Object.defineProperty(navigator, 'gpu', {value: undefined});")
        page = mobile.new_page()
        check_page(page, errors)
        page.goto(f'{base}/games/infinite-castle/zh/?seed=ember-well', wait_until='domcontentloaded')
        expect(page.locator('#castle')).to_have_attribute('data-preview', 'true', timeout=60000)
        page.locator('#enter').tap()
        expect(page.locator('#castle')).to_have_attribute('data-session', 'playing', timeout=60000)
        details = page.locator('#performance')
        details.locator('summary').tap()
        expect(details).to_have_attribute('open', '')
        expect(details.locator('code')).to_contain_text('分辨率', timeout=8000)
        details.locator('summary').tap()
        page.locator('#toggle-mode').tap()
        expect(page.locator('#castle')).to_have_attribute('data-mode', 'fly')
        canvas = page.locator('#city')
        before = page.evaluate('testPointerLockRequests.length')
        canvas.tap(position={'x': 300, 'y': 300})
        assert page.evaluate('testPointerLockRequests.length') == before, 'touch requested native mouse capture'
        page.mouse.move(300, 300)
        page.mouse.down()
        try:
            page.wait_for_function('n => testPointerLockRequests.length >= n+2', arg=before, timeout=3000)
            assert page.evaluate('n => testPointerLockRequests.slice(n)', before) == [True, False]
            page.mouse.move(325, 315, steps=4)  # denied capture still permits drag-look
        finally:
            page.mouse.up()
        expect(canvas).to_be_focused()
        page.keyboard.press('Escape')
        expect(page.locator('#pause-menu')).to_have_attribute('open', '')
        page.locator('#resume').tap()
        expect(page.locator('#castle')).to_have_attribute('data-session', 'playing')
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
