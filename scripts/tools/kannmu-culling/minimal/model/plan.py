"""Balanced epoch plans with audited replay at the final full batch only."""
from collections import Counter, defaultdict
import random

from contract import SEED

PER_CLASS = 32


def heldout_components(rows):
    """Split connected photographer/file-digest groups; never leak duplicate files."""
    parent = list(range(len(rows)))

    def find(i):
        while i != parent[i]:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    owners = {}
    for i, row in enumerate(rows):
        for field in ('group', 'sha256'):
            key = field, row[field]
            leader = owners.setdefault(key, i)
            parent[find(i)] = find(leader)
    components = defaultdict(list)
    for i in range(len(rows)):
        components[find(i)].append(i)
    parts = {1: [], 0: []}
    for batch in components.values():
        labels = {rows[i]['label'] for i in batch}
        if len(labels) != 1:
            raise ValueError('A group or byte-identical file bridges the two domains')
        parts[labels.pop()].append(batch)
    result = set()
    for label, component_groups in parts.items():
        random.Random(SEED + label).shuffle(component_groups)
        goal = round(sum(map(len, component_groups)) * 0.1)
        seen = 0
        for members in component_groups:
            result.update(members)
            seen += len(members)
            if seen >= goal:
                break
    return result


def epoch_batches(rows, epoch, heldout):
    rand = random.Random(SEED + 1009 * (epoch + 1))
    positive = [i for i, row in enumerate(rows) if row['label'] == 1]
    negative = [i for i, row in enumerate(rows) if row['label'] == 0]
    rand.shuffle(positive)
    rand.shuffle(negative)
    boundary = None
    if epoch == 0:
        fit_p = [i for i in positive if i not in heldout]
        fit_n = [i for i in negative if i not in heldout]
        boundary = min(len(fit_p), len(fit_n)) // PER_CLASS
        positive = fit_p + [i for i in positive if i in heldout]
        untouched = [i for i in negative if i in heldout]
        eligible = fit_n
    else:
        untouched = []
        eligible = negative
    length = ((max(len(positive), len(negative)) + PER_CLASS - 1) // PER_CLASS) * PER_CLASS
    # The 32+32 contract needs 25,024 slots/class, not an undersized tail batch.
    positive += rand.sample(positive, length - len(positive))
    pools = [[] for _ in range(5)]
    for i in eligible:
        pools[rows[i]['bucket']].append(i)
    negative_replays = rand.sample(negative, length - len(negative))
    slots = []
    misses = Counter()
    for step, i in enumerate(positive):
        if boundary is not None and step == boundary * PER_CLASS:
            for k in untouched:
                pools[rows[k]['bucket']].append(k)
        b = rows[i]['bucket']
        options = sorted(range(5), key=lambda k: (abs(k - b), k))
        choice = next((k for k in options if pools[k]), None)
        if choice is None:
            k = negative_replays.pop()
        else:
            k = pools[choice].pop()
        misses[(b, rows[k]['bucket'])] += 1
        slots.extend((i, k))
    batches = []
    for start in range(0, len(slots), 2 * PER_CLASS):
        # Augmentation draws are reproducible by occurrence, not by worker ordering.
        batches.append([(i, rand.randrange(2**63)) for i in slots[start:start + 2 * PER_CLASS]])
    if len(set(slots)) != len(rows) or negative_replays:
        raise ValueError('Epoch failed full unique ID coverage')
    if boundary is not None:
        prefix = set(slots[:boundary * 2 * PER_CLASS])
        if prefix & heldout:
            raise ValueError('Internal monitor fold has already been seen by this model')
    return batches, boundary, {f'{a}:{b}': n for (a, b), n in sorted(misses.items())}
