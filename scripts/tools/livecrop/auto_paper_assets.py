"""Build release 3.0.0 figures and tables from the frozen model and browser QA."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import PercentFormatter

HERE = Path(__file__).resolve().parent
PUBLIC = HERE.parents[2] / 'docs/tools/livecrop'
PAPER = HERE / 'auto-paper'
VARIANTS = {'joint': 'Joint', 'weak_only': 'Weak only', 'human_only': 'Human only',
            'gaic_area_center_heuristic': 'Area and center'}
TRANSFORMS = ('crop', 'rotation', 'perspective')
COLORS = ('#206763', '#557185', '#a24937', '#3a4349')


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def gaic_metrics(scores, key):
    return scores[key] if key == 'gaic_area_center_heuristic' else scores[key]['gaic']


def plot(scores, path):
    config = {'font.size': 9, 'pdf.fonttype': 42, 'axes.spines.top': False, 'axes.spines.right': False}
    with plt.rc_context(config):
        fig, (weak, gaic) = plt.subplots(1, 2, figsize=(6.5, 2.35), layout='constrained',
                                        gridspec_kw={'width_ratios': [1.2, 1]})
        for i, key in enumerate(tuple(VARIANTS)[:3]):
            ys = [scores[key]['weak_pair_accuracy'][view] for view in TRANSFORMS]
            weak.bar([k+(i-1)*.25 for k in range(3)], ys, width=.23, label=VARIANTS[key], color=COLORS[i], zorder=3)
        weak.set_title('(a) Weak pair agreement', loc='left', fontweight='bold')
        weak.set(ylim=(0,1.07), xticks=range(3), xticklabels=['Crop', 'Rotation', 'Perspective'],
                 yticks=[0,.25,.5,.75,1])
        weak.yaxis.set_major_formatter(PercentFormatter(xmax=1))
        weak.axhline(.5, color='#667784', lw=.8, ls='--', zorder=2)
        weak.legend(loc='upper center', bbox_to_anchor=(.5,-.22), ncol=3, frameon=False, fontsize=8, borderaxespad=0,
                    handlelength=1.1, handletextpad=.35, columnspacing=.65)
        weak.grid(axis='y', color='#dce4e8')
        gaic.set_title('(b) Rating of first result', loc='left', fontweight='bold')
        gaic.set(xlim=(1,5), ylim=(3.55,-.55), yticks=range(4), yticklabels=VARIANTS.values(),
                 xticks=[1,2,3,4,5], xlabel='Mean opinion score')
        gaic.spines['left'].set_visible(False)
        gaic.tick_params(axis='y', length=0)
        gaic.grid(axis='x', color='#dce4e8')
        for i, key in enumerate(VARIANTS):
            v = gaic_metrics(scores,key)['top1_mos']
            gaic.hlines(i,1,v,color=COLORS[i],lw=1.2)
            gaic.plot(v,i,'o',color=COLORS[i],ms=5)
        fig.savefig(path, metadata={'Author':'Kannmu', 'CreationDate':None})
        plt.close(fig)


def macros(model, qa):
    src = model['training']
    test = model['test']
    scores = test['scores']
    search = qa['search']
    joint = scores['joint']['gaic']
    values = {'Params':f"{model['parameters']:,}", 'Bytes':f"{model['bytes']:,}",
              'WeakTest':f"{test['weak']['sources']:,}", 'GaicTest':test['human']['sources'],
              'GaicRectangles':f"{test['human']['rectangles']:,}", 'Candidates':search['candidates'],
              'JointPairs':f"{joint['pair_accuracy']:.2%}", 'JointMOS':f"{joint['top1_mos']:.3f}",
              'PriorMOS':f"{gaic_metrics(scores, 'gaic_area_center_heuristic')['top1_mos']:.3f}",
              'Chrome':qa['browser'], 'SearchRuns':search['runs'],
              'SearchMedian':f"{search['p50_ms']:.1f}", 'SearchTail':f"{search['p95_ms']:.1f}"}
    lines = [r'% Generated from the frozen training record and website QA.']
    lines.extend(r'\newcommand{\LC'+key+'}{'+str(val).replace('%',r'\%')+'}' for key,val in values.items())
    lines.append(r'\newcommand{\LCSplitRows}{%')
    splits = (src['train'], src['validation'], test)
    for label, key, unit in (('Unsplash','weak','sources'), ('GAIC','human','sources'), ('GAIC annotations','human','rectangles')):
        lines.append(label+' & '+' & '.join(f'{s[key][unit]:,}' for s in splits)+r' \\')
    lines.extend(('}', r'\newcommand{\LCWeakRows}{%'))
    for key,label in tuple(VARIANTS.items())[:3]:
        lines.append(label+' & '+' & '.join(f"{100*scores[key]['weak_pair_accuracy'][t]:.2f}" for t in TRANSFORMS)+r' \\')
    lines.extend(('}', r'\newcommand{\LCGaicRows}{%'))
    for key,label in VARIANTS.items():
        m = gaic_metrics(scores,key)
        lines.append(f"{label} & {100*m['pair_accuracy']:.2f} & {m['spearman']:.3f} & {m['top1_mos']:.3f}"+r' \\')
    return '\n'.join([*lines, '}', ''])


def assemble(qa_dir):
    model, qa = read(PUBLIC / 'auto-model.json'), read(qa_dir / 'site-qa.json')
    artifact = model['artifact']
    raw = (PUBLIC / artifact).read_bytes()
    if (len(raw) != model['bytes'] or hashlib.sha256(raw).hexdigest() != model['sha256']
            or qa['weights'] != '/tools/livecrop/'+artifact):
        raise ValueError('The model, weights, and website report must identify the same artifact')
    if qa['suggested'] != 3 or qa['fallback'] != 'cpu' or qa['backend'] != 'webgpu' or qa['missingWeight'] != 'no result':
        raise ValueError('The report must cover three results, hardware WebGPU, and the fallback states')
    figs = PAPER / 'figures'
    figs.mkdir(exist_ok=True)
    for name in ('stream-original.jpg', *(f'stream-result-{i}.jpg' for i in range(1,4))):
        shutil.copyfile(qa_dir / name, figs / name)
    plot(model['test']['scores'], figs / 'evaluation.pdf')
    (PAPER / 'measurements.tex').write_text(macros(model,qa),encoding='ascii',newline='\n')
    report = dict(qa['search'])
    for key in ('p50_ms', 'p95_ms'):
        report[key] = round(report[key],1)
    release = {
        'name':'LiveCrop Lite', 'version':'3.0.0', 'released':'2026-11-30', 'author':'Kannmu',
        'task':'Rank rendered photographic views proposed by a bounded quadrilateral search',
        'model_card':'auto-model.json', 'artifact':artifact, 'sha256':model['sha256'],
        'browser': {'version':qa['browser'], 'cpu':'Intel Core i5-13600K', 'search_backend':'CPU JavaScript',
                    'render_backend':qa['backend'], 'fallback':qa['fallback'], 'results_returned':qa['suggested'],
                    'batch_images_verified':len(qa['batch']), 'missing_weight':qa['missingWeight'],
                    'reference_search':report,
                    'timing_scope':'Warm call with the image proxy and weights loaded; excludes decode, preview, and encoding.'},
        'paper':'livecrop-auto.pdf', 'latex_source':'/downloads/livecrop-auto-3.0.0-tex.zip',
        'archive_reports':{'rectangles':'livecrop-lite.pdf','corner_recovery':'livecrop-quad.pdf'},
    }
    (PUBLIC / 'auto-release.json').write_text(json.dumps(release,indent=2,allow_nan=False)+'\n',encoding='ascii')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('site_qa_dir', type=Path)
    assemble(parser.parse_args().site_qa_dir)
