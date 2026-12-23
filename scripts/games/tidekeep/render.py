"""Offline film still for the menu and optional material checks."""
import bpy, json, sys
from pathlib import Path
from math import pi, radians
args=sys.argv[sys.argv.index('--')+1:]
folder=Path(args[0])
width,spp=map(int,args[1:3])
scene=bpy.context.scene
cam=scene.camera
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
c.adaptive_threshold=.023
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
for frame in args[3:] or ['poster']:
    if frame=='hall':
        cam.location=(.65,23.7,14.48)
        cam.rotation_euler=(pi/2+radians(9),0,radians(-2))
        scene.view_settings.exposure=1.1
    elif frame=='court':
        cam.location=(-6,-14,14.48)
        cam.rotation_euler=(pi/2+radians(9),0,radians(-24))
        scene.view_settings.exposure=.1
    else:
        assert frame=='poster'
        cam.location=(.22,-97.25,7.64)
        cam.rotation_euler=(pi/2+radians(13),0,0)
        scene.view_settings.exposure=-.21
    r.filepath=str(folder/(frame+'.png'))
    bpy.ops.render.render(write_still=True)
