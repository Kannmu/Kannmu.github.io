"""Summarize already-recorded blind ranks without choosing or replacing any photos."""
from __future__ import annotations

import argparse
from collections import Counter
from itertools import combinations
import json
from pathlib import Path

import numpy as np

from snap_review import digest, index


def rank_orders(path):
    orders = {}
    for number, line in enumerate(path.read_text(encoding='utf-8-sig').splitlines(), 1):
        if not line.strip():
            continue
        fields = line.split()
        if len(fields) not in (2, 3) or fields[0] in orders:
            raise ValueError(f'{path}:{number}: expected CASE A>BC [!C] or CASE skip')
        case, order, *harm = fields
        marked = set(harm[0][1:]) if harm else set()
        if harm and (not harm[0].startswith('!') or not marked):
            raise ValueError(f'{path}:{number}: invalid mark')
        orders[case] = order, marked
    return orders


def aggregate(rows, models):
    wins = {}
    for left,right in combinations(models,2):
        outcomes = np.asarray([np.sign(row['ranks'][right] - row['ranks'][left]) for row in rows])
        win, tie, loss = (int((outcomes == k).sum()) for k in (1,0,-1))
        key = f'{left}_vs_{right}'
        rng = np.random.default_rng(20261201)
        ci = list(map(float,np.percentile(rng.choice(outcomes,(5000,len(outcomes))).mean(1),[2.5,97.5]))) if len(outcomes) else None
        wins[key] = {'win':win,'tie':tie,'loss':loss,'decisive_win_rate':win/(win+loss) if win+loss else None,
                     'net_rate':float(outcomes.mean()) if len(outcomes) else None,'net_bootstrap95':ci}
    return {'scored':len(rows),'pairwise':wins,'severe':dict(Counter(x for row in rows for x in row['harm'])),
            'edited_first':{model:sum(not row['identity'][model] for row in rows) for model in models}}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('manifest','key','order','output'):
        parser.add_argument(arg,type=Path)
    args = parser.parse_args()
    photos, key = index(args.manifest,'id'), index(args.key,'case')
    orders = rank_orders(args.order)
    if key.keys() != orders.keys():
        raise ValueError('judgments must explicitly rank or skip all blinded cases')
    scored, skipped = [], []
    model_names = sorted({entry['model'] for row in key.values() for entry in row['panels'].values()})
    for case, (order,harm) in orders.items():
        row = key[case]
        photo = photos[row['id']]
        if row['sha256'] != photo['sha256']:
            raise ValueError(f'{case}: source hash differs from frozen key')
        if order == 'skip':
            skipped.append(case)
            continue
        panels = row['panels']
        if sorted(''.join(order.split('>'))) != sorted(panels) or not harm <= panels.keys():
            raise ValueError(f'{case}: need each panel exactly once')
        ranks = {panels[letter]['model']:place for place,letters in enumerate(order.split('>')) for letter in letters}
        scored.append({'case':case,'id':row['id'],'stratum':photo.get('stratum','unspecified'), 'source':row['source'],
                       'ranks':ranks,'harm':sorted(panels[c]['model'] for c in harm),
                       'identity':{v['model']:v['matches_original'] for v in panels.values()}})
    strata = sorted({row['stratum'] for row in scored})
    result = {'manifest_sha256':digest(args.manifest.read_bytes()),'key_sha256':digest(args.key.read_bytes()),
              'order_sha256':digest(args.order.read_bytes()), 'skipped':skipped,
              'total':aggregate(scored,model_names),
              'by_stratum':{s:aggregate([row for row in scored if row['stratum']==s],model_names) for s in strata},
              'cases':scored}
    with args.output.open('x',encoding='utf8') as file:
        file.write(json.dumps(result,indent=2,allow_nan=False)+'\n')
    print(json.dumps(result['total'],indent=2,allow_nan=False))


if __name__ == '__main__':
    main()
