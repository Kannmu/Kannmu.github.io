// AC-3 on the six oriented sockets of each timber module. Neighbour domains
// are immutable arrays: rolling back one observation restores just the rows
// that it narrowed. Never substitute an unconstrained tile on contradiction.
export function* collapseMicro(domains, neighbors, compatible, random) {
  const wave = domains.map(row => row.filter(m => (m.weight ?? 1) > 0));
  const tie = Float64Array.from(wave, () => random() * 1e-8);
  const queue = [], queued = new Uint8Array(wave.length), trail = [], frames = [];
  const stats = { observations: 0, reductions: 0, backtracks: 0, arcVisits: 0 };

  function enqueue(i) {
    if (!queued[i]) { queued[i] = 1; queue.push(i); }
  }
  function narrow(i, row) {
    trail.push([i, wave[i]]);
    stats.reductions += wave[i].length - row.length;
    wave[i] = row;
    enqueue(i);
  }
  function* propagate() {
    while (queue.length) {
      const i = queue.pop(), source = wave[i];
      queued[i] = 0;
      if (!source.length) return false;
      for (let face = 0; face < 6; face++) {
        const j = neighbors[i][face];
        if (j < 0) continue;
        const current = wave[j];
        const supported = current.filter(b => source.some(a => compatible(a, b, face, i, j)));
        if (supported.length !== current.length) {
          narrow(j, supported);
          if (!supported.length) return false;
        }
        if ((++stats.arcVisits & 511) === 0) yield;
      }
    }
    return true;
  }
  function nextCell() {
    let entropy = Infinity, best = -1;
    for (let i = 0; i < wave.length; i++) {
      if (wave[i].length < 2) continue;
      let sum = 0, logSum = 0;
      for (const m of wave[i]) {
        const w = m.weight ?? 1;
        sum += w; logSum += w * Math.log(w);
      }
      const h = Math.log(sum) - logSum / sum + tie[i];
      if (h < entropy) { entropy = h; best = i; }
    }
    return best;
  }
  function observe(frame) {
    const row = frame.remaining;
    let ticket = random() * row.reduce((sum, m) => sum + (m.weight ?? 1), 0);
    let k = 0;
    while (k + 1 < row.length && (ticket -= row[k].weight ?? 1) >= 0) k++;
    const [chosen] = row.splice(k, 1);
    narrow(frame.i, [chosen]);
    stats.observations++;
  }

  wave.forEach((_, i) => enqueue(i));
  if (!(yield* propagate())) throw Error('Incompatible micro sockets in fixed boundary or macro footprint');
  trail.length = 0;
  while (true) {
    const i = nextCell();
    if (i < 0) return { modules: wave.map(row => row[0]), stats };
    frames.push({ i, marker: trail.length, remaining: wave[i].slice() });
    observe(frames.at(-1));
    while (!(yield* propagate())) {
      queue.length = 0; queued.fill(0);
      let retried = false;
      while (frames.length) {
        const frame = frames.at(-1);
        while (trail.length > frame.marker) {
          const [node, original] = trail.pop();
          wave[node] = original;
        }
        stats.backtracks++;
        if (frame.remaining.length) { observe(frame); retried = true; break; }
        frames.pop();
      }
      if (!retried) throw Error('No consistent micro-module assignment');
    }
    if ((stats.observations & 15) === 0) yield;
  }
}
