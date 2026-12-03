// Each port link is an equality, including when listed by just one endpoint.
// Union the linked ports first so one lost label can prune the entire group.
function collectIncidences(links, vertexCount) {
  const ports = Array.from({ length: vertexCount }, () => new Map());

  function portAt(vertex, port) {
    const byPort = ports[vertex];
    let endpoint = byPort.get(port);
    if (!endpoint) {
      endpoint = { vertex, parent: null, size: 1, group: null };
      byPort.set(port, endpoint);
    }
    return endpoint;
  }

  function root(endpoint) {
    while (endpoint.parent) {
      if (endpoint.parent.parent) endpoint.parent = endpoint.parent.parent;
      endpoint = endpoint.parent;
    }
    return endpoint;
  }

  for (let vertex = 0; vertex < vertexCount; vertex++) {
    for (const [port, other, otherPort] of links[vertex] ?? []) {
      let a = root(portAt(vertex, port));
      let b = root(portAt(other, otherPort));
      if (a === b) continue;
      if (a.size < b.size) [a, b] = [b, a];
      b.parent = a;
      a.size += b.size;
    }
  }

  return ports.map((byPort, vertex) => {
    const incidences = [];
    for (const [port, endpoint] of byPort) {
      const groupRoot = root(endpoint);
      const group = groupRoot.group ??= {
        vertex: groupRoot.vertex, size: 0, lastVertex: -1,
        tags: null, firstLabel: 0, byLabel: null,
      };
      if (group.lastVertex === vertex) {
        group.lastIncidence.samePorts.push(port);
      } else {
        const incidence = { group, port, samePorts: [] };
        group.lastVertex = vertex;
        group.lastIncidence = incidence;
        group.size++;
        incidences.push(incidence);
      }
    }
    return incidences;
  });
}

// A search trail is independent of those for disconnected parts of the graph.
function collectSearches(incidences) {
  const parent = new Int32Array(incidences.length).fill(-1);
  function root(vertex) {
    while (parent[vertex] >= 0) {
      if (parent[parent[vertex]] >= 0) parent[vertex] = parent[parent[vertex]];
      vertex = parent[vertex];
    }
    return vertex;
  }

  for (let vertex = 0; vertex < incidences.length; vertex++) {
    for (const { group } of incidences[vertex]) {
      let a = root(vertex);
      let b = root(group.vertex);
      if (a === b) continue;
      if (parent[a] > parent[b]) [a, b] = [b, a];
      parent[a] += parent[b];
      parent[b] = a;
    }
  }

  const searches = new Array(incidences.length);
  return incidences.map((_, vertex) => searches[root(vertex)] ??= { trail: [], decisions: [] });
}

/**
 * Solve a finite graph of port-label equalities. State IDs must be nonnegative
 * signed 32-bit integers. Weights must be finite and positive. Replaying the
 * same random stream gives the same result; entropy ties use vertex order.
 * Returns one state ID per vertex, or null if no assignment exists.
 */
