"""Offline audit of a strata-courts-roam capture (NumPy, SciPy, Pillow). Never substitutes for GPU timings.

Two residuals: spatial luma minus Gaussian trend, and luma minus the preceding lit frame
warped onto the same visible surface. FFT uses display pixels (no resize), exact 1/16 bins,
2-D Hann taper, and same-orientation neighbouring frequencies. Null: the same residual with
independent circular phase offsets per 64x64 tile. A strong 1-frame outlier or sustained
8-frame excess fails. Tests exercise positive/negative controls independently of screenshots.

Shadow edges: compare filtered direct-light gradient maxima on continuous opaque surfaces,
not silhouettes, brightness of a moving ROI, or unfiltered path samples. Report symmetric
95th-percentile edge displacement after motion compensation, in display pixels. This is a
screen-space diagnostic on this route, not a proof for arbitrary scenes or adapters.
"""
import argparse
import hashlib
import json
from pathlib import Path
import zlib

import numpy as np
from PIL import Image
from scipy import ndimage as nd

SPECTRA = ('x', 'y', 'xy', 'x-y')
POLICY = dict(blackMaxCode=1, fftWindow=8, sustainedPowerRatio=4., transientPowerRatio=16.,
              maxEVstep=.10, maxEVsecondDifference=.08, edgeP95At640px=3., minEdgesAt640px=32,
              minOverlapFraction=.05)


