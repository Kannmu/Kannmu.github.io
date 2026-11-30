"""Assemble release 2.0.0 from the frozen model card and browser test output."""
import argparse
import json
from pathlib import Path
import shutil

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt


HERE = Path(__file__).resolve().parent
PUBLIC = HERE.parents[2] / 'docs/tools/livecrop'
PAPER = HERE / 'quad-paper'


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def prepare(warp_report, site_report):
    gpu = warp_report['gpu']
    if not gpu or gpu['isFallbackAdapter'] or warp_report['errors']:
        raise ValueError('The rendering report must come from a working hardware adapter')
    if site_report['backend'] != 'webgpu' or site_report['mobileFallback'] != 'cpu' or not site_report['modelReady']:
        raise ValueError('The website report must verify the model and both renderer paths')
    if not (PUBLIC / 'quad-model-meta.json').is_file():
        raise FileNotFoundError('Missing the trained model card')
    benches = warp_report['benches']
    if len(benches) != 2 or any(not b['webgpu'] or not b['cpu'] for b in benches):
        raise ValueError('Both reference sizes must have timings for both backends')
    for b in benches:
        for backend in ('webgpu', 'cpu'):
            b[backend] = {key: round(value, 1) for key, value in b[backend].items()}
    cases = warp_report['cases']
    return {
        'name': 'LiveCrop Lite', 'version': '2.0.0', 'author': 'Kannmu', 'released': '2026-11-30',
        'task': 'Propose and edit quadrilaterals for on-device projective rectification',
        'model_card': 'quad-model-meta.json',
        'renderer': {
            'backends': ['webgpu', 'cpu'], 'browser': warp_report['chrome'],
            'cpu': warp_report['cpu'],
            'gpu': next((a['deviceString'] for a in warp_report['adapters']
                         if gpu['vendor'].casefold() in a['deviceString'].casefold()), gpu['architecture']),
            'adapter': gpu, 'warmups_per_backend': 3, 'benchmarks': benches,
            'timing_scope': 'Projective transform and canvas return; image decode and output encoding run separately',
            'checks': {
                'cases': cases, 'largest_premultiplied_rgb_difference_8bit': max(r['maxPremul'] for r in cases),
                'largest_alpha_difference_8bit': max(r['maxAlpha'] for r in cases),
                'cpu_tile_difference_8bit': warp_report['tileError'], 'device_fallback': warp_report['resilience'],
            },
        },
        'website_checks': site_report,
        'paper': 'livecrop-quad.pdf', 'latex_source': '/downloads/livecrop-quad-2.0.0-tex.zip',
        'rectangular_baseline': 'release.json',
    }


def paper_assets(card, qa):
    figs = PAPER / 'figures'
    figs.mkdir(exist_ok=True)
    for panel in ('source', 'result'):
        name = f'facade-{panel}.jpg'
        shutil.copyfile(qa / name, figs / name)
    renderer = card['renderer']
    values = {'Chrome': renderer['browser'], 'GPULarge': f"{renderer['benchmarks'][1]['webgpu']['p50']:.1f}",
              'CPULarge': f"{renderer['benchmarks'][1]['cpu']['p50']:.1f}",
              'MaxRGB': renderer['checks']['largest_premultiplied_rgb_difference_8bit'],
              'MaxAlpha': renderer['checks']['largest_alpha_difference_8bit']}
    perf = read(PUBLIC / card['model_card'])['performance']
    values['InferenceMedian'] = f"{perf['warm_quad_prediction']['p50_ms']:.1f}"
    values['AllCandidatesMedian'] = f"{perf['warm_all_candidates']['p50_ms']:.1f}"
    values['InferenceRuns'] = perf['measured_runs']
    facade = card['website_checks']['facade']['destination']
    values['FacadeSize'] = f"${facade['width']}\\times{facade['height']}$"
    rows = [r'% Generated from quad-release.json by quad_release.py.']
    rows += [rf'\newcommand{{\LC{key}}}{{{value}}}' for key, value in values.items()]
    rows.append(r'\newcommand{\LCPerfRows}{%')
    with plt.rc_context({'font.size': 9, 'pdf.fonttype': 42, 'axes.spines.top': False, 'axes.spines.right': False}):
        fig, axes = plt.subplots(1, 2, figsize=(6.5, 1.92), layout='constrained')
        for ax, row in zip(axes, renderer['benchmarks']):
            w, h = row['size']
            medians = [row[k]['p50'] for k in ('webgpu', 'cpu')]
            tails = [row[k]['p95'] for k in ('webgpu', 'cpu')]
            ax.barh([0, 1], medians, color=['#206763', '#526977'], height=.55, zorder=3)
            ax.errorbar(medians, [0, 1], xerr=[[0, 0], [t-m for t,m in zip(tails,medians)]],
                        fmt='none', capsize=3, color='#273845', zorder=4)
            ax.set(yticks=[0, 1], yticklabels=['WebGPU', 'CPU'], ylim=(1.55, -.55), xlim=(0, max(tails)*1.14),
                   xlabel='Time (ms)', title=f'{w:,} × {h:,} pixels')
            ax.grid(axis='x', color='#dce4e8', zorder=0)
            rows.append(f'${w:,}\\times{h:,}$ & {row["runs"]} & ' +
                        ' & '.join(f'{n:.1f}' for pair in zip(medians, tails) for n in pair) + r' \\')
        fig.savefig(figs / 'warping.pdf', metadata={'Author':'Kannmu', 'CreationDate':None})
        plt.close(fig)
    (PAPER / 'measurements.tex').write_text('\n'.join([*rows, '}', '']), encoding='ascii', newline='\n')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('warp_report', type=Path)
    ap.add_argument('site_qa_dir', type=Path)
    args = ap.parse_args()
    result = prepare(read(args.warp_report), read(args.site_qa_dir / 'site-qa.json'))
    paper_assets(result, args.site_qa_dir)
    (PUBLIC / 'quad-release.json').write_text(json.dumps(result, indent=2, allow_nan=False)+'\n', encoding='ascii')
