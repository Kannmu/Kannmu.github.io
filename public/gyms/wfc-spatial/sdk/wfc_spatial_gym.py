"""One browser transport for the WFC-Spatial Gym, Python 3.10+ and Playwright."""
from __future__ import annotations

import argparse
import asyncio
from collections.abc import Mapping, Sequence
from contextlib import AsyncExitStack, ExitStack
from typing import Any

from playwright.async_api import async_playwright
from playwright.sync_api import sync_playwright

DEFAULT_URL = 'http://127.0.0.1:8000/gyms/wfc-spatial/runner.html'
READY = "typeof window.WFCSpatialGym?.reset === 'function'"
CALL = '([name, args]) => window.WFCSpatialGym[name](...args)'


def _config(base, seed=None, complexity=None, options=None):
    cfg = {**base, **(options or {})}
    if seed is not None:
        cfg['seed'] = seed
    if 'seed' in cfg:
        if type(cfg['seed']) not in (int, str):
            raise TypeError('seed must be an integer or a string')
        cfg['seed'] = str(cfg['seed'])  # Never round a wide Python int via a JS Number.
    if complexity is not None:
        cfg['complexity'] = complexity
    return cfg


def _reset(result):
    return result['observation'], {'telemetry': result['telemetry']}


def _step(result):
    obs, info = _reset(result)
    return obs, result['reward'], result['terminated'], result['truncated'], info


class WFCSpatialGym:
    """Sync tab; reset/step return Gymnasium-style tuples without requiring Gymnasium."""
    def __init__(self, url: str = DEFAULT_URL, config: Mapping | None = None, *,
                 launch_options: Mapping | None = None):
        self.config = _config(config or {})
        self._stack = ExitStack()
        try:
            pw = self._stack.enter_context(sync_playwright())
            browser = pw.chromium.launch(**dict(launch_options or {}))
            self._stack.callback(browser.close)
            self.page = browser.new_page()
            self.page.goto(url, wait_until='domcontentloaded')
            self.page.wait_for_function(READY)
        except BaseException:
            self.close()
            raise

    def _call(self, name, *args):
        return self.page.evaluate(CALL, [name, args])

    def reset(self, *, seed: int | str | None = None, complexity: int | None = None,
              options: Mapping | None = None) -> tuple[dict, dict]:
        return _reset(self._call('reset', _config(self.config, seed, complexity, options)))

    def step(self, action: Mapping) -> tuple[dict, float, bool, bool, dict]:
        return _step(self._call('step', action))

    def save_state(self) -> dict:
        return self._call('saveState')

    def load_state(self, snapshot: Mapping) -> tuple[dict, dict]:
        return _reset(self._call('loadState', snapshot))

    def export_trace(self) -> dict:
        return self._call('exportTrace')

    def verify_trace(self, trace: Mapping | None = None) -> dict:
        return self._call('verifyTrace', *([] if trace is None else [trace]))

    def close(self):
        self._stack.close()

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.close()


class AsyncVectorWFCSpatial:
    """Ordered parallel rollouts in one browser. No implicit reset of finished episodes."""
    @classmethod
    async def create(cls, n: int, url: str = DEFAULT_URL, config: Mapping | None = None, *,
                     launch_options: Mapping | None = None):
        if type(n) is not int or n < 1:
            raise ValueError('n must be a positive integer')
        self = cls()
        self.config = _config(config or {})
        self._lock = asyncio.Lock()  # A single caller cannot interleave two timestep batches.
        self._stack = AsyncExitStack()
        try:
            pw = await self._stack.enter_async_context(async_playwright())
            browser = await pw.chromium.launch(**dict(launch_options or {}))
            self._stack.push_async_callback(browser.close)
            context = await browser.new_context()

            async def boot():
                page = await context.new_page()
                await page.goto(url, wait_until='domcontentloaded')
                await page.wait_for_function(READY)
                return page

            self.pages = await asyncio.gather(*(boot() for _ in range(n)))
        except BaseException:
            await self.close()
            raise
        return self

    async def _batch(self, name: str, args: Sequence[list[Any]]):
        if len(args) != len(self.pages):
            raise ValueError('Provide one argument per environment')
        async with self._lock:
            results = await asyncio.gather(*(p.evaluate(CALL, [name, arg]) for p, arg in zip(self.pages, args)),
                                           return_exceptions=True)
        for index, result in enumerate(results):
            if isinstance(result, BaseException):
                raise RuntimeError(f'{name} failed in tab {index}; other tabs may have advanced') from result
        return results

    async def reset(self, *, seeds: Sequence[int | str | None] | None = None,
                    complexity: int | None = None, options: Mapping | None = None):
        seeds = [None] * len(self.pages) if seeds is None else seeds
        return [_reset(r) for r in await self._batch('reset', [[_config(self.config, s, complexity, options)] for s in seeds])]

    async def step(self, actions: Sequence[Mapping]):
        return [_step(r) for r in await self._batch('step', [[a] for a in actions])]

    async def save_state(self):
        return await self._batch('saveState', [[] for _ in self.pages])

    async def load_state(self, snapshots: Sequence[Mapping]):
        return [_reset(r) for r in await self._batch('loadState', [[s] for s in snapshots])]

    async def fork(self, snapshot: Mapping):
        """Restore all tabs to the same decision point (including tabs not yet reset)."""
        return await self.load_state([snapshot] * len(self.pages))

    async def close(self):
        async with self._lock:
            await self._stack.aclose()

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_):
        await self.close()


async def _fork_demo(url, snapshot, launch_options):
    async with await AsyncVectorWFCSpatial.create(3, url, launch_options=launch_options) as pool:
        await pool.fork(snapshot)
        branches = [{'type': 'ACT', 'yaw': angle, 'forward': .2} for angle in (-45, 0, 45)]
        original = await pool.step(branches)
        assert len({r[-1]['telemetry']['pose_gt']['yaw'] for r in original}) == 3
        await pool.fork(snapshot)
        assert await pool.step(branches) == original, 'Non-deterministic vector fork'
        print('Three parallel branches diverged and replayed exactly.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', nargs='?', default=DEFAULT_URL)
    parser.add_argument('--rgb', action='store_true', help='Compare image bytes as well as telemetry')
    parser.add_argument('--software-gl', action='store_true', help='Use Chromium’s SwiftShader instead of the default GPU')
    args = parser.parse_args()
    options = {'args': ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']} if args.software_gl else {}
    with WFCSpatialGym(args.url, {'sensors': ['rgb'] if args.rgb else []}, launch_options=options) as env:
        env.reset(seed=2**95 + 7, complexity=2)
        env.step({'type': 'ACT', 'forward': .5})
        saved = env.save_state()
        action = {'type': 'ACT', 'strafe': .3, 'yaw': 17}
        expected = env.step(action)
        env.load_state(saved)
        env.step({'type': 'ACT', 'yaw': -80})
        env.load_state(saved)
        assert env.step(action) == expected, 'Restore changed the next result'
        _, _, terminated, truncated, info = env.step({'type': 'STOP'})
        assert terminated and not truncated and info['telemetry']['verification']
        assert env.verify_trace()['ok'], 'Trace mismatch'
        print('Sync reset, movement, restore and terminal assertions passed.')
    asyncio.run(_fork_demo(args.url, saved, options))


if __name__ == '__main__':
    main()