export function collapse({ domains, links, labels, weight, random }) {
  const vertexCount = domains.length;
  if (domains.some(domain => domain.length === 0)) return null;

  const incidences = collectIncidences(links, vertexCount);
  const searches = collectSearches(incidences);
  const starts = new Int32Array(vertexCount + 1);
  const remaining = new Int32Array(vertexCount);
  const supportStart = [];
  const states = [];
  const owners = [];
  const weights = [];
  const profiles = new Array(vertexCount);
  const byDomain = new WeakMap();
  const byStateList = new Map();
  let referenceCount = 0;

  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const incident = incidences[vertex];
    const repeatedPorts = incident.filter(({ samePorts }) => samePorts.length > 0);
    const domain = domains[vertex];
    let profile = repeatedPorts.length === 0 ? byDomain.get(domain) : undefined;
    if (!profile) {
      let localStates = [...new Set(domain)];
      // Multiple ports on this vertex may be in the same equality group.
      if (repeatedPorts.length) {
        localStates = localStates.filter(state => {
          const row = labels[state];
          return repeatedPorts.every(({ port, samePorts }) => (
            samePorts.every(otherPort => row[port] === row[otherPort])
          ));
        });
      }
      if (localStates.length === 0) return null;
      const key = localStates.join(',');
      profile = byStateList.get(key);
      if (!profile) {
        profile = { states: localStates, portBuckets: new Map() };
        byStateList.set(key, profile);
      }
      if (repeatedPorts.length === 0) byDomain.set(domain, profile);
    }
    profiles[vertex] = profile;
    for (const state of profile.states) {
      const stateWeight = weight(vertex, state);
      if (!Number.isFinite(stateWeight) || stateWeight <= 0) {
        throw new RangeError('State weights must be finite and positive');
      }
      states.push(state);
      owners.push(vertex);
      weights.push(stateWeight);
      supportStart.push(referenceCount);
      referenceCount += incident.length;
    }
    starts[vertex + 1] = states.length;
    remaining[vertex] = profile.states.length;
  }
  supportStart.push(referenceCount);

  // A support bucket tracks candidates at one vertex for one group label.
  // The label is viable only while every vertex in the group has a supporter.
  const supportFor = new Int32Array(referenceCount);
  const supportStarts = new Int32Array(referenceCount);
  const supportCounts = new Int32Array(referenceCount);
  const supportPositions = [];
  const nextSupport = new Int32Array(referenceCount);
  const labelForSupport = new Int32Array(referenceCount);
  const labelHeads = new Int32Array(referenceCount);
  const labelBlocked = new Int32Array(referenceCount);
  const byTagList = new Map();
  let labelCount = 0;
  let supportCount = 0;

  function newLabel(group, tag) {
    const label = labelCount++;
    labelHeads[label] = -1;
    // NaN never compares equal, even to itself.
    labelBlocked[label] = group.size + (Number.isNaN(tag) ? 1 : 0);
    return label;
  }

  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const incident = incidences[vertex];
    const profile = profiles[vertex];
    const start = starts[vertex];
    for (let index = 0; index < incident.length; index++) {
      const { group, port } = incident[index];
      let buckets = profile.portBuckets.get(port);
      if (!buckets) {
        const byTag = new Map();
        for (let i = 0; i < profile.states.length; i++) {
          const tag = labels[profile.states[i]][port];
          let positions = byTag.get(tag);
          if (!positions) byTag.set(tag, positions = []);
          positions.push(i);
        }
        let tags = Array.from(byTag.keys());
        const key = tags.join(',');
        const sharedTags = byTagList.get(key);
        if (sharedTags) tags = sharedTags;
        else byTagList.set(key, tags);
        buckets = { tags, positions: Array.from(byTag.values()) };
        profile.portBuckets.set(port, buckets);
      }

      // The first incidence receives consecutive label IDs. Only build a
      // lookup table if another incidence has a different ordered label set.
      const { tags, positions } = buckets;
      if (!group.tags) {
        group.tags = tags;
        group.firstLabel = labelCount;
        for (const tag of tags) newLabel(group, tag);
      }
      const sameTags = tags === group.tags;
      if (!sameTags && !group.byLabel) {
        group.byLabel = new Map();
        for (let i = 0; i < group.tags.length; i++) {
          group.byLabel.set(group.tags[i], group.firstLabel + i);
        }
      }
      for (let i = 0; i < tags.length; i++) {
        let label = sameTags ? group.firstLabel + i : group.byLabel.get(tags[i]);
        if (label === undefined) {
          label = newLabel(group, tags[i]);
          group.byLabel.set(tags[i], label);
        }
        labelBlocked[label]--;
        const support = supportCount++;
        labelForSupport[support] = label;
        nextSupport[support] = labelHeads[label];
        labelHeads[label] = support;
        supportStarts[support] = start;
        supportCounts[support] = positions[i].length;
        supportPositions.push(positions[i]);
        for (const position of positions[i]) {
          supportFor[supportStart[start + position] + index] = support;
        }
      }
    }
  }

  const live = new Uint8Array(states.length).fill(1);
  const entropy = new Float64Array(vertexCount).fill(-1);
  const maxWeight = new Float64Array(vertexCount);
  const scaledTotal = new Float64Array(vertexCount);
  const queue = [];
  let trackTrail = false;

  function remove(candidate) {
    if (!live[candidate]) return true;
    const vertex = owners[candidate];
    live[candidate] = 0;
    entropy[vertex] = -1;
    remaining[vertex]--;
    if (trackTrail) searches[vertex].trail.push(candidate);
    for (let i = supportStart[candidate]; i < supportStart[candidate + 1]; i++) {
      const support = supportFor[i];
      if (--supportCounts[support] === 0) {
        const label = labelForSupport[support];
        if (labelBlocked[label]++ === 0) queue.push(label);
      }
    }
    return remaining[vertex] > 0;
  }

  function propagate() {
    while (queue.length) {
      const label = queue.pop();
      for (let support = labelHeads[label]; support !== -1; support = nextSupport[support]) {
        if (supportCounts[support] === 0) continue;
        const start = supportStarts[support];
        for (const position of supportPositions[support]) {
          if (!remove(start + position)) return false;
        }
      }
    }
    return true;
  }

  function undo(trail, mark) {
    queue.length = 0;
    while (trail.length > mark) {
      const candidate = trail.pop();
      const vertex = owners[candidate];
      live[candidate] = 1;
      remaining[vertex]++;
      entropy[vertex] = -1;
      for (let i = supportStart[candidate]; i < supportStart[candidate + 1]; i++) {
        const support = supportFor[i];
        if (supportCounts[support]++ === 0) labelBlocked[labelForSupport[support]]--;
      }
    }
  }

  function updateEntropy(vertex) {
    const end = starts[vertex + 1];
    let largest = -1;
    let max = 0;
    for (let i = starts[vertex]; i < end; i++) {
      if (live[i] && weights[i] > max) {
        largest = i;
        max = weights[i];
      }
    }

    // Rescale by the largest live weight to avoid overflow. log1p preserves
    // the small entropy when one candidate dominates all others.
    let rest = 0;
    let weightedLog = 0;
    for (let i = starts[vertex]; i < end; i++) {
      if (!live[i] || i === largest) continue;
      const scaled = weights[i] / max;
      rest += scaled;
      if (scaled > 0 && scaled < 1) weightedLog -= scaled * Math.log(scaled);
    }
    maxWeight[vertex] = max;
    scaledTotal[vertex] = 1 + rest;
    entropy[vertex] = Math.log1p(rest) + weightedLog / (1 + rest);
  }

  function chooseState(vertex) {
    const draw = random();
    let target = draw * scaledTotal[vertex];
    let last = -1;
    for (let i = starts[vertex]; i < starts[vertex + 1]; i++) {
      if (!live[i]) continue;
      const scaled = weights[i] / maxWeight[vertex];
      if (draw === 0 || target < scaled) return i;
      if (scaled > 0) last = i;
      target -= scaled;
    }
    return last; // A rounded target can land on the upper boundary.
  }

  for (let label = 0; label < labelCount; label++) {
    if (labelBlocked[label] > 0) queue.push(label);
  }
  if (!propagate()) return null;
  trackTrail = true;

  for (;;) {
    let vertex = -1;
    let best = Infinity;
    for (let i = 0; i < vertexCount; i++) {
      if (remaining[i] <= 1) continue;
      if (entropy[i] < 0) updateEntropy(i);
      if (entropy[i] < best) {
        vertex = i;
        best = entropy[i];
      }
    }
    if (vertex === -1) break;

    const { trail, decisions } = searches[vertex];
    const chosen = chooseState(vertex);
    decisions.push({ chosen, mark: trail.length });
    for (let i = starts[vertex]; i < starts[vertex + 1]; i++) {
      if (i !== chosen) remove(i);
    }
    while (!propagate()) {
      const decision = decisions.pop();
      if (!decision) return null;
      // Once a branch fails, its chosen state is impossible under the earlier
      // decisions in this component. Undo the branch and propagate the exclusion.
      undo(trail, decision.mark);
      if (!remove(decision.chosen)) return null;
    }
  }

  const result = new Int32Array(vertexCount);
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    for (let i = starts[vertex]; i < starts[vertex + 1]; i++) {
      if (live[i]) {
        result[vertex] = states[i];
        break;
      }
    }
  }
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const row = labels[result[vertex]];
    for (const [port, other, otherPort] of links[vertex] ?? []) {
      if (row[port] !== labels[result[other]][otherPort]) return null;
    }
  }
  return result;
}
