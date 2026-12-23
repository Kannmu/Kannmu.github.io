"""Precompute potentially visible batches for coarse floor cells. Offline only."""
from pathlib import Path
import json,sys
import numpy as np
import open3d as o3d
from scipy.spatial import cKDTree

root=Path(sys.argv[1])
file=Path('public/games/tidekeep/island.json')
scene=json.loads(file.read_text())
batch=np.array(scene['batches'])
data=np.load(root/'island.npy',mmap_mode='r')
t=data[:,:9].reshape(-1,3,3)
assert len(t)*3==scene['vertices']
# Mirror the stable packing order, without decoding quantized vertex data.
key=np.load(root/'batches.npy')
solver=o3d.t.geometry.RaycastingScene(nthreads=8)
solver.add_triangles(np.ascontiguousarray(t.reshape(-1,3)),np.arange(len(t)*3,dtype='uint32').reshape(-1,3))
f=np.load(root/'floor.npy')
y,x,l=np.where(f)
eyes=np.column_stack(((x-1080)*.1+.05,(y-1040)*.1+.05,f[y,x,l]*.01+1.6))
rng=np.random.default_rng(539)
eyes=rng.permutation(eyes)
_,samples=np.unique((eyes//2.6).astype(int),axis=0,return_index=True)
sector,indices=np.unique((eyes[:,:2]//10).astype(int),axis=0,return_inverse=True)
seen=np.zeros((len(sector),len(batch)),bool)
for i in range(0,len(samples),20):
    ids=samples[i:i+20]
    rays=rng.standard_normal((len(ids),24576,6),dtype=np.float32)
    rays[:,:,:3]=eyes[ids,None]
    hit=solver.cast_rays(o3d.core.Tensor(rays),nthreads=9)['primitive_ids'].numpy()
    for src,row in zip(ids,hit):
        seen[indices[src],key[row[row<len(key)]]]=True
centers=(batch[:,6:9]+batch[:,9:12])*.5
radius=np.linalg.norm(batch[:,9:12]-centers,axis=1)
neighbours=cKDTree(centers).query_ball_tree(cKDTree(centers),13)
sectors={}
for i,xy in enumerate(sector):
    # Include views on both sides of every join. Keep nearby geometry even
    # when it is occluded, including the reverse sides of reflected objects.
    mask=seen[(np.abs(sector-xy)<=1).all(axis=1)].any(axis=0)
    for j in np.flatnonzero(mask):
        mask[neighbours[j]]=True
    mask|=np.linalg.norm(centers[:,:2]-(xy+.5)*10,axis=1)<23+radius
    mask|=batch[:,12].astype(bool)
    sectors[','.join(map(str,xy))]=np.packbits(mask,bitorder='little').tobytes().hex()
scene['sectors']=sectors
file.write_text(json.dumps(scene,separators=(',',':')))
print('Visibility sectors',len(sector))
