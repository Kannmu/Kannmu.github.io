"""Make the four-corner evaluation figure and paper values from a locked run."""
import argparse
import hashlib
import json
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import PercentFormatter


HERE = Path(__file__).resolve().parent
PAPER = HERE / 'quad-paper'
PUBLIC = HERE.parents[2] / 'docs/tools/livecrop'


def plot(modes, path):
    keys = ('mixed', 'weak_boundary', 'unbounded')
    labels = ['Mixed', 'Weak boundary', 'No boundary']
    with plt.rc_context({'font.size': 9, 'pdf.fonttype': 42, 'axes.spines.top': False, 'axes.spines.right': False}):
        fig, (left, right) = plt.subplots(1, 2, figsize=(6.5, 2.12), layout='constrained')
        for shift, getter, color, label in (
            (-.16, lambda row: row['all_positive'], '#206763', 'Four corners'),
            (.16, lambda row: row['existing_style_baselines']['oracle_axis_aligned_tight_bbox'], '#a24937', 'Tight rectangle'),
        ):
            left.barh([i+shift for i in range(3)], [getter(modes[k])['corner_distance_mean'] for k in keys],
                      height=.25, label=label, color=color, zorder=3)
        left.set(xlim=(0,.23), yticks=range(3), yticklabels=labels, ylim=(3.55,-.55), xlabel='Mean distance')
        left.set_title('(a) Corner error', loc='left', fontweight='bold')
        left.legend(loc='lower left', frameon=False, fontsize=8, handlelength=1.1, labelspacing=.2, borderpad=.1)
        right.barh(range(4), [modes[k]['positive_accepted_fraction'] for k in keys]+[modes['clean']['accepted_fraction']],
                   color='#206763', height=.48, zorder=3)
        right.set(xlim=(0,1.03), yticks=range(4), yticklabels=labels+['Clean'], ylim=(3.55,-.55), xlabel='Images with a proposal',
                  xticks=[0,.25,.50,.75,1])
        right.xaxis.set_major_formatter(PercentFormatter(xmax=1))
        right.set_title('(b) Proposal rate', loc='left', fontweight='bold')
        for ax in (left, right):
            ax.grid(axis='x', color='#dce4e8', zorder=0)
            ax.spines['left'].set_visible(False)
            ax.tick_params(axis='y', length=0)
        fig.savefig(path, metadata={'Author': 'Kannmu', 'CreationDate': None})
        plt.close(fig)


def write_tex(fit, ev, path):
    modes, mixed = ev['modes'], ev['modes']['mixed']
    values = {
        'QuadTrain': f"{fit['splits']['train']['sources']:,}", 'QuadVal': f"{fit['splits']['val']['sources']:,}",
        'QuadTest': f"{ev['split']['sources']:,}", 'QuadParameters': f"{fit['parameters']:,}", 'QuadBytes': f"{fit['bytes']:,}",
        'MixedIoU': f"{mixed['all_positive']['mean_polygon_iou']:.3f}",
        'MixedError': f"{mixed['all_positive']['corner_distance_mean']:.3f}",
        'BoxError': f"{mixed['existing_style_baselines']['oracle_axis_aligned_tight_bbox']['corner_distance_mean']:.3f}",
        'RollError': f"{mixed['rotation_abs_error_deg']:.1f}", 'CleanAccepted': f"{modes['clean']['accepted_fraction']:.1%}",
        'MaxStoreDiff': f"{max(m['fp16_parity']['max_coordinate_abs_diff'] for m in modes.values()):.4f}",
    }
    rows = [r'% Generated from the locked training and evaluation record.']
    rows += [r'\newcommand{\LC' + k + '}{' + v.replace('%', r'\%') + '}' for k, v in values.items()]
    rows.append(r'\newcommand{\LCModelAbstract}{On rendered views of held-out photographs, the four-corner model reached a mean polygon intersection over union of \LCMixedIoU{} in the mixed condition.}')
    rows.append(r'\newcommand{\LCQuadRows}{%')
    for key, label in [('mixed','Mixed'), ('weak_boundary','Weak boundary'), ('unbounded','No visible boundary')]:
        mode = modes[key]
        rows.append(f"{label} & {mode['positive_n']:,} & {100*mode['positive_accepted_fraction']:.1f} & "
                    f"{mode['all_positive']['mean_polygon_iou']:.3f} & {mode['accepted_positive']['mean_polygon_iou']:.3f}" + r' \\')
    path.write_text('\n'.join([*rows, '}', '']), encoding='ascii', newline='\n')


def build_model_assets(fit, ev):
    if fit['sha256'] != ev['artifact_sha256'] or fit['val_contour_gate'] != ev['gate']:
        raise ValueError('The evaluated model does not match the locked checkpoint')
    weights = PUBLIC / f"quad-model-v1-{fit['sha256'][:8]}.bin"
    if hashlib.sha256(weights.read_bytes()).hexdigest() != fit['sha256']:
        raise ValueError('The public model has a different digest')
    figs = PAPER / 'figures'
    figs.mkdir(exist_ok=True)
    plot(ev['modes'], figs / 'model-evaluation.pdf')
    write_tex(fit, ev, PAPER / 'model-measurements.tex')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('run', nargs='?', type=Path, help='Use the locked run instead of the public model card')
    args = ap.parse_args()
    if args.run:
        fit, ev = (json.loads((args.run / f'{name}.json').read_text(encoding='utf-8')) for name in ('fit', 'evaluation'))
    else:
        card = json.loads((PUBLIC / 'quad-model-meta.json').read_text(encoding='utf-8'))
        fit, ev = card['training'], card['evaluation']
    build_model_assets(fit, ev)
