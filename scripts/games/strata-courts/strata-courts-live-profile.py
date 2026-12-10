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
    ap.add_argument('--run', action='store_true', help='Run down the arrival gallery across a district edge before turning')
    args = ap.parse_args()
    route = urljoin(args.base.rstrip('/')+'/', 'games/strata-courts/')
    with sync_playwright() as pw:
        browser = smoke.launch_chromium(pw, args.chromium)
        try:
            with smoke.guarded_context(browser, viewport={'width': 1920, 'height': 1080},
                                       device_scale_factor=1, reduced_motion='reduce') as context:
                # The shared guard records only submissions that consumed an actual canvas texture.
                page=context.new_page(); errors=[];smoke.watch_errors(page,errors)
                page.goto(smoke.safe_url(route,seed=args.seed))
                page.wait_for_function("document.querySelector('#game').dataset.state==='ready'", timeout=120000)
                page.locator('#start-game').click()
                start=page.evaluate('strataSmoke.frameCount')
                origin=page.evaluate('strataSmoke.frames.at(-1).camera.position')
                if args.run:
                    page.keyboard.down('Shift'); page.keyboard.down('d')
                    try:
                        page.wait_for_function('n=>strataSmoke.frameCount>=n+240',arg=start,timeout=120000)
                    finally:
                        page.keyboard.up('d'); page.keyboard.up('Shift')
                    walked=page.evaluate('strataSmoke.frames.at(-1).camera.position')
                page.keyboard.down('l')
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
                print(json.dumps({'seed':args.seed,'runEnd':walked if args.run else None,'startPosition':origin,'viewport':[1920,1080],'devicePixelRatio':1,'submittedFrames':len(data),
                  'internalSizes':sizes,'submissionFPS':1000*len(spans)/sum(spans),
                  'submissionIntervalMs':{'p50':percentile(spans,.5),'p95':percentile(spans,.95)},
                  'queueCompletionMs':{'p50':percentile([f['completionMs'] for f in frames if f['completionMs'] is not None],.5),
                                       'p95':percentile([f['completionMs'] for f in frames if f['completionMs'] is not None],.95)}},indent=2))
        finally: browser.close()


if __name__=='__main__': main()
