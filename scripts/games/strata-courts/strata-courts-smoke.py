"""Run the first-person Strata Courts controls and traversal browser regressions."""

import argparse
from pathlib import Path
import subprocess
import sys
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit


# Persist violations even if the application catches the error. This guard must
# be installed on the context before its first page (headless is not isolation).
BROWSER_GUARDS = r'''
(() => {
  const qa = globalThis.strataSmoke = {violations: [], frames: [], submissions: [], configures: 0,
    audio: [], frameCount: 0, submitCount: 0, lastSubmit: 0};
  const reject = name => {
    qa.violations.push(name);
    throw Error(`Strata smoke forbids ${name}`);
  };
  Object.defineProperty(Element.prototype, 'requestPointerLock', {
    value: () => reject('native pointer lock'),
  });
  for (const Canvas of [HTMLCanvasElement, globalThis.OffscreenCanvas].filter(Boolean)) {
    const getContext = Canvas.prototype.getContext;
    Canvas.prototype.getContext = function(kind, ...args) {
      if (/^(?:experimental-)?webgl2?$/i.test(kind)) reject(kind);
      return getContext.call(this, kind, ...args);
    };
  }
  const Audio = globalThis.AudioContext;
  if (Audio) {
    const log = ctx => qa.audio.push({state: ctx.state,
      session: document.querySelector('#game')?.dataset.session});
    globalThis.AudioContext = class extends Audio {
      constructor(...args) { super(...args); log(this); this.addEventListener('statechange', () => log(this)); }
    };
  }
  if (!globalThis.GPUDevice) return;
  for (const [type,names] of [[GPUDevice,['createRenderPipeline','createRenderPipelineAsync','createRenderBundleEncoder']],
    [GPUCommandEncoder,['beginRenderPass']],
    [GPURenderPassEncoder,['draw','drawIndexed','drawIndirect','drawIndexedIndirect','executeBundles']]]) {
    for (const name of names) type.prototype[name] = () => reject(name);
  }
  const buffer = GPUDevice.prototype.createBuffer;
  GPUDevice.prototype.createBuffer = function(desc) {
    if (desc.usage & (GPUBufferUsage.VERTEX | GPUBufferUsage.INDEX)) reject(`mesh buffer ${desc.label}`);
    return buffer.call(this, desc);
  };
  const configure = GPUCanvasContext.prototype.configure;
  GPUCanvasContext.prototype.configure = function(desc) {
    if (this.canvas.id === 'city') {
      qa.configures++;
      if (!(desc.usage & GPUTextureUsage.STORAGE_BINDING)) reject('canvas without compute storage binding');
    }
    return configure.call(this, desc);
  };
  let target, camera, history;
  const current = GPUCanvasContext.prototype.getCurrentTexture;
  GPUCanvasContext.prototype.getCurrentTexture = function() {
    const texture = current.call(this);
    if (this.canvas.id === 'city') target = [texture.width, texture.height];
    return texture;
  };
  const write = GPUQueue.prototype.writeBuffer;
  GPUQueue.prototype.writeBuffer = function(buffer, offset, data, ...rest) {
    const raw = data.buffer ?? data, start = data.byteOffset ?? 0;
    if (buffer.label === 'Local frame' && offset === 0 && data.byteLength >= 192) {
      const f = new Float32Array(raw, start, 48), i = new Int32Array(raw, start, 48);
      camera = {position: [0,1,2].map(k => f[k] + i[44+k] * 32), giStep: 1 + f[41],
        front: Array.from(f.subarray(12,15)), size: Array.from(i.subarray(20,22))};
    }
    if (buffer.label === 'Previous camera projection and origin' && offset === 0 && data.byteLength >= 128) {
      history = new Float32Array(raw, start, 32)[19] === 1;
    }
    return write.call(this, buffer, offset, data, ...rest);
  };
  // Attribute passes to the submitted command buffers, not to whichever
  // command encoder happened to be used most recently.
  const encoders = new WeakMap(), commands = new WeakMap();
  const begin = GPUCommandEncoder.prototype.beginComputePass;
  GPUCommandEncoder.prototype.beginComputePass = function(desc) {
    if (!encoders.has(this)) encoders.set(this, []);
    encoders.get(this).push(desc?.label ?? '<unlabeled>');
    return begin.call(this, desc);
  };
  const finish = GPUCommandEncoder.prototype.finish;
  GPUCommandEncoder.prototype.finish = function(...args) {
    const command = finish.apply(this, args);
    commands.set(command, encoders.get(this) ?? []);
    return command;
  };
  const submit = GPUQueue.prototype.submit;
  GPUQueue.prototype.submit = function(commandBuffers) {
    const passes = commandBuffers.flatMap(buffer => commands.get(buffer) ?? []);
    const value = submit.call(this, commandBuffers);
    qa.submitCount++;
    if (qa.submissions.length === 512) qa.submissions.shift();
    qa.submissions.push(passes);
    if (target) {
      if (qa.frames.length === (qa.frameLimit ?? 128)) qa.frames.shift();
      const at = qa.lastSubmit = performance.now();
      const frame = {number: ++qa.frameCount, submittedAt: at, passes, target, camera, history,
        session: document.querySelector('#game')?.dataset.session, completionMs: null};
      qa.frames.push(frame);
      this.onSubmittedWorkDone().then(() => { frame.completionMs = performance.now() - at; },
        error => {qa.violations.push(`GPU completion failed: ${error.message}`);});
      target = undefined;
    }
    return value;
  };
})();
'''

