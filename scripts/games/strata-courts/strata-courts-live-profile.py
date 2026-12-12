"""Measure presented-compute submissions while actually turning in the 1080p game.

This is NOT a native-resolution benchmark: it records every size picked by the
production quality governor. The separate Dawn benchmark pins internal resolution.
"""
import argparse
from collections import Counter
from importlib import import_module
import json
from math import ceil, dist, floor
from urllib.parse import urljoin

from playwright.sync_api import sync_playwright

smoke = import_module('strata-courts-smoke')


def percentile(seq, p):
    return sorted(seq)[ceil(len(seq)*p)-1]


def frame_stats(frames):
    times = [f['submittedAt'] for f in frames]
    spans = [b-a for a,b in zip(times,times[1:])]
    completion = [f['completionMs'] for f in frames]
    path = [f['camera']['position'] for f in frames]
    pages = {tuple(floor((v+2)/32) for v in pose) for pose in path}
    return {'travelMetres':sum(dist(a,b) for a,b in zip(path,path[1:])), 'pages':len(pages),
            'giSteps':Counter(f['camera']['giStep'] for f in frames),
            'frames': len(times), 'submissionFPS': 1000*len(spans)/sum(spans),
            'internalSizes': Counter('x'.join(map(str,f['target'])) for f in frames),
            'submissionIntervalMs': {k:percentile(spans,p) for k,p in [('p50',.5),('p95',.95),('max',1)]},
            'queueCompletionMs': {k:percentile(completion,p) for k,p in [('p50',.5),('p95',.95)]}}


def crypt_walk(page):
    # Fixed real-world marks in sun-court: leave the coffered axis, turn
    # down the stair, then follow the two reveals to the submerged bed.
    route = [('w', 2, 15), ('a', 0, 2.61), ('w', 2, -16.14), ('d', 0, 7.23),
             ('s', 2, -3.23), ('d', 0, 17.52), ('s', 2, 2.24)]
    start = page.evaluate('() => {strataSmoke.frameLimit=8192;return strataSmoke.frameCount}')
    page.keyboard.down('Shift')
    try:
        for key, axis, goal in route:
            page.keyboard.down(key)
            try:
                page.wait_for_function(
                    '([k,x,s]) => s*(strataSmoke.frames.at(-1).camera.position[k]-x)>=0',
                    arg=[axis,goal,-1 if key in 'wa' else 1],timeout=20000)
            finally:
                page.keyboard.up(key)
    finally:
        page.keyboard.up('Shift')
    end = page.evaluate('strataSmoke.frameCount')
    page.wait_for_function('n=>strataSmoke.frames.some(f=>f.number===n&&f.completionMs!==null)',arg=end)
    frames = page.evaluate('([a,b])=>strataSmoke.frames.filter(f=>f.number>a&&f.number<=b)',arg=[start,end])
    assert len(frames)==end-start, 'Incomplete run window'
    for frame in frames:
        smoke.check_lit_passes(frame['passes'])
    assert frames[-1]['camera']['position'][1] < -9, 'Did not reach the submerged floor'
    return frame_stats(frames)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('base')
    ap.add_argument('--seed', default='sun-court')
    ap.add_argument('--chromium')
    ap.add_argument('--run', action='store_true', help='Run down the arrival gallery across a district edge before turning')
    ap.add_argument('--forward', action='store_true', help='Run along the main axis instead of across the gallery')
    ap.add_argument('--crypt', action='store_true', help='Measure the entire sun-court descent, including first movement')
    args = ap.parse_args()
    if args.crypt and (args.seed != 'sun-court' or args.run or args.forward):
        ap.error('--crypt uses its own sun-court route instead of --run/--forward')
    key='w' if args.forward else 'd'
    route = urljoin(args.base.rstrip('/')+'/', 'games/strata-courts/')
    with sync_playwright() as pw:
        browser = smoke.launch_chromium(pw, args.chromium)
        try:
            with smoke.guarded_context(browser, viewport={'width': 1920, 'height': 1080},
                                       device_scale_factor=1, reduced_motion='reduce') as context:
                # The shared guard records only submissions that consumed an actual canvas texture.
                page=context.new_page(); errors=[];smoke.watch_errors(page,errors)
                page.goto(smoke.safe_url(route+('zh/' if args.crypt else ''),seed=args.seed))
                page.wait_for_function("document.querySelector('#game').dataset.state==='ready'", timeout=120000)
                if args.crypt:
                    page.wait_for_timeout(1600)  # title dwell, before the timed input window
                page.locator('#start-game').click()
                if args.crypt:
                    stats = crypt_walk(page)
                    smoke.assert_guards(page)
                    assert not errors, errors
                    print(json.dumps({'seed':args.seed,'viewport':[1920,1080],'crypt':stats},indent=2))
                    return
                start=page.evaluate('strataSmoke.frameCount')
                origin=page.evaluate('strataSmoke.frames.at(-1).camera.position')
                if args.run:
                    page.keyboard.down('Shift'); page.keyboard.down(key)
                    try:
                        page.wait_for_function('n=>strataSmoke.frameCount>=n+240',arg=start,timeout=120000)
                    finally:
                        page.keyboard.up(key); page.keyboard.up('Shift')
                    walked=page.evaluate('strataSmoke.frames.at(-1).camera.position')
                    running=page.evaluate("strataSmoke.frames.filter(f=>f.session==='playing'&&f.completionMs!==null).slice(-120)")
                page.keyboard.down('l')
                try:
                    page.wait_for_function('n=>strataSmoke.frameCount>=n+360',arg=start,timeout=120000)
                finally:
                    page.keyboard.up('l')
                frames=page.evaluate("strataSmoke.frames.filter(f=>f.session==='playing'&&f.completionMs!==null).slice(-120)")
                smoke.assert_guards(page)
                assert not errors, errors
                assert frames[0]['camera']['front'] != frames[-1]['camera']['front'], 'Camera did not turn'
                for f in frames: smoke.check_lit_passes(f['passes'])
                result={'seed':args.seed, 'viewport':[1920,1080], 'devicePixelRatio':1,
                        'startPosition':origin, 'turning':frame_stats(frames)}
                if args.run:
                    assert sum((b-a)**2 for a,b in zip(origin,walked))>1, 'Camera did not travel'
                    result.update(runEnd=walked, running=frame_stats(running), runKey=key)
                print(json.dumps(result,indent=2))
        finally: browser.close()


if __name__=='__main__': main()
