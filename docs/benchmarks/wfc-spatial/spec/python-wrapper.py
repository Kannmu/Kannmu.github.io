"""WFC-Spatial 2.0 (or replay 1.0), Python 3.10+. pip install playwright; playwright install chromium.
Example: python python-wrapper.py http://localhost:8000/benchmarks/wfc-spatial/runner.html
No Gymnasium dependency. step returns observation, reward (0–1), terminated, truncated, info.
"""
from contextlib import AbstractContextManager
import json
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode
from playwright.sync_api import sync_playwright


class WFCSpatial(AbstractContextManager):
    def __init__(self, url='https://kannmu.top/benchmarks/wfc-spatial/', **config):
        u = urlsplit(url)
        query = dict(parse_qsl(u.query), headless='1')
        query['v'] = config.get('v', query.get('v', '2.0'))
        self.pw = sync_playwright().start()
        try:
            self.browser = self.pw.chromium.launch(args=[
                '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
            self.page = self.browser.new_page()
            self.page.goto(urlunsplit(u._replace(query=urlencode(query))))
            self.page.wait_for_function("window.KannmuBench?.wfcSpatial || document.querySelector('#error, #errors')?.textContent")
            if not self.page.evaluate('Boolean(window.KannmuBench?.wfcSpatial)'):
                raise RuntimeError(self.page.locator('#error, #errors').first.inner_text())
            config.setdefault('v', query['v'])
            config.setdefault('batch_mode', True)
            self.call('configure', config)
        except BaseException:
            self.pw.stop()
            raise

    def call(self, method, *args):
        return self.page.evaluate('([method,args]) => window.KannmuBench.wfcSpatial[method](...args)', [method, args])

    def reset(self, *, seed):
        return self.call('reset', {'seed': str(seed)}), {}

    def step(self, action):
        result = self.call('step', action)
        info, done = result['info'], result['done']
        report = self.call('evaluate') if done else None
        truncated = done and report['reason'] == 'BUDGET'
        if report:
            info['evaluation'] = report
        reward = report['metrics'].get('score', report['metrics']['SR'] * 100) / 100 if done else 0
        return result['observation'], reward, done and not truncated, truncated, info

    def __exit__(self, *_):
        try:
            self.browser.close()
        finally:
            self.pw.stop()


if __name__ == '__main__':
    import sys
    with WFCSpatial(*sys.argv[1:2], obs=['step_index', 'task_prompt', 'collision']) as env:
        for seed in (42091, 42092):
            obs, _ = env.reset(seed=seed)
            env.step('MOVE_FORWARD')
            _, _, _, _, info = env.step('STOP')
            print(json.dumps(info['evaluation']))  # JSONL, one report per seed
