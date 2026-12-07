"""Controls for attribution (never an alternative motion pass/fail test)."""
import importlib.util
from pathlib import Path
import unittest
import numpy as np

spec=importlib.util.spec_from_file_location('spectrum_explain',Path(__file__).with_name('strata-courts-spectrum-explain.py'))
e=importlib.util.module_from_spec(spec);spec.loader.exec_module(e)


class AttributionControls(unittest.TestCase):
    def test_exact_complex_bins_even_for_diagonal_on_nonsquare_crops(self):
        rows,cols=137,208;y,x=np.indices((rows,cols));f=(.3*np.cos(2*np.pi*(x-y)/16)+.07*np.sin(2*np.pi*y/16)+np.random.default_rng(42).normal(0,.01,(rows,cols))).astype('f4')
        s,_=e.m.spectrum(f,3171)
        for k,axis in enumerate(e.m.SPECTRA):
            p=e.BinProbe(f.shape,axis);v=p.coefficients(f[p.crop]);self.assertAlmostEqual(abs(v[0])**2,s['power'][k],delta=2e-8);self.assertAlmostEqual((abs(v[1:])**2).mean(),s['adjacent'][k],delta=1e-10)

    def test_real_contributions_include_destructive_interference(self):
        p=e.BinProbe((128,128),'y');y,x=np.indices((128,128));wave=np.cos(2*np.pi*y/16);mask=x<64;full=[];left=[];right=[]
        for f in range(8):
            s=np.roll(wave,f,axis=0)*np.where(mask,1.,-.6);full.append(p.coefficients(s));left.append(p.coefficients(s*mask));right.append(p.coefficients(s*~mask))
        l=e.projection(left,full);r=e.projection(right,full);self.assertGreater(l['signedFraction'],1);self.assertLess(r['signedFraction'],0);self.assertAlmostEqual(l['signedFraction']+r['signedFraction'],1,places=10);self.assertAlmostEqual(l['coherence'],1,places=10)

    def test_flat_patch_removes_within_plane_noise_not_depth_discontinuities(self):
        y,x=np.indices((6,16));z=np.where(x<8,1.,2.);g={'kind':0*x,'micro':0*x,'depth':z,'normal':np.broadcast_to([0,0,1.],(*z.shape,3))};l=z+(.1*(-1.)**(x+y));np.testing.assert_allclose(e.surface_means(g,l),z,atol=1e-6)

    def test_projected_static_world_point_moves_not_screen_lattice(self):
        shape=(128,192);pose={'right':[1,0,0],'up':[0,1,0],'front':[0,0,1],'position':[0,0,0],'tx':1,'ty':1};a={'pose':pose,'phase':3};world=e.point_at(96,64,a,2,shape)
        np.testing.assert_allclose(e.project_point(world,a,shape),[96,64],atol=1e-6)
        b={'pose':{**pose,'position':[0,world[2]/32,0]},'phase':3};np.testing.assert_allclose(e.project_point(world,b,shape),[96,66],atol=1e-6)


if __name__=='__main__':unittest.main()
