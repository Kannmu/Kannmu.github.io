"""Validate exports and assemble the release card, paper figures, and measured values."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import shutil
import zipfile

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
from PIL import Image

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


def assemble(run,replay,qa):
    fit=read(run/'fit.json'); ev=read(run/'evaluation.json'); bench=read(qa/'browser.json'); qa_result=verify_archive(qa)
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
                   'paired_mos_delta_ci95':['mean Lite minus reference score','2.5th percentile','97.5th percentile'],'replicates':5000},
          'method_keys':{'uniform':'expected value of a uniform random choice','center':'candidate closest to centered 80% width and height','prior':'same area and center preferences, no visual term','visual':'learned visual score alone','v5':'frozen quad-energy V5 best weights on the same rectangles','lite':'released score','oracle':'highest recorded rating for each image'},
          'scope':'Official GAIC conference test images and their rated rectangles; browser suggestions use a separate grid for the chosen ratio.',
          'paper':'livecrop-lite.pdf','latex_source':'/downloads/livecrop-lite-1.0.0-tex.zip','website':'https://kannmu.top/tools/livecrop/'}
    (PUBLIC/'release.json').write_text(json.dumps(card,indent=2,allow_nan=False)+'\n',encoding='utf8')
    figs=PAPER/'figures';figs.mkdir(parents=True,exist_ok=True)
    for label in ('stream','architecture'):
        for panel in ('source','result'):shutil.copyfile(qa/f'{label}-{panel}.jpg',figs/f'{label}-{panel}.jpg')
    plt.rcParams.update({'font.size':9,'axes.spines.top':False,'axes.spines.right':False,'figure.facecolor':'white','pdf.fonttype':42,'axes.labelcolor':'#243e38'})
    fig,ax=plt.subplots(1,2,figsize=(6.35,1.75),layout='constrained')
    epochs=[r['epoch'] for r in fit['history']]; sel=fit['selected_epoch']-1
    for axes,key,label in zip(ax,['train_loss','val_pair_accuracy'],['Training loss','Correct pairs on validation (%)']):
        vals=[r[key]*(100 if key.startswith('val') else 1) for r in fit['history']];axes.plot(epochs,vals,color='#286958',lw=1.6)
        axes.scatter(epochs[sel],vals[sel],c='#ad552a',s=24,zorder=4);axes.set(xlabel='Epoch',ylabel=label);axes.grid(axis='y',alpha=.23)
    fig.savefig(figs/'learning.pdf',metadata={'Author':'Kannmu'});plt.close(fig)
    fig,ax=plt.subplots(figsize=(6.15,1.65),layout='constrained');labels=['Area and center','V5','Fixed center','Uniform choice'];keys=['prior','v5','center','uniform'];pairs=ev['paired_mos_delta_ci95']
    for i,k in enumerate(keys):
        m,lo,hi=pairs[k];ax.errorbar(m,i,xerr=[[m-lo],[hi-m]],fmt='o',capsize=3,color='#a65a34' if m<0 else '#286958')
    ax.axvline(0,c='#56625e',lw=.8);ax.set(yticks=range(4),yticklabels=labels,xlim=(-.2,.95),xlabel='Mean rating for Lite minus the rating for the named rule');ax.grid(axis='x',alpha=.2)
    fig.savefig(figs/'differences.pdf',metadata={'Author':'Kannmu'});plt.close(fig)
    (PAPER/'measurements.tex').write_text('\\newcommand{\\medianms}{%.1f}\n\\newcommand{\\tailms}{%.1f}\n'%(bench['p50_ms'],bench['p95_ms']),encoding='ascii')
    print(json.dumps({'verification':qa_result,'browser':bench,'weight_ratio':ev['v5_checkpoint_bytes']/fit['bytes']},indent=2))


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('run',type=Path);parser.add_argument('replay',type=Path);parser.add_argument('browser_output',type=Path)
    a=parser.parse_args();assemble(a.run,a.replay,a.browser_output)
