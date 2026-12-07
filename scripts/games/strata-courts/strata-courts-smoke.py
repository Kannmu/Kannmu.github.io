"""Run the first-person Strata Courts controls and traversal browser regressions."""

import argparse
from pathlib import Path
import subprocess
import sys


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
    for name in ('strata-courts-fps-smoke.py', 'strata-courts-scene-smoke.py'):
        script = Path(__file__).with_name(name)
        subprocess.run([sys.executable, '-B', str(script), *options], check=True)


if __name__ == '__main__':
    main()
