"""Render the preprint's charts and measurements from the frozen release card."""
import argparse
import json
import math
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle


HERE = Path(__file__).resolve().parent
CARD = HERE.parents[2] / 'docs/tools/livecrop/release.json'
METHODS = {
    'uniform': 'Uniform choice (expected)',
    'center': 'Fixed central frame',
    'v5': 'V5 (archived)',
    'visual': 'Visual term only',
    'prior': 'Area and center only',
    'lite': 'LiveCrop Lite',
    'oracle': 'Highest available rating',
}
INK, GRID, TEAL, RUST = '#233541', '#dce4e8', '#206763', '#a24937'


def save(fig, path):
    fig.savefig(path, metadata={'Author': 'Kannmu', 'CreationDate': None})
    plt.close(fig)


def learning_plot(training, path):
    fig, axes = plt.subplots(1, 2, figsize=(6.5, 1.95), layout='constrained')
    history = training['history']
    epoch = training['selected_epoch']
    chosen = next(row for row in history if row['epoch'] == epoch)
    for ax, key, label, scale in zip(
        axes, ('train_loss', 'val_pair_accuracy'),
        ('(a) Training loss', '(b) Validation accuracy (%)'), (1, 100),
    ):
        ax.plot([row['epoch'] for row in history], [row[key] * scale for row in history], color=TEAL, lw=1.6)
        ax.axvline(epoch, color='#647784', lw=.85, ls='--')
        ax.plot(epoch, chosen[key] * scale, marker='o', color=INK, ms=4, zorder=5)
        ax.set(xlabel='Epoch', xticks=[1, 10, 20, 30, 40], xlim=(0, 42))
        ax.set_title(label, loc='left', fontweight='bold')
        ax.grid(axis='y')
    ax = axes[1]
    ax.annotate(f'Epoch {epoch}', (epoch, chosen['val_pair_accuracy'] * 100), xytext=(-8, -15),
                textcoords='offset points', ha='right', color=INK)
    save(fig, path)


