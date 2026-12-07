"""Playwright transport for WFCSpatialGym (Python 3.10+; Gymnasium-style tuples).

    python wfc_spatial_gym.py http://127.0.0.1:8000/gyms/wfc-spatial/runner.html
"""

from __future__ import annotations

import argparse
import asyncio
import json
import random
from collections.abc import Mapping, Sequence
from typing import Any

from playwright.async_api import async_playwright
from playwright.sync_api import sync_playwright

DEFAULT_URL = "https://kannmu.top/gyms/wfc-spatial/runner.html"
CHROMIUM_FLAGS = ("--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader")
READY = "window.WFCSpatialGym || document.querySelector('#error')?.textContent"
READY_CHECK = """() => {
  if (!window.WFCSpatialGym) throw new Error(document.querySelector('#error')?.textContent || 'Gym API unavailable');
  return true;
}"""
CALL = "([method, args]) => window.WFCSpatialGym[method](...args)"


def _overrides(seed: int | str | None, curriculum: Mapping | None, options: Mapping | None) -> dict:
    data = {**(options or {})}
    if seed is not None:
        data["seed"] = seed
    if "seed" in data:
        if isinstance(data["seed"], bool) or not isinstance(data["seed"], (int, str)):
            raise TypeError("seed must be an integer or decimal string")
        data["seed"] = str(data["seed"])
    if curriculum is not None:
        data["curriculum"] = dict(curriculum)
    return data


def _config(config: Mapping | None) -> dict:
    values = dict(config or {})
    if "seed" in values:
        values.update(_overrides(values["seed"], None, None))
    return values


def _info(result: dict) -> dict:
    return {**result["info"], "telemetry": result["telemetry"]}


def _reset_result(result: dict) -> tuple[dict, dict]:
    return result["observation"], _info(result)


def _step_result(result: dict) -> tuple[dict, float, bool, bool, dict]:
    return result["observation"], result["reward"], result["terminated"], result["truncated"], _info(result)


class WFCSpatialGym:
    """A tab-local environment. Config is applied on the next reset.

    Structured dict observations/actions use Gymnasium's reset/step signatures;
    no gymnasium package or fixed numeric spaces are needed for JSON policies.
    Set channels=[] in config for logic-only training without GPU readback.
    """

    def __init__(self, url: str = DEFAULT_URL, config: Mapping | None = None, *,
                 headless: bool = True, page: Any = None, launch_options: Mapping | None = None):
        self._playwright = self._browser = None
        self._owns_page = page is None
        self.page = page
        try:
            if page is None:
                self._playwright = sync_playwright().start()
                self._browser = self._playwright.chromium.launch(
                    **{"headless": headless, "args": list(CHROMIUM_FLAGS), **dict(launch_options or {})})
                self.page = self._browser.new_page()
            self.page.goto(url, wait_until="domcontentloaded")
            self.page.wait_for_function(READY)
            self.page.evaluate(READY_CHECK)
            if config is not None:
                self.configure(config)
        except BaseException:
            self.close()
            raise

    def _call(self, method: str, *args):
        if self.page is None:
            raise RuntimeError("The environment is closed")
        return self.page.evaluate(CALL, [method, args])

    def configure(self, config: Mapping) -> dict:
        return self._call("configure", _config(config))

    def reset(self, *, seed: int | str | None = None, curriculum: Mapping | None = None,
              options: Mapping | None = None) -> tuple[dict, dict]:
        return _reset_result(self._call("reset", _overrides(seed, curriculum, options)))

    def step(self, action: str | Mapping) -> tuple[dict, float, bool, bool, dict]:
        return _step_result(self._call("step", action))

    def observe(self, channels: Sequence[str] | None = None) -> dict:
        return self._call("observe", list(channels)) if channels is not None else self._call("observe")

    def save_state(self) -> dict:
        return self._call("saveState")

    def load_state(self, snapshot: Mapping) -> tuple[dict, dict]:
        return _reset_result(self._call("loadState", snapshot))

    def export_trace(self, format: str | None = None) -> dict | str:
        return self._call("exportTrace", format) if format is not None else self._call("exportTrace")

    def verify_trace(self, trace: Mapping | str | None = None) -> dict:
        return self._call("verifyTrace", trace) if trace is not None else self._call("verifyTrace")

    def close(self):
        try:
            if self._owns_page and self._browser:
                self._browser.close()
        finally:
            self.page = None
            self._browser = None
            if self._playwright:
                self._playwright.stop()
                self._playwright = None

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        self.close()