def spectrum(residual, seed):
    h, w = residual.shape
    # 64-pixel aligned crops give exact bins and uniformly sized null tiles.
    a = residual[(h % 64)//2:(h % 64)//2+h//64*64, (w % 64)//2:(w % 64)//2+w//64*64].astype('f4')
    h, w = a.shape
    window = np.outer(np.hanning(h), np.hanning(w)).astype('f4')
    def powers(arr):
        p = np.abs(np.fft.fft2((arr-arr.mean()) * window))**2 / window.sum()**2
        targets, near = [], []
        for dy, dx in [(0,1),(1,0),(1,1),(-1,1)]:
            y, x = dy*h//16, dx*w//16
            targets.append(p[y,x]); near.append(np.mean([p[(y+dy*k)%h,(x+dx*k)%w] for k in (-5,-4,-3,-2,2,3,4,5)]))
        return np.array(targets), np.array(near), p
    target, adjacent, fft = powers(a)
    rng = np.random.default_rng(seed); null = []
    for _ in range(6):
        shuffled = np.empty_like(a)
        for y in range(0,h,64):
            for x in range(0,w,64):
                shuffled[y:y+64,x:x+64] = np.roll(a[y:y+64,x:x+64],rng.integers(0,64,2),axis=(0,1))
        null.append(powers(shuffled)[0])
    return {'power':target.tolist(),'adjacent':adjacent.tolist(),'phaseNull':np.mean(null,axis=0).tolist()},fft


def ratios(entries):
    target,near,null = [np.mean([s[k] for s in entries],axis=0) for k in ('power','adjacent','phaseNull')]
    return target/np.maximum(near,1e-14),target/np.maximum(null,1e-14)


def fft_gate(entries):
    def peak(s):
        a,b = ratios(s); return np.minimum(a,b)
    each = np.array([peak([row]) for row in entries]); width = POLICY['fftWindow']
    sliding = np.array([peak(entries[i:i+width]) for i in range(len(entries)-width+1)])
    both = peak(entries); transient = np.max(each,axis=0)
    sustained = np.maximum(both,sliding.max(axis=0)) if sliding.size else both
    local,control=ratios(entries)
    return dict(binOrder=SPECTRA,meanOverAdjacent=local.tolist(),meanOverPhaseNull=control.tolist(),
                strongestSingle=transient.tolist(),strongestWindow=sustained.tolist(),
                passed=bool((transient<POLICY['transientPowerRatio']).all() and (sustained<POLICY['sustainedPowerRatio']).all()))


def exposures(values):
    a=np.array(values); valid=bool(np.all(np.isfinite(a)&(a>0)))
    ev=np.log2(a) if valid else np.zeros(len(a)); step=np.abs(np.diff(ev)); accel=np.abs(np.diff(ev,2))
    return dict(valid=valid,maxStepEV=float(step.max()),maxSecondDifferenceEV=float(accel.max()),
                passed=bool(valid and step.max()<=POLICY['maxEVstep'] and accel.max()<=POLICY['maxEVsecondDifference']))


def sample_grid(shape,phase):
    # The renderer's centered, one-based 16-phase Halton primary jitter.
    h,w=shape; j=phase%16+1; jx=int(f'{j:08b}'[::-1],2)/256.-.5; jy=j%3/3+(j//3)%3/9+(j//9)/27-.5
    return jx,jy


def unpack(b,shape):
    h,w=shape
    d=np.frombuffer(b,dtype=[('depth','<f4'),('direct','<f4'),('g','<f2',(4,))]).reshape(h,w)
    g=d['g'].astype('f4'); x,y=g[:,:,0],g[:,:,1]; z=1-np.abs(x)-np.abs(y); t=np.maximum(0,-z)
    normal=np.stack([x-np.where(x>=0,t,-t),y-np.where(y>=0,t,-t),z],axis=-1)
    normal/=np.maximum(1e-8,np.linalg.norm(normal,axis=-1))[:,:,None]
    return dict(depth=d['depth'],direct=d['direct'],normal=normal,kind=g[:,:,2],micro=g[:,:,3])


def same_surface(p,old,pose,prev_pose,phase,prev_phase):
    h,w=p['depth'].shape; yy,xx=np.mgrid[:h,:w].astype('f4'); jx,jy=sample_grid((h,w),phase)
    x=(2*(xx+.5+jx)/w-1)*pose['tx']; y=(1-2*(yy+.5+jy)/h)*pose['ty']
    vec=lambda v: np.array(v,dtype='f4')
    ray=vec(pose['front'])+x[:,:,None]*vec(pose['right'])+y[:,:,None]*vec(pose['up']);ray/=np.linalg.norm(ray,axis=-1)[:,:,None]
    point=ray*p['depth'][:,:,None]+vec(pose['position'])-vec(prev_pose['position']);z=point@vec(prev_pose['front']);div=np.maximum(.00001,z)
    oldjx,oldjy=sample_grid((h,w),prev_phase)
    u=(.5+.5*(point@vec(prev_pose['right']))/(div*prev_pose['tx']))*w-.5-oldjx
    v=(.5-.5*(point@vec(prev_pose['up']))/(div*prev_pose['ty']))*h-.5-oldjy
    valid=(z>0)&(u>=0)&(v>=0)&(u<w-1)&(v<h-1)&(p['depth']>0)&(p['kind']!=7)
    distance=np.linalg.norm(point,axis=-1); ix=np.clip(np.floor(u).astype('i4'),0,w-2); iy=np.clip(np.floor(v).astype('i4'),0,h-2)
    for dy,dx in [(0,0),(0,1),(1,0),(1,1)]:
        q=(iy+dy,ix+dx); valid &= (old['depth'][q]>0)&(np.abs(old['depth'][q]-distance)<.07+.015*distance)&(old['kind'][q]==p['kind'])&(old['micro'][q]==p['micro'])&((old['normal'][q]*p['normal']).sum(axis=-1)>.96)
    warp=lambda a: nd.map_coordinates(a,[v,u],order=1,mode='nearest',prefilter=False)
    return valid,warp


def edges(field,threshold):
    # Non-maximum suppression in the local gradient direction, gradient = scene-linear direct / px.
    smooth=nd.gaussian_filter(field,1.); gy,gx=np.gradient(smooth); strength=np.hypot(gx,gy)
    yy,xx=np.indices(field.shape,dtype='f4'); g=np.maximum(strength,1e-8)
    p=nd.map_coordinates(strength,[yy+gy/g,xx+gx/g],order=1,mode='nearest');q=nd.map_coordinates(strength,[yy-gy/g,xx-gx/g],order=1,mode='nearest')
    return (strength>=p)&(strength>=q)&(strength>threshold)


def displacement(a,b,mask):
    a=a&mask;b=b&mask
    if not a.any() or not b.any(): return dict(current=int(a.sum()),previous=int(b.sum()),p95px=None)
    dist=np.r_[nd.distance_transform_edt(~a)[b],nd.distance_transform_edt(~b)[a]]
    return dict(current=int(a.sum()),previous=int(b.sum()),p95px=float(np.percentile(dist,95)))


def shadow_mask(p,matched):
    # Reject edges of geometry/primitive IDs, water, sky, disocclusions. Stable thresholds are shared by both frames.
    smooth=nd.minimum_filter(matched.astype('u1'),size=5)>0
    for k in ('kind','micro'): smooth &= nd.maximum_filter(p[k],5)==nd.minimum_filter(p[k],5)
    normal=p['normal']; smooth &= sum((nd.maximum_filter(normal[:,:,i],5)-nd.minimum_filter(normal[:,:,i],5))**2 for i in range(3))<.08
    smooth &= nd.maximum_filter(p['depth'],5)-nd.minimum_filter(p['depth'],5)<.2+.06*p['depth']
    return smooth


def shadow(p,old_direct,matched):
    return displacement(edges(p['direct'],.0125),edges(old_direct,.0125),shadow_mask(p,matched))


def audit(dir):
    manifest=json.loads((dir/'capture.json').read_text('utf-8'));rows=[json.loads(s) for s in (dir/'frames.jsonl').read_text('utf-8').splitlines()]
    h,w=manifest['h'],manifest['w'];assert len(rows)==manifest['frames'] and all(row['index']==i and row['serial']==i+1+manifest['warm'] and row['phase']==(i+manifest['warm'])%16 for i,row in enumerate(rows)), 'Missing/duplicate/off-phase frames'
    records=[];seen=set();regions=set();chunks=set();installs=drops=0;old=None; old_row=None
    for i,row in enumerate(rows):
        pic=np.asarray(Image.open(dir/row['png']));assert pic.shape==(h,w,4) and pic.dtype==np.uint8 and np.all(pic[:,:,3]==255), 'Invalid RGBA frame'
        raw=zlib.decompress((dir/row['field']).read_bytes());assert len(raw)==h*w*16 and hashlib.sha256(raw).hexdigest()==row['fieldSHA256'] and hashlib.sha256(pic.tobytes()).hexdigest()==row['rgbaSHA256'], 'Tampered or truncated image/field'
        p=unpack(raw,(h,w));assert all(np.isfinite(p[k]).all() for k in p), 'Non-finite buffer'
        luma=(pic[:,:,:3]@np.array([.2126,.7152,.0722],dtype='f4'))/255.;p['luma']=luma
        spatial=luma-nd.gaussian_filter(luma,3.);s,fft=spectrum(spatial,i+1977)
        rec=dict(i=i,maxCode=int(pic[:,:,:3].max()),meanCode=float(luma.mean()*255),surfaceFraction=float((p['depth']>0).mean()),spatial=s)
        if i in (0,len(rows)//2,len(rows)-1):
            Image.fromarray(np.uint8(np.clip(128+spatial*512,0,255))).save(dir/f'residual-{i:03}.png')
            log=10*np.log10(1e-16+np.fft.fftshift(fft));Image.fromarray(np.uint8(np.clip((log+110)*255/90,0,255))).save(dir/f'spectrum-{i:03}.png')
        if old is not None:
            valid,warp=same_surface(p,old,row['pose'],old_row['pose'],row['phase'],old_row['phase']); rec['overlap']=float(valid.mean())
            residual=np.where(valid,luma-warp(old['luma']),0);rec['temporal'],_=spectrum(residual,i+10423)
            rec['edge']=shadow(p,warp(old['direct']),valid)
        regions.add(tuple(row['pose']['residency']));chunks.add(tuple(row['pose']['chunk'])); inst=len(row['events']['installs']); ev=len(row['events']['drops']);installs+=inst; drops+=ev
        expected={'cacheClears':0,'historyInvalidations':0,'pageInstalls':inst,'pageDrops':ev}
        rec['countersVerified']=row['delta']==expected and row['historyReprojected'] is True and row['countersOK'] is True and all(isinstance(row['counts'][k],int) and row['counts'][k]>=v for k,v in expected.items()) and (i==0 or all(row['counts'][k]-old_row['counts'][k]==v for k,v in expected.items()))
        seen.add(row['rgbaSHA256']);records.append(rec);old=p;old_row=row
    shadow_rows=[r['edge'] for r in records[1:]];minimum=max(12,round(POLICY['minEdgesAt640px']*w/640));limit=max(1.,POLICY['edgeP95At640px']*w/640)
    edge_ok=all(min(s['current'],s['previous'])>=minimum and s['p95px'] is not None and s['p95px']<=limit for s in shadow_rows)
    positions=np.array([r['pose']['position'] for r in rows]);yaw=np.array([r['pose']['yaw'] for r in rows]);moved=np.linalg.norm(np.diff(positions,axis=0),axis=-1)
    ex=exposures([r['exposure'] for r in rows]);spatial=fft_gate([r['spatial'] for r in records]);temporal=fft_gate([r['temporal'] for r in records[1:]])
    checks=dict(sixtyContinuous=len(rows)==60 and not manifest['smoke'],allReadbacksDistinct=len(seen)==len(rows),noBlack=all(r['maxCode']>POLICY['blackMaxCode'] for r in records),
        translationAndTurn=bool(moved.min()>0 and moved.sum()>=3.9 and np.ptp(yaw)>.6 and (len(rows)!=60 or moved.max()<.15)),physicalStreaming=len(regions)>=2 and len(chunks)>=2 and installs>0 and drops>0 and all(r['countersVerified'] for r in records),
        sufficientOverlap=all(r['overlap']>=POLICY['minOverlapFraction'] for r in records[1:]),exposureStable=ex['passed'],spatialFFT=spatial['passed'],temporalFFT=temporal['passed'],sameSurfaceShadowEdges=edge_ok)
    result=dict(policy=POLICY,seed=manifest['seed'],size=[w,h],frames=len(rows),readbacks=len(seen),installs=installs,drops=drops,
      checks=checks,passed=all(checks.values()),edgeLimitPx=limit,minMeasuredEdges=minimum,exposure=ex,spatialFFT=spatial,temporalFFT=temporal,records=records)
    (dir/'metrics.json').write_text(json.dumps(result,indent=2,allow_nan=False),encoding='utf-8');return result

def inspect_edge(directory,i):
    """Independent failure diagnosis only; it cannot change the gate or replace frames."""
    manifest=json.loads((directory/'capture.json').read_text('utf-8'));rows=[json.loads(s) for s in (directory/'frames.jsonl').read_text('utf-8').splitlines()]
    h,w=manifest['h'],manifest['w'];assert 0<i<len(rows);previous,current=rows[i-1:i+1]
    old,p=[unpack(zlib.decompress((directory/r['field']).read_bytes()),(h,w)) for r in (previous,current)]
    valid,warp=same_surface(p,old,current['pose'],previous['pose'],current['phase'],previous['phase']);mask=shadow_mask(p,valid)
    rendered=warp(old['direct']);a=edges(p['direct'],.0125)&mask;b=edges(rendered,.0125)&mask
    deep=nd.binary_erosion(mask,iterations=5);surfaces={}
    distA=nd.distance_transform_edt(~a);distB=nd.distance_transform_edt(~b);lost=b&(distA>3);gained=a&(distB>3)
    changed=lost|gained;delta=np.abs(p['direct']-rendered)
    for kind in np.unique(p['kind'][changed]):
        select=(p['kind']==kind)&changed; yy,xx=np.nonzero(select)
        surfaces[str(int(kind))]=dict(count=int(select.sum()),lost=int((lost&select).sum()),gained=int((gained&select).sum()),
          centroidXY=[float(xx.mean()),float(yy.mean())],boundsXY=[int(xx.min()),int(yy.min()),int(xx.max()),int(yy.max())],
          medianDepth=float(np.median(p['depth'][select])),medianAbsDirectDelta=float(np.median(delta[select])),p95AbsDirectDelta=float(np.percentile(delta[select],95)))
    source_edges=warp(edges(old['direct'],.0125).astype('f4'))>.4
    lit=np.asarray(Image.open(directory/current['png']).convert('RGB')); overlay=(lit*.45).astype('u1');overlay[a|b]=[30,230,110]
    overlay[nd.binary_dilation(lost,iterations=1)]=[55,150,255];overlay[nd.binary_dilation(gained,iterations=1)]=[255,65,35]
    viz=lambda a: np.uint8(255*np.clip(a,0,1)**.45);out=np.vstack([np.hstack([lit,overlay]),np.stack([np.hstack([viz(p['direct']),viz(rendered)])]*3,axis=-1)])
    Image.fromarray(out).save(directory/f'edge-{i:03}.png')
    report=dict(frame=i,previous=previous['pose'],current=current['pose'],canonical=displacement(a,b,mask),
                deepInterior5px=displacement(a,b,deep),extractEdgesBeforeWarp=displacement(a,source_edges,mask),
                validFraction=float(valid.mean()),testedMaskFraction=float(mask.mean()),strongEdgeGainLossByKind=surfaces,
                imageKey='Top: resolved lit / matched green, lost >3px blue, gained >3px red. Bottom: current direct / warped preceding direct, same display transfer.')
    (directory/f'edge-{i:03}.json').write_text(json.dumps(report,indent=2),encoding='utf-8');return report


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('capture',type=Path);cli.add_argument('--inspect-edge',type=int);args=cli.parse_args()
    if args.inspect_edge is not None:
        print(json.dumps(inspect_edge(args.capture,args.inspect_edge),indent=2));raise SystemExit(0)
    result=audit(args.capture)
    print(json.dumps({k:v for k,v in result.items() if k!='records'},indent=2));raise SystemExit(0 if result['passed'] else 1)
