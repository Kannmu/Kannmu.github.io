"""Render the survey in a persistent Cycles session. Depth is radial, in metres."""
import bpy, json, sys
from pathlib import Path
from math import pi, radians
args=sys.argv[sys.argv.index('--')+1:]
folder=Path(args[0])
width,spp=map(int,args[1:3])
scene=bpy.context.scene
cam=scene.camera
survey=json.loads(scene['survey'])
prefs=bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type='OPTIX'
prefs.refresh_devices()
for d in prefs.devices:d.use=d.type=='OPTIX'
assert any(d.use for d in prefs.devices)
c=scene.cycles
c.device='GPU'
c.samples=spp
c.use_denoising=True
c.denoiser='OPENIMAGEDENOISE'
c.denoising_use_gpu=False
c.use_adaptive_sampling=True
c.adaptive_threshold=.048
c.adaptive_min_samples=min(spp,4)
c.max_bounces=5
c.diffuse_bounces=3
c.glossy_bounces=3
c.sample_clamp_indirect=6
c.caustics_reflective=False
c.caustics_refractive=False
c.use_auto_tile=True
c.tile_size=1792
r=scene.render
r.use_persistent_data=True
r.resolution_percentage=100
r.resolution_x=width
r.resolution_y=width//2
r.image_settings.file_format='PNG'
r.image_settings.color_mode='RGB'
r.image_settings.compression=12
scene.view_layers[0].use_pass_z=True
t=bpy.data.node_groups.new('Camera negative','CompositorNodeTree')
scene.compositing_node_group=t
layers=t.nodes.new('CompositorNodeRLayers')
n=t.nodes.new('CompositorNodeOutputFile')
n.directory=str(folder)
n.format.media_type='IMAGE'
n.format.file_format='OPEN_EXR'
n.format.color_depth='16'
n.format.exr_codec='ZIP'
n.file_output_items.new('FLOAT','depth')
t.links.new(layers.outputs['Depth'],n.inputs[0])
t.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
t.links.new(layers.outputs['Image'],t.nodes.new('NodeGroupOutput').inputs[0])
base=scene.view_settings.exposure
for k in args[3:] or survey:
    if k=='poster':
        v=survey['skiff']
        cam.data.type='PERSP'
        cam.data.lens=24.5
        cam.rotation_euler=(pi/2+radians(v['pitch']),0,-radians(v['yaw']))
    else:
        v=survey[k]
        cam.data.type='PANO'
        cam.rotation_euler=(pi/2,0,0)
    cam.location=v['eye']
    scene.view_settings.exposure=base+v['ev']
    print('Rendering',k,flush=True)
    n.file_name=k+'-'
    r.filepath=str(folder/(k+'.png'))
    bpy.ops.render.render(write_still=True)
(folder/'survey.json').write_text(json.dumps(survey))
