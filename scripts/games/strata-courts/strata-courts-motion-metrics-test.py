"""CPU controls: synthetic signals validate the detector only; never reported as gameplay evidence."""
import importlib.util
from pathlib import Path
import unittest
import numpy as np

spec=importlib.util.spec_from_file_location('motion_metrics',Path(__file__).with_name('strata-courts-motion-metrics.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class MotionControls(unittest.TestCase):
    def test_fft_spots_periodic_axes_and_diagonals_not_nearby_or_noise(self):
        y,x=np.indices((256,384));rng=np.random.default_rng(74471)
        noise=rng.normal(.0,.015,x.shape)
        for period,dir,detected in [(16.,x,True),(16.,y,True),(16.,x+y,True),(16.,x-y,True),(12.,x,False),(19.,y,False),(16.,0*x,False)]:
            with self.subTest(period=period,direction=dir[0,1]-dir[0,0],detected=detected):
                field=.32*np.sin(2*np.pi*dir/period)+noise;s,_=m.spectrum(field,574)
                self.assertEqual(not m.fft_gate([s]*8)['passed'],detected)

    def test_reprojection_compensates_a_one_pixel_camera_translation(self):
        h,w=96,160; yy,xx=np.indices((h,w));jx,jy=m.sample_grid((h,w),0)
        # Fronto-parallel plane at z=-5, with a perspective ray length at each pixel.
        coords=[(2*(xx+.5+jx)/w-1),(.5-(yy+.5+jy)/h)*2*h/w];d=(5*np.sqrt(1+coords[0]**2+coords[1]**2)).astype('f4')
        p=dict(depth=d,kind=np.zeros((h,w)),micro=np.zeros((h,w)),normal=np.broadcast_to([0,0,1],(h,w,3)))
        pose=dict(right=[1,0,0],up=[0,1,0],front=[0,0,-1],position=[0,0,0],tx=1,ty=h/w)
        valid,warp=m.same_surface(p,p,{**pose,'position':[10/w,0,0]},pose,0,0)
        self.assertGreater(valid.mean(),.94);np.testing.assert_allclose(warp(xx.astype('f4'))[valid],(xx+1)[valid],atol=.0002)
        behind={**p,'depth':d+2};bad,_=m.same_surface(p,behind,pose,pose,0,0);self.assertFalse(bad.any())

    def test_displaced_shadow_and_exposure_pulse_are_not_stable(self):
        h,w=150,320; x=np.indices((h,w))[1];a=m.edges((x>130).astype('f4'),.0125);mask=np.ones((h,w),bool)
        self.assertEqual(m.displacement(a,a,mask)['p95px'],0)
        self.assertGreater(m.displacement(a,np.roll(a,11,axis=1),mask)['p95px'],9)
        self.assertIsNone(m.displacement(a,a,np.zeros_like(mask))['p95px'])
        self.assertTrue(m.exposures(np.exp2(np.linspace(-.2,.2,60)))['passed'])
        self.assertFalse(m.exposures([1]*24+[1.6]+[1]*35)['passed'])
        self.assertFalse(m.exposures([1,0,1])['passed'])

if __name__=='__main__': unittest.main()