def comparisons_plot(evaluation, path):
    fig, (delta, outcomes) = plt.subplots(1, 2, figsize=(6.5, 2.05), layout='constrained',
                                         gridspec_kw={'width_ratios': [1.18, 1]})
    keys = ('v5', 'prior', 'center', 'uniform')
    labels = {'v5': 'Archived V5', 'prior': 'Area and center', 'center': 'Fixed center', 'uniform': 'Uniform choice'}
    for i, key in enumerate(keys):
        m, lo, hi = evaluation['paired_mos_delta_ci95'][key]
        delta.errorbar(m, i, xerr=[[m-lo], [hi-m]], fmt='o', capsize=3, ms=4,
                       lw=1.25, color=TEAL if m >= 0 else RUST, zorder=4)
    delta.axvline(0, color='#647784', ls='--', lw=.9)
    delta.set(xlabel='Mean difference in rating (points)', yticks=range(len(keys)),
              yticklabels=[labels[key] for key in keys], xlim=(-.17, .91), ylim=(3.6, -.6),
              xticks=[0, .25, .50, .75])
    delta.set_xticklabels(['0', '+0.25', '+0.50', '+0.75'])
    delta.set_title('(a) Paired differences', loc='left', fontweight='bold')
    delta.grid(axis='x')
    delta.tick_params(axis='y', length=0)

    keys = ('v5', 'prior')
    counts = evaluation['paired_mos_outcomes']
    left = [0] * len(keys)
    for kind, label, fill, text in (
        ('higher', 'Higher', TEAL, 'white'), ('equal', 'Equal', GRID, INK), ('lower', 'Lower', RUST, 'white'),
    ):
        widths = [counts[key][kind] for key in keys]
        outcomes.barh(range(len(keys)), widths, left=left, height=.48, color=fill, label=label, zorder=3)
        for y, (x, n) in enumerate(zip(left, widths)):
            if n:
                outcomes.text(x + n/2, y, str(n), ha='center', va='center', color=text, fontsize=8)
        left = [x+n for x, n in zip(left, widths)]
    n = evaluation['test_images']
    outcomes.set(xlabel='Number of test images', yticks=range(len(keys)),
                 yticklabels=[labels[key] for key in keys], xlim=(0, n), ylim=(1.85, -.52),
                 xticks=[0, n//2, n])
    outcomes.set_title('(b) Paired outcomes', loc='left', fontweight='bold')
    outcomes.tick_params(axis='y', length=0)
    outcomes.legend(loc='lower center', bbox_to_anchor=(.5, .02), ncols=3, frameon=False,
                    handlelength=1, handletextpad=.4, columnspacing=.8, fontsize=8)
    outcomes.grid(axis='x')
    for ax in (delta, outcomes):
        ax.spines['left'].set_visible(False)
    save(fig, path)


def search_geometry(width, height, ratio):
    """Reconstruct the grid in engine.mjs for the search illustration."""
    relative = ratio * height / width
    mw, mh = min(1, relative), min(1, 1/relative)
    positions = (.5, .25, .75, 0, 1)
    seen = set()
    for scale in (1, .9, .8, .7):
        w, h = scale*mw, scale*mh
        centers = []
        for v in positions:
            for u in positions:
                x, y = u*(1-w), v*(1-h)
                left = min(width-1, math.floor(x*width + .5))
                top = min(height-1, math.floor(y*height + .5))
                right = max(left+1, min(width, math.floor((x+w)*width + .5)))
                bottom = max(top+1, min(height, math.floor((y+h)*height + .5)))
                key = left, top, right, bottom
                if key not in seen:
                    seen.add(key)
                    centers.append(((x+w/2)*width, (y+h/2)*height))
        yield scale, w*width, h*height, centers


def search_plot(benchmark, path):
    width, height = benchmark['image']
    a, b = map(int, benchmark['ratio'].split(':'))
    layouts = list(search_geometry(width, height, a/b))
    if sum(len(centers) for _, _, _, centers in layouts) != benchmark['candidates']:
        raise ValueError('The illustrated grid does not match the release benchmark count')
    fig, axes = plt.subplots(1, 4, figsize=(6.5, 1.42), layout='constrained')
    for ax, (scale, w, h, centers) in zip(axes, layouts):
        ax.add_patch(Rectangle((0, 0), width, height, color='#f4f7f8', lw=0))
        ax.add_patch(Rectangle(((width-w)/2, (height-h)/2), w, h, facecolor='#ddece9',
                               edgecolor=TEAL, lw=.9, ls='--'))
        ax.add_patch(Rectangle((0, 0), width, height, fill=False, edgecolor=INK, lw=.8))
        if centers:
            x, y = zip(*centers)
            ax.scatter(x, y, s=12, facecolors=TEAL, edgecolors='white', linewidths=.4, zorder=5)
        ax.set(xlim=(-14, width+14), ylim=(height+14, -14), aspect='equal')
        ax.axis('off')
        ax.set_title(f'{scale:.0%} of maximum\n{len(centers)} candidates', fontweight='medium')
    save(fig, path)


def tex_macros(card):
    model, training, ev, bench = (card[key] for key in ('model', 'training', 'evaluation', 'benchmark'))
    rating = ev['means_mos_midrank_spearman']
    pairs = ev['paired_mos_delta_ci95']
    area, center = (model['shape_coefficients'][key] for key in (
        'sqrt_fraction_of_area', 'negative_center_distance_in_half_widths'))
    values = {
        'ModelBytes': f"{model['bytes']:,}", 'ModelParameters': f"{model['trainable_parameters']:,}",
        'VFiveBytes': f"{ev['v5_checkpoint_bytes']:,}", 'VFiveParameters': f"{ev['v5_parameters']:,}",
        'CalibImages': f"{training['gaic_calibration_images']:,}", 'CalibMOS': f"{training['calibration_mos']:.3f}",
        'AreaWeight': f'{area:g}', 'CenterWeight': f'{center:g}',
        'EvalImages': f"{ev['test_images']:,}", 'EvalCandidates': f"{ev['candidates']:,}",
        'SelectedEpoch': training['selected_epoch'], 'ValAccuracy': f"{training['val_pair_accuracy']:.2%}",
        'TestAccuracy': f"{training['test_pair_accuracy_fp32']:.1%}",
        'BootstrapDraws': f"{card['units']['replicates']:,}",
        'MOSLite': f"{rating['lite'][0]:.3f}", 'MOSPrior': f"{rating['prior'][0]:.3f}",
        'DeltaVFive': f"{pairs['v5'][0]:+.3f}", 'CIVFive': f"[{pairs['v5'][1]:+.3f}, {pairs['v5'][2]:+.3f}]",
        'DeltaPrior': f"{pairs['prior'][0]:+.3f}", 'CIPrior': f"[{pairs['prior'][1]:+.3f}, {pairs['prior'][2]:+.3f}]",
        'EqualPrior': ev['paired_mos_outcomes']['prior']['equal'],
        'QuantSame': f"{ev['quantized_same_winner']:,}", 'QuantGap': f"{ev['max_quantized_score_diff']:.4f}",
        'MedianMs': f"{bench['p50_ms']:.2f}", 'TailMs': f"{bench['p95_ms']:.2f}",
        'SearchCount': bench['candidates'], 'BenchWarmups': bench['warmups'], 'BenchRuns': bench['runs'],
    }
    lines = [r'% Generated by paper_assets.py from release.json.']
    for name, value in values.items():
        lines.append(r'\newcommand{\LC' + name + '}{' + str(value).replace('%', r'\%') + '}')
    lines.append(r'\newcommand{\LCDataRows}{%')
    for key, role in (('train', 'Fit the visual term'), ('val', 'Select the epoch'), ('test', 'Test the visual term')):
        lines.append(f"Unsplash ({key}) & {role} & {training['sources'][key]:,} & {training['excluded'][key]:,}" + r' \\')
    lines.extend((
        r'GAIC (train) & Select the geometry coefficients & \LCCalibImages & \textemdash \\',
        r'GAIC (test) & Test the ranking of rated rectangles & \LCEvalImages & \textemdash \\',
        '}', r'\newcommand{\LCRatingRows}{%',
    ))
    for key, label in METHODS.items():
        mos, midrank, rank = rating[key]
        fields = [label, f'{mos:.3f}', f'{100*midrank:.1f}', f'{rank:.3f}']
        if key == 'prior':
            fields = [r'\textbf{' + v + '}' for v in fields]
        if key == 'oracle':
            lines.append(r'\midrule')
        lines.append(' & '.join(fields) + r' \\')
    return '\n'.join([*lines, '}', ''])


def render_paper_assets(card, paper):
    figs = paper / 'figures'
    figs.mkdir(exist_ok=True)
    with plt.rc_context({
        'font.size': 9, 'font.family': 'DejaVu Sans', 'pdf.fonttype': 42,
        'axes.labelcolor': INK, 'axes.edgecolor': '#8d9ca5', 'axes.linewidth': .7,
        'axes.spines.top': False, 'axes.spines.right': False, 'text.color': INK,
        'xtick.color': INK, 'ytick.color': INK, 'grid.color': GRID, 'grid.linewidth': .55,
    }):
        learning_plot(card['training'], figs / 'learning.pdf')
        comparisons_plot(card['evaluation'], figs / 'differences.pdf')
        search_plot(card['benchmark'], figs / 'search.pdf')
    (paper / 'measurements.tex').write_text(tex_macros(card), encoding='ascii', newline='\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--release', type=Path, default=CARD)
    args = parser.parse_args()
    render_paper_assets(json.loads(args.release.read_text(encoding='utf8')), HERE / 'paper')
