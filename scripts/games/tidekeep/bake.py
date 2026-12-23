"""Bake Cycles direct and indirect irradiance onto the packed UV receiver."""
import bpy,sys
from pathlib import Path
import numpy as np
root=Path(sys.argv[-2])
data=np.load(root/'baker.npz')
p,uv,size=data['xyz'],data['uv'],int(data['size'])
scene=bpy.context.scene
prefs=bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type='OPTIX'
prefs.refresh_devices()
for d in prefs.devices:d.use=d.type=='OPTIX'
assert any(d.use for d in prefs.devices)
c=scene.cycles
c.device='GPU'
c.samples=int(sys.argv[-1])
c.use_adaptive_sampling=False
c.max_bounces=5
c.diffuse_bounces=4
c.glossy_bounces=2
c.sample_clamp_indirect=4
c.caustics_reflective=False
c.caustics_refractive=False
c.use_denoising=False

mesh=bpy.data.meshes.new('Receiver')
mesh.vertices.add(len(p)*3)
mesh.vertices.foreach_set('co',p.ravel())
mesh.loops.add(len(p)*3)
mesh.loops.foreach_set('vertex_index',np.arange(len(p)*3,dtype='i'))
mesh.polygons.add(len(p))
mesh.polygons.foreach_set('loop_start',np.arange(len(p),dtype='i')*3)
mesh.update(calc_edges=True)
layer=mesh.uv_layers.new()
layer.data.foreach_set('uv',uv.ravel())
ob=bpy.data.objects.new('Receiver',mesh)
scene.collection.objects.link(ob)
# Only the original, textured scene participates in shadowing and interreflection.
for key in ('diffuse','glossy','shadow','transmission','volume_scatter'):
    setattr(ob,'visible_'+key,False)
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active=ob
ob.select_set(True)
mat=bpy.data.materials.new('Diffuse receiver')
mat.use_nodes=True
tree=mat.node_tree
tree.nodes.clear()
diff=tree.nodes.new('ShaderNodeBsdfDiffuse')
diff.inputs[0].default_value=(1,1,1,1)
tree.links.new(diff.outputs[0],tree.nodes.new('ShaderNodeOutputMaterial').inputs[0])
tex=tree.nodes.new('ShaderNodeTexImage')
tex.image=bpy.data.images.new('Irradiance',width=size,height=size,alpha=True,float_buffer=True)
tex.image.colorspace_settings.name='Non-Color'
tree.nodes.active=tex
mesh.materials.append(mat)
scene.render.bake.target='IMAGE_TEXTURES'
print('Baking',len(p),size,c.samples,flush=True)
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=0,use_clear=True)
pixels=np.empty((size,size,4),'f')
tex.image.pixels.foreach_get(pixels.ravel())
print('Received',np.percentile(pixels[:,:,1],[10,50,75,90,98,100]),flush=True)
np.save(root/'irradiance.npy',pixels.astype('f2'))
