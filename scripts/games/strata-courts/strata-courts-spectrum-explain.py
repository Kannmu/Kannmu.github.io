"""Explain a captured *spatial* 1/16-pixel peak. Does not change or run the acceptance gate.

python -B strata-courts-spectrum-explain.py CAPTURE --out NEW_DIR [--axis y --start 3]
Reads the original hash-verified GPU readbacks and the completed motion-metrics report.
Selects the strongest 8-frame spatial window by default. Keep the unmasked, full-resolution
FFT and its existing threshold authoritative. Signed contributions below can cancel: they
are not area percentages or independent powers. Synthetic matte uses only the measured
G-buffer; it is not a relit reference, a ground truth, or evidence that GI is correct.
"""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import zlib

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

spec=importlib.util.spec_from_file_location('motion_metrics',Path(__file__).with_name('strata-courts-motion-metrics.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
DIRS={'x':(0,1),'y':(1,0),'xy':(1,1),'x-y':(-1,1)}


class BinProbe:
    """The same centered 64-multiple crop, Hann, DC subtraction, target and neighbours."""
    def __init__(self,shape,axis):
        H,W=shape;h,w=H//64*64,W//64*64
        if min(h,w)<64: raise ValueError('Capture too small for 1/16 and phase null')
        self.y0=(H%64)//2;self.x0=(W%64)//2;self.crop=np.s_[self.y0:self.y0+h,self.x0:self.x0+w]
        self.win=np.outer(np.hanning(h),np.hanning(w));self.win/=self.win.sum();dy,dx=DIRS[axis];self.dy=dy;self.dx=dx
        offs=np.array([0,-5,-4,-3,-2,2,3,4,5]);self.y=np.exp(-2j*np.pi*np.outer(dy*(h//16+offs)/h,np.arange(h)))
        self.x=np.exp(-2j*np.pi*np.outer(dx*(w//16+offs)/w,np.arange(w)));self.carrier=self.y[0,:,None]*self.x[0,None,:]

    def coefficients(self,s):
        z=(s-s.mean())*self.win
        if not self.dx: return self.y@z.sum(axis=1)
        if not self.dy: return self.x@z.sum(axis=0)
        return np.einsum('kh,hw,kw->k',self.y,z,self.x,optimize=True)


def projection(a,full):
    p=np.asarray(a);f=np.asarray(full)[:,0];s=p[:,0];den=float(np.vdot(f,f).real);own=float(np.vdot(s,s).real);cross=np.vdot(f,s);near=float((np.abs(p[:,1:])**2).sum()/8)
    ratio=lambda x,y:float(x/y) if y>1e-30 else None
    return dict(signedFraction=ratio(cross.real,den),ownPowerOverFull=ratio(own,den),ownOverAdjacent=ratio(own,near),
                coherence=ratio(abs(cross),np.sqrt(den*own)),relativePhaseDeg=float(np.angle(cross,deg=True)) if own and den else None)


def choose(records,axis,start):
    width=m.POLICY['fftWindow'];spectra=[r['spatial'] for r in records]
    if len(records)<width:raise ValueError('Incomplete spatial window')
    candidates=[]
    for i in range(len(records)-width+1):
        a,b=m.ratios(spectra[i:i+width]);c=np.minimum(a,b)
        for k,key in enumerate(m.SPECTRA):
            if (axis is None or axis==key) and (start is None or i==start):candidates.append((float(c[k]),i,key,float(a[k]),float(b[k])))
    if not candidates:raise ValueError('Invalid spatial window')
    return max(candidates)


def residual(s):return s-nd.gaussian_filter(s,3.)


def geometric_masks(p):
    def span(s):return nd.maximum_filter(s,7)-nd.minimum_filter(s,7)
    z=p['depth'];g=p['normal'];hit=z>0;k=p['kind'];micro=p['micro'];direct=p['direct']>.003
    edge=(span(k)>0)|(span(micro)>0)|(span(z)>.08+.03*z)
    for j in range(3):edge|=span(g[:,:,j])>.2
    return {'geomBoundary7':edge,'geomInterior7':~edge,'geomBoundary17':nd.maximum_filter(edge,11),'opaque':hit&(k!=7),'sky':~hit,'water':k==7,
            'directLit':direct,'directDark':~direct,'interiorLit':~edge&direct&hit,'interiorDark':~edge&~direct&hit,
            'near0to5m':hit&(z<5.),'farBeyond18m':z>18.,'normalX':np.abs(g[:,:,0])>.85,'normalY':np.abs(g[:,:,1])>.85,'normalZ':np.abs(g[:,:,2])>.85}


def surface_means(p,luma):
    """Assign a single observed mean to each connected geometry patch. A control
    preserving coarse surface contrast but *no* texture/noise within a patch;
    it is not an independent light solver. Sky is joined only to adjacent sky.
    """
    h,w=luma.shape;idx=np.arange(h*w,dtype=np.int32).reshape(h,w);z=p['depth'];k=p['kind'];micro=p['micro'];normal=p['normal'];a=[];b=[]
    for first,second in [(np.s_[:,:-1],np.s_[:,1:]),(np.s_[:-1,:],np.s_[1:,:])]:
        u,v=z[first],z[second];valid=(k[first]==k[second])&(micro[first]==micro[second])&(np.abs(u-v)<.04+.012*np.minimum(u,v))&(np.sum(normal[first]*normal[second],axis=-1)>.98)
        valid|=(u<0)&(v<0);a.append(idx[first][valid]);b.append(idx[second][valid])
    a,b=np.concatenate(a),np.concatenate(b);graph=coo_matrix((np.ones(len(a),dtype='u1'),(a,b)),shape=(h*w,h*w)).tocsr();n,labels=connected_components(graph,directed=False)
    means=np.bincount(labels,weights=luma.ravel(),minlength=n)/np.bincount(labels,minlength=n);return means[labels].reshape(h,w).astype('f4')


def point_at(x,y,row,depth,shape):
    h,w=shape;pose=row['pose'];jx,jy=m.sample_grid(shape,row['phase']);u=(2*(x+.5+jx)/w-1)*pose['tx'];v=(1-2*(y+.5+jy)/h)*pose['ty']
    ray=np.asarray(pose['front'])+u*np.asarray(pose['right'])+v*np.asarray(pose['up']);return np.asarray(pose['position'])+depth*ray/np.linalg.norm(ray)


def project_point(world,row,shape):
    h,w=shape;pose=row['pose'];jx,jy=m.sample_grid(shape,row['phase']);p=world-np.array(pose['position']);z=p@pose['front']
    if z<=0:return None
    return np.array([(.5+.5*(p@pose['right'])/(z*pose['tx']))*w-.5-jx,(.5-.5*(p@pose['up'])/(z*pose['ty']))*h-.5-jy])


def explain(directory,axis=None,start=None):
    D=directory;manifest=json.loads((D/'capture.json').read_text('utf-8'));metrics=json.loads((D/'metrics.json').read_text('utf-8'));rows=[json.loads(line) for line in (D/'frames.jsonl').read_text('utf-8').splitlines()]
    shape=manifest['h'],manifest['w'];strength,first,axis,adj,null=choose(metrics['records'],axis,start);probe=BinProbe(shape,axis);sl=probe.crop
    selected=rows[first:first+m.POLICY['fftWindow']];all_bins=[];masks={};refs={};tiles=[];relposes=[];centre=len(selected)//2
    for j,row in enumerate(selected):
        i=row['index'];pic=np.asarray(Image.open(D/row['png']));raw=zlib.decompress((D/row['field']).read_bytes());
        if hashlib.sha256(raw).hexdigest()!=row['fieldSHA256'] or hashlib.sha256(pic.tobytes()).hexdigest()!=row['rgbaSHA256']:raise ValueError('Capture hash mismatch')
        p=m.unpack(raw,shape);l=(pic[:,:,:3]@np.array([.2126,.7152,.0722],dtype='f4'))/255.;z=residual(l)[sl];f=probe.coefficients(z);all_bins.append(f)
        expected=metrics['records'][i]['spatial']['power'][m.SPECTRA.index(axis)]
        if not np.isclose(abs(f[0])**2,expected,rtol=3e-4,atol=2e-14):raise ValueError('Did not reproduce official raw power')
        k=p['kind'];hit=p['depth']>0;g=p['normal'];parts=geometric_masks(p)
        for id in np.unique(k):parts['kind'+str(int(id))]=k==id
        for name,mask in parts.items():masks.setdefault(name,{})[j]=probe.coefficients(z*mask[sl])
        # Geometry-only controls never see the scene illumination. The separately
        # labelled surface-mean control retains just ONE observed level per patch.
        for name,s in {'surfaceMeans':surface_means(p,l),'unlitMatte':np.where(hit,.5+.28*g[:,:,0]-.36*g[:,:,1]+.19*g[:,:,2],.12),'normalY':g[:,:,1],
                        'depthLog':np.log1p(np.where(hit,p['depth'],80.)),'skyVisibility':(~hit).astype('f4'),'measuredDirect':p['direct']}.items():
            refs.setdefault(name,[]).append(probe.coefficients(residual(s.astype('f4'))[sl]))
        h,w=z.shape;contrib=((z-z.mean())*probe.win*probe.carrier).reshape(h//64,64,w//64,64).sum(axis=(1,3));tiles.append((contrib*np.conj(f[0])).real)
        if j==centre:anchor_z=p['depth'].copy();anchor_l=z.copy();im=Image.fromarray(pic).convert('RGB')
    full=np.asarray(all_bins);d=float(np.sum(abs(full[:,0])**2));heat=np.sum(tiles,axis=0)/max(d,1e-30);top=[];anchors=[];dr=ImageDraw.Draw(im)
    for index in np.argsort(heat.ravel())[::-1][:8]:
        ty,tx=np.unravel_index(index,heat.shape);y=64*int(ty);x=64*int(tx);X=x+probe.x0;Y=y+probe.y0;fraction=float(heat.flat[index]);top.append(dict(x=X,y=Y,signedFraction=fraction));
        dr.rectangle((X,Y,X+63,Y+63),outline=(255,128,0),width=2);dr.text((X+2,Y+2),f'{fraction:.1%}',fill=(255,128,0));
        tile=np.abs(anchor_l[y:y+64,x:x+64])*(anchor_z[Y:Y+64,X:X+64]>0);ay,ax=np.unravel_index(tile.argmax(),tile.shape)
        if tile[ay,ax]>0:anchors.append(point_at(X+ax,Y+ay,selected[centre],float(anchor_z[Y+ay,X+ax]),shape))
    phases=np.angle(full[:,0]);moves=[]
    for a in anchors:
        coords=[project_point(a,r,shape) for r in selected];
        if any(c is None for c in coords):continue
        delta=np.diff(np.asarray(coords),axis=0);pred=-2*np.pi*(delta[:,0]*probe.dx+delta[:,1]*probe.dy)/16.;err=np.angle(np.exp(1j*(np.diff(phases)-pred)));moves.append(float(np.sqrt(np.mean(err**2))*180/np.pi))
    zero=np.zeros(9,dtype='complex128');report=dict(frameIndices=[r['index'] for r in selected],axis=axis,originalWindowOverAdjacent=adj,originalWindowOverPhaseNull=null,
      originalSpatialGate=metrics['checks']['spatialFFT'],noReplacementDecision=True,phaseDegrees=np.degrees(phases).tolist(),top64pxTiles=top,
      phaseRmsDegreesIfScreenLocked=float(np.sqrt(np.mean(np.angle(np.exp(1j*np.diff(phases)))**2))*180/np.pi),phaseRmsDegreesForStaticWorldAnchors=moves,
      masks={n:projection([rows.get(i,zero) for i in range(len(full))],full) for n,rows in masks.items()},controls={n:projection(s,full) for n,s in refs.items()},
      interpretation='Masked residual coefficients add complex-linearly for disjoint masks only. Signed fractions include cancellation, not shares of variance; masks such as kind, orientation and distance overlap. Anchor model ignores occlusion and changing contrast. Matte/normal/depth controls are synthetic G-buffer probes, not an unbiased GI reference.')
    return report,im


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('capture',type=Path);cli.add_argument('--out',required=True,type=Path);cli.add_argument('--axis',choices=DIRS);cli.add_argument('--start',type=int);a=cli.parse_args()
    result,image=explain(a.capture,a.axis,a.start);a.out.mkdir(parents=True,exist_ok=False);(a.out/'explanation.json').write_text(json.dumps(result,indent=2,allow_nan=False),encoding='utf-8');image.save(a.out/'contributing-tiles.png');print(json.dumps({k:result[k] for k in ('frameIndices','axis','originalWindowOverAdjacent','originalWindowOverPhaseNull','originalSpatialGate','phaseRmsDegreesIfScreenLocked','phaseRmsDegreesForStaticWorldAnchors')}))
