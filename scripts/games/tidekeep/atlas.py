"""Pack per-triangle Cycles irradiance charts. Fine mouldings get one irradiance texel."""
from pathlib import Path
import sys
import numpy as np
from scipy.spatial import cKDTree
from numba import njit

root=Path(sys.argv[1])
data=np.load(root/'world.npy',mmap_mode='r')
hits=np.load(root/'hits.npz')
f=np.load(root/'floor.npy')
y,x,l=np.where(f)
points=np.column_stack(((x-1080)*.1+.05,(y-1040)*.1+.05,f[y,x,l]*.01+1.52))
tree=cKDTree(points[::7])
visible=hits['visible']
p=data[:,:9].reshape(-1,3,3)
center=p.mean(1)
z=data[:,10]
dist=tree.query(center,workers=8)[0]
near=cKDTree(center[visible]).query(center,distance_upper_bound=1.6,workers=8)[0]
area=.5*np.linalg.norm(np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]),axis=1)
keep=visible | (dist<1.2) | ((z<=3)&(near<.098)) | ((z==7)&(near<.24)) | ((near<1.55)&(area>.35))
# Retain long faces crossing the playable volume and the islands on the horizon.
keep |= ((z<=3)&(area>.032)) | ((z<=3)&(area>.003)&(near<.48)) | ((z==6)&(area>30)) | (z==8)
print('Triangles',keep.sum(),np.bincount(z[keep].astype(int)),flush=True)
a=data[keep].copy()
t=a[:,:9].reshape(-1,3,3)
flip=hits['flip'][keep]
t[flip]=t[flip,::-1]
# Put the longest edge opposite the UV origin. The adjacent edges form the
# chart axes, longest first in the packing direction.
edges=np.linalg.norm(t[:,[2,0,1]]-t[:,[1,2,0]],axis=-1)
start=edges.argmax(1)
t[:]=t[np.arange(len(t))[:,None],(start[:,None]+np.arange(3))%3]
u,v=t[:,1]-t[:,0],t[:,2]-t[:,0]
w,h=np.linalg.norm(u,axis=1),np.linalg.norm(v,axis=1)
normal=np.cross(u,v)
normal/=np.maximum(np.linalg.norm(normal,axis=1)[:,None],1e-9)
distance=dist[keep]
# Large slabs can straddle a whole courtyard even when their centres are far away.
distance=np.maximum(.5,distance-np.minimum(4,.38*np.maximum(w,h)))
scale=np.interp(distance,[0,2,5,10,19,33,65,150],[19,17,11,6,3,1.9,.8,.22])
scale[a[:,10]>=4]*=.38
scale[~visible[keep]]*=.085
scale*=np.sqrt(np.maximum(.09, 2*area[keep]/(w*h)))
scale[a[:,9]==11]=0
@njit
def arrange(w,h,size):
    corners=np.zeros((len(w),2),np.int32)
    x,y,line=0,0,0
    for i in np.argsort(-h):
        if x+w[i]>size:
            x=0
            y+=line
            line=0
        corners[i,0]=x
        corners[i,1]=y
        x+=w[i]
        line=max(line,h[i])
    return corners,y+line

size=4096
for factor in np.arange(1.25,.15,-.035):
    dims=(np.stack([w,h],axis=-1)*(scale*factor)[:,None]).clip(0,630)
    dims[np.prod(dims,axis=-1)<2.9]=0
    wh=(np.ceil(dims)+1).astype(np.int32)
    corner,height=arrange(wh[:,0],wh[:,1],size)
    if height<=size:break
print('Atlas',size,height,'density factor',round(factor,3),'detailed',sum(wh[:,0]>1),flush=True)
assert height<=size
np.savez(root/'charts.npz',corner=corner,wh=wh,size=size)
np.save(root/'island.npy',a)
# Shift the bake surface slightly into the open hemisphere, with edges
# inset by a few centimetres to keep the bake clear of adjoining solids.
t+=normal[:,None]*.003
middle=t.mean(1)
diff=middle[:,None]-t
t+=diff*np.minimum(.18,.034/np.maximum(.0001,np.linalg.norm(diff,axis=-1)))[:,:,None]
# Cycles samples pixel centres. Single-texel triangles straddle just one centre.
uv=np.repeat((corner+.5)[:,None],3,axis=1)
uv[:,1,0]+=wh[:,0]-1
uv[:,2,1]+=wh[:,1]-1
uv+=(uv-uv.mean(1)[:,None])*(.18/np.maximum(1,wh-1))[:,None]
uv[wh[:,0]==1]+=np.array([[-.38,-.33],[.38,-.33],[0,.4]])
np.savez(root/'baker.npz',xyz=t.copy(),uv=(uv/size).astype('f'),size=size)