# Public inspect IDs remain stable, including all of the preexisting views.
MODE_KEYS = ('lit geometry normals cells zebra modules solids depth primitive turn microstate boundary'
             ' weld entry coverage direct indirect occlusion edges bounce traversal reflections'
             ' column-assembly column-quadrants radiance-cache raw-gi variance').split()
CACHE_PASSES = ['cacheSelect', 'updateRadianceCache', 'cachePublish']
LIT_PREFIX = ['primary', *CACHE_PASSES, 'traceWater', 'traceLighting', 'traceGI', 'svgfTemporal',
              'svgfAtrous1', 'svgfAtrous2', 'svgfAtrous4']
LIT_SUFFIX = ['composeHDR', 'bloomDown1', 'bloomDown2', 'bloomDown3', 'exposure', 'taa', 'resolve']


def check_lit_passes(passes):
    assert passes in (LIT_PREFIX + LIT_SUFFIX, LIT_PREFIX + ['svgfAtrous8'] + LIT_SUFFIX), passes


def guarded_context(browser, **options):
    context = browser.new_context(**options)
    context.add_init_script(BROWSER_GUARDS)
    return context


def safe_url(url, **query):
    parts = urlsplit(url)
    params = dict(parse_qsl(parts.query, keep_blank_values=True))
    params.update(query)
    params['no-pointer-lock'] = ''
    return urlunsplit(parts._replace(query=urlencode(params)))


def assert_guards(page):
    state = page.evaluate('''() => ({violations: strataSmoke.violations,
        pointerLocked: Boolean(document.pointerLockElement),
        flagged: new URL(location.href).searchParams.has('no-pointer-lock')})''')
    assert state == {'violations': [], 'pointerLocked': False, 'flagged': True}, state


def check_modes(page):
    modes = page.locator('#inspect-sdf option').evaluate_all(
        'o=>Object.fromEntries(o.map(x=>[x.value,+x.dataset.mode]))')
    assert modes == {key: i for i, key in enumerate(MODE_KEYS)}, modes
    return modes


def launch_chromium(playwright, executable=None, angle=None):
    # Full Chromium (new headless), not the GPU-disabled headless shell. Linux
    # runners don't normally have a physical GPU; Dawn ships a Vulkan CPU ICD.
    flags = ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    if angle:
        flags.extend(['--enable-gpu', f'--use-angle={angle}'])
    elif sys.platform.startswith('linux'):
        flags.extend(['--enable-features=Vulkan', '--use-vulkan=swiftshader',
                      '--use-angle=vulkan'])
    return playwright.chromium.launch(channel='chromium', executable_path=executable, args=flags)


def watch_errors(page, errors, *, unavailable=False):
    """Catch WebGPU validation even when the engine prevents an event's default logging."""
    page.add_init_script('''
      if (globalThis.GPUAdapter) {
        const request = GPUAdapter.prototype.requestDevice;
        GPUAdapter.prototype.requestDevice = async function(...args) {
          const device = await request.apply(this, args);
          device.addEventListener('uncapturederror', event =>
            console.error('Smoke WebGPU validation:', event.error.message));
          return device;
        };
      }
    ''')
    page.on('pageerror', lambda err: errors.append(str(err)))

    def console(message):
        text = message.text
        if unavailable and 'Strata Courts: Error: WebGPU device unavailable' in text:
            return
        if message.type in ('error', 'warning') and any(token in text.lower() for token in
                ('strata courts', 'webgpu validation', 'shader error', 'gpuvalidationerror', 'invalid command buffer')):
            errors.append(text)

    page.on('console', console)
    page.on('response', lambda r: errors.append(f'{r.status}: {r.url}')
            if r.status >= 400 and '/games/strata-courts/' in r.url else None)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('--chromium', help='Path to a local Chromium executable')
    parser.add_argument('--shots', type=Path, help='Directory for screenshots')
    args = parser.parse_args()
    options = [args.base]
    if args.chromium:
        options.extend(['--chromium', args.chromium])
    if args.shots:
        options.extend(['--shots', str(args.shots)])
    default_entry = Path(__file__).with_name('strata-courts-default-stream-smoke.py')
    browser = ['--chromium', args.chromium] if args.chromium else []
    subprocess.run([sys.executable, '-B', str(default_entry), '--base', args.base, *browser], check=True)
    for name in ('strata-courts-fps-smoke.py', 'strata-courts-scene-smoke.py'):
        script = Path(__file__).with_name(name)
        subprocess.run([sys.executable, '-B', str(script), *options], check=True)


if __name__ == '__main__':
    main()
