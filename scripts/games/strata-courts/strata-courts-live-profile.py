"""Measure presented-compute submissions while actually turning in the 1080p game.

This is NOT a native-resolution benchmark: it records every size picked by the
production quality governor. The separate Dawn benchmark pins internal resolution.
"""
import argparse
from collections import Counter
from importlib import import_module
import json
from math import ceil
from urllib.parse import urljoin

from playwright.sync_api import sync_playwright

smoke = import_module('strata-courts-smoke')


def percentile(seq, p):
    return sorted(seq)[ceil(len(seq)*p)-1]


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('base')
    ap.add_argument('--seed', default='sun-court')
    ap.add_argument('--chromium')
    ap.add_argument('--low-power', action='store_true', help='Request the low-power adapter; report the actual adapter, not the hint')
    args = ap.parse_args()
    route = urljoin(args.base.rstrip('/')+'/', 'games/strata-courts/')
    with sync_playwright() as pw:
        browser = smoke.launch_chromium(pw, args.chromium)
        try:
            with smoke.guarded_context(browser, viewport={'width': 1920, 'height': 1080},
                                       device_scale_factor=1, reduced_motion='reduce') as context:
                # Only request adapter preference; the device may ignore it. Do not mask
                # WebDriver or modify the compute pipelines, scheduler or cursor guards.
                context.add_init_script('''(() => {
                    const gpu=globalThis.GPU?.prototype;if(!gpu)return;
                    const acquire=gpu.requestAdapter;
                    gpu.requestAdapter=async function(opts){const a=await acquire.call(this,%s);
                      if(a)globalThis.strataProfileAdapter={vendor:a.info.vendor,architecture:a.info.architecture,device:a.info.device,description:a.info.description};return a;};
                })()''' % ("{...opts,powerPreference:'low-power'}" if args.low_power else 'opts'))
                # The shared guard records only submissions that consumed an actual canvas texture.
                page=context.new_page(); errors=[];smoke.watch_errors(page,errors)
                page.goto(smoke.safe_url(route,seed=args.seed))
                page.wait_for_function("document.querySelector('#game').dataset.state==='ready'", timeout=120000)
                page.locator('#start-game').click()
                start=page.evaluate('strataSmoke.frameCount')
                page.keyboard.down('l')  # actual first-person camera yaw binding
                try:
                    page.wait_for_function('n=>strataSmoke.frameCount>=n+360',arg=start,timeout=120000)
                finally:
                    page.keyboard.up('l')
                frames=page.evaluate("strataSmoke.frames.filter(f=>f.session==='playing'&&f.completionMs!==null).slice(-120)")
                data=[(f['submittedAt'],*f['target']) for f in frames]
                smoke.assert_guards(page)
                assert not errors,errors
                assert len(frames)>=2 and frames[0]['camera']['front']!=frames[-1]['camera']['front'], 'Camera did not turn'
                for f in frames: smoke.check_lit_passes(f['passes'])
                spans=[b[0]-a[0] for a,b in zip(data,data[1:])]; sizes=Counter(f'{w}x{h}' for _,w,h in data)
                print(json.dumps({'seed':args.seed,'requestedLowPower':args.low_power,'adapter':page.evaluate('globalThis.strataProfileAdapter??null'),'viewport':[1920,1080],'devicePixelRatio':1,'submittedFrames':len(data),
                  'internalSizes':sizes,'submissionFPS':1000*len(spans)/sum(spans),
                  'submissionIntervalMs':{'p50':percentile(spans,.5),'p95':percentile(spans,.95)},
                  'queueCompletionMs':{'p50':percentile([f['completionMs'] for f in frames if f['completionMs'] is not None],.5),
                                       'p95':percentile([f['completionMs'] for f in frames if f['completionMs'] is not None],.95)}},indent=2))
        finally: browser.close()


if __name__=='__main__': main()
