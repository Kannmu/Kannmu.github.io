"""Validate exports and assemble the release card, paper figures, and measured values."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import shutil
import zipfile

import numpy as np
from PIL import Image

from paper_assets import render_paper_assets

HERE=Path(__file__).resolve().parent
SITE=HERE.parents[2]; PUBLIC=SITE/'docs/tools/livecrop'; PAPER=HERE/'paper'
def read(p): return json.loads(p.read_text(encoding='utf8'))
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()


def verify_archive(qa):
    manifest=read(qa/'crops.json'); seen=[]; max_mean=0.
    with zipfile.ZipFile(qa/'batch.zip') as z:
        assert z.testzip() is None and json.loads(z.read('livecrop.json'))==manifest
        for r in manifest['photos']:
            seen.append(r['output']); src=PUBLIC/'stream.webp' if r['file']=='stream.webp' else SITE/'docs/img/Photography/Architecture/P1230474.jpg'
            src=Image.open(src).convert('RGB'); b=r['crop'];x,y,w,h=[b[k] for k in ('x','y','width','height')]
            result=Image.open(io.BytesIO(z.read(r['output']))).convert('RGB');assert result.size==(w,h)
            original=np.array(src.crop((x,y,x+w,y+h)), dtype='f4');err=float(np.abs(np.asarray(result)-original).mean());max_mean=max(max_mean,err)
            assert err<3,(r['file'],err)
        assert len(set(seen))==len(seen) and set(z.namelist())==set(seen+['livecrop.json'])
        assert z.read(seen[1])==(qa/'single.png').read_bytes()
    rotated=np.asarray(Image.open(qa/'rotated.png').convert('RGB'));middle=rotated.shape[1]//2
    assert rotated[0,middle,0]>rotated[0,middle,2]+100 and rotated[-1,middle,2]>int(rotated[-1,middle,0])+100
    return {'verified_files':len(seen),'max_mean_abs_rgb_difference_8bit':max_mean,'exif_orientation_6_verified':True}


def paired_outcomes(rows, evaluation):
    ids = [f"{row['id']}.jpg" for row in rows]
    digest = hashlib.sha256(('\n'.join(ids) + '\n').encode()).hexdigest()
    if (len(set(ids)) != len(ids) or len(ids) != evaluation['test_images']
            or digest != evaluation['test_ids_sha256'] or sum(row['n'] for row in rows) != evaluation['candidates']):
        raise ValueError('The archived rows do not match the evaluated test split')
    for key, expected in evaluation['means_mos_midrank_spearman'].items():
        if not np.allclose(np.mean([row[key] for row in rows], axis=0), expected, rtol=0, atol=1e-12):
            raise ValueError(f'The archived rows do not reproduce the summary for {key}')
    outcomes = {}
    for key in ('v5', 'prior'):
        deltas = np.array([row['lite'][0] - row[key][0] for row in rows])
        outcomes[key] = {kind: int(np.count_nonzero(mask)) for kind, mask in (
            ('higher', deltas > 0), ('equal', deltas == 0), ('lower', deltas < 0),
        )}
    return outcomes


def assemble(run,replay,qa):
    fit=read(run/'fit.json'); ev=read(run/'evaluation.json'); bench=read(qa/'browser.json'); qa_result=verify_archive(qa)
    ev['paired_mos_outcomes'] = paired_outcomes(read(run/'per-image.json'), ev)
    digest=sha(run/'model.f16');name=f'model-v1-{digest[:8]}.bin'
    assert digest==sha(replay/'model.f16')==sha(PUBLIC/name)==fit['sha256']
    assert ev['quantized_same_winner']==ev['test_images'] and ev['paired_mos_delta_ci95']['v5'][1]>0
    bench['p50_ms']=round(bench['p50_ms'],2);bench['p95_ms']=round(bench['p95_ms'],2)
    card={'name':'LiveCrop Lite','version':'1.0.0','released':'2026-11-30','author':'Kannmu','task':'Rank axis-aligned rectangular crops in a browser',
          'model':{'file':name,'sha256':digest,'bytes':fit['bytes'],'trainable_parameters':fit['parameters'],'format':'little-endian IEEE float16, LCL1',
                   'descriptor':'96x96 RGB, eight integral maps, a 4x4 grid per crop, then 128-24-1 with ReLU',
                   'shape_coefficients':{'sqrt_fraction_of_area':fit['area_weight'],'negative_center_distance_in_half_widths':fit['center_weight']}},
          'training':{k:fit[k] for k in ('seed','torch','device','sources','excluded','split_sha256','history','selected_epoch','val_pair_accuracy','test_pair_accuracy_fp32','gaic_calibration_images','calibration_mos')},
          'evaluation':ev,'benchmark':bench,'release_checks':{'identical_digest_on_training_replay':True,**qa_result},
          'units':{'means_mos_midrank_spearman':['mean opinion score of selected crop (1 to 5)','within-image percentile with midranks (0 to 1)','mean within-image Spearman correlation'],
                   'paired_mos_delta_ci95':['mean Lite minus reference score','2.5th percentile','97.5th percentile'],'replicates':5000,
                    'paired_mos_outcomes':'Counts of images on which Lite selects a crop with a higher, equal, or lower rating than the named method.'},
          'method_keys':{'uniform':'expected value of a uniform random choice','center':'candidate closest to centered 80% width and height','prior':'same area and center preferences, no visual term','visual':'learned visual score alone','v5':'frozen quad-energy V5 best weights on the same rectangles','lite':'released score','oracle':'highest recorded rating for each image'},
          'scope':'Official GAIC conference test images and their rated rectangles; browser suggestions use a separate grid for the chosen ratio.',
          'paper':'livecrop-lite.pdf','latex_source':'/downloads/livecrop-lite-1.0.0-tex.zip','website':'https://kannmu.top/tools/livecrop/'}
    (PUBLIC/'release.json').write_text(json.dumps(card,indent=2,allow_nan=False)+'\n',encoding='utf8')
    figs=PAPER/'figures';figs.mkdir(parents=True,exist_ok=True)
    for label in ('stream','architecture'):
        for panel in ('source','result'):shutil.copyfile(qa/f'{label}-{panel}.jpg',figs/f'{label}-{panel}.jpg')
    render_paper_assets(card, PAPER)
    print(json.dumps({'verification':qa_result,'browser':bench,'weight_ratio':ev['v5_checkpoint_bytes']/fit['bytes']},indent=2))


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('run',type=Path);parser.add_argument('replay',type=Path);parser.add_argument('browser_output',type=Path)
    a=parser.parse_args();assemble(a.run,a.replay,a.browser_output)
