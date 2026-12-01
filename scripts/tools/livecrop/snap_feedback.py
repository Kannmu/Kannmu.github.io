"""Convert blinded development or training judgments to candidate preference targets."""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from snap_judge import rank_orders
from snap_review import index


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('manifest', 'key', 'orders', 'output'):
        parser.add_argument(arg, type=Path)
    args = parser.parse_args()
    manifest = index(args.manifest, 'id')
    review_key = index(args.key, 'case')
    orders = rank_orders(args.orders)
    if review_key.keys() != orders.keys():
        raise ValueError('judgments must explicitly rank or skip all cases')
    output = []
    for case, (order, severe) in orders.items():
        if order == 'skip':
            continue
        view = review_key[case]
        photo = manifest[view['id']]
        if photo['split'] not in ('train','dev') or photo['sha256'] != view['sha256']:
            raise ValueError(f'{case}: feedback requires verified training or development photos')
        panels = view['panels']
        ranks = {letter: i for i, group in enumerate(order.split('>')) for letter in group}
        if sorted(order.replace('>', '')) != sorted(panels) or not severe <= panels.keys():
            raise ValueError(f'{case}: each panel must be ranked exactly once')
        original = next(letter for letter, panel in panels.items() if panel['model'] == 'original')
        reference = ranks[original]
        candidates = {}
        for letter, panel in panels.items():
            if panel['matches_original']:
                continue
            delta = reference - ranks[letter]
            rating = max(-1.25, min(1.25, .36 * delta))
            if delta < 0 and letter in severe:
                rating -= .3
            key = tuple(round(float(x), 5) for x in panel['quad']) + (round(float(panel['ratio']), 4),)
            entry = candidates.setdefault(key, {'quad': panel['quad'], 'ratio': panel['ratio'], 'ratings': []})
            entry['ratings'].append(rating)
        edits = [{'quad': p['quad'], 'ratio': p['ratio'], 'rating': sum(p['ratings']) / len(p['ratings'])}
                 for p in candidates.values()]
        if edits:
            output.append({'id': photo['id'], 'edits': edits, 'weight': 1.65})
    with args.output.open('x', encoding='utf8') as file:
        file.writelines(json.dumps(row, allow_nan=False) + '\n' for row in output)
    print(f'Wrote {len(output)} verified feedback sources')


if __name__ == '__main__':
    main()