class AsyncVectorWFCSpatial:
    """One Chromium browser, N independent tabs, no synchronous WebDriver loop.

    Call create() asynchronously. reset()/step() return a list of per-tab Gym
    tuples, in input order. For branching, load one snapshot into several tabs.
    Terminated tabs are not auto-reset by step().
    """

    @classmethod
    async def create(cls, size: int, url: str = DEFAULT_URL, config: Mapping | None = None, *,
                     headless: bool = True, launch_options: Mapping | None = None):
        if type(size) is not int or size < 1:
            raise ValueError("size must be a positive integer")
        self = cls()
        self._playwright = self._browser = None
        self.pages = []
        self._locks = [asyncio.Lock() for _ in range(size)]
        self._batch_lock = asyncio.Lock()
        try:
            self._playwright = await async_playwright().start()
            self._browser = await self._playwright.chromium.launch(
                **{"headless": headless, "args": list(CHROMIUM_FLAGS), **dict(launch_options or {})})
            context = await self._browser.new_context()
            self.pages = await asyncio.gather(*(context.new_page() for _ in range(size)))

            async def boot(page):
                await page.goto(url, wait_until="domcontentloaded")
                await page.wait_for_function(READY)
                await page.evaluate(READY_CHECK)
                if config is not None:
                    await page.evaluate(CALL, ["configure", [_config(config)]])

            await asyncio.gather(*(boot(page) for page in self.pages))
        except BaseException:
            await self.close()
            raise
        return self

    async def _batch(self, method: str, args: Sequence[Sequence]):
        if not self.pages:
            raise RuntimeError("The vector environment is closed")
        if len(args) != len(self.pages):
            raise ValueError(f"Expected {len(self.pages)} entries, got {len(args)}")

        async def run(index, page, param):
            async with self._locks[index]:
                return await page.evaluate(CALL, [method, param])

        async with self._batch_lock:
            results = await asyncio.gather(*(run(i, page, param) for i, (page, param) in enumerate(zip(self.pages, args))),
                                           return_exceptions=True)
        for result in results:
            if isinstance(result, BaseException):
                raise result
        return results

    async def reset(self, *, seeds: Sequence[int | str | None] | None = None, curriculum: Mapping | None = None):
        seeds = [None] * len(self.pages) if seeds is None else seeds
        return [_reset_result(r) for r in await self._batch("reset", [[_overrides(seed, curriculum, None)] for seed in seeds])]

    async def step(self, actions: Sequence[str | Mapping]):
        return [_step_result(r) for r in await self._batch("step", [[action] for action in actions])]

    async def save_state(self):
        return await self._batch("saveState", [[] for _ in self.pages])

    async def load_state(self, snapshots: Sequence[Mapping]):
        return [_reset_result(r) for r in await self._batch("loadState", [[snapshot] for snapshot in snapshots])]

    async def close(self):
        async with self._batch_lock:
            try:
                if self._browser:
                    await self._browser.close()
            finally:
                self.pages = []
                self._browser = None
                if self._playwright:
                    await self._playwright.stop()
                    self._playwright = None

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        await self.close()


async def _vector_example(url):
    async with await AsyncVectorWFCSpatial.create(3, url, {"channels": []}) as pool:
        await pool.reset(seeds=range(3))
        origin, *_ = await pool.save_state()
        await pool.load_state([origin] * 3)
        results = await pool.step([{"type": "ROTATE", "yaw": yaw} for yaw in (-45, 0, 45)])
        assert len({r[-1]["telemetry"]["pose_gt"]["yaw"] for r in results}) == 3
        print("Vector fork: 3 distinct branches")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default=DEFAULT_URL)
    parser.add_argument("--rgb", action="store_true", help="Render RGB on every step")
    parser.add_argument("--vector", action="store_true", help="Also exercise concurrent forks")
    args = parser.parse_args()
    rng = random.Random(12)
    with WFCSpatialGym(args.url, {"channels": ["rgb"] if args.rgb else [], "budget": 32,
                                 "curriculum": {"sensor": {"res": [160, 90]}}}) as env:
        obs, _ = env.reset(seed=2**72 + 7)
        print(obs["task_prompt"]["text"])
        actions = [{"type": "MOVE_AND_LOOK", "distance": rng.uniform(.25, 2), "yaw": rng.uniform(-90, 90)} for _ in range(8)]
        for action in actions[:4]:
            env.step(action)
        checkpoint = env.save_state()
        first = [env.step(action) for action in actions[4:]]
        env.load_state(checkpoint)
        assert first == [env.step(action) for action in actions[4:]], "Restored rollout did not match"
        env.load_state(checkpoint)
        env.step({"type": "ROTATE", "yaw": 90})
        _, reward, terminated, truncated, info = env.step({"type": "STOP"})
        assert terminated and not truncated and env.verify_trace()["ok"]
        print(json.dumps({"reward": reward, "verification": info["telemetry"]["verification"]}, ensure_ascii=False))
    if args.vector:
        asyncio.run(_vector_example(args.url))


if __name__ == "__main__":
    main()
