// Each port link is an equality, including when listed by just one endpoint.
// Union the linked ports first so one lost label can prune the entire group.
function collectIncidences(links, vertexCount) {
  const ports = new Array(vertexCount);

  function portAt(vertex, port) {
    const byPort = ports[vertex] ??= new Map();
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
    const outgoing = links[vertex];
    if (!outgoing) continue;
    for (const [port, other, otherPort] of outgoing) {
      let a = root(portAt(vertex, port));
      let b = root(portAt(other, otherPort));
      if (a === b) continue;
      if (a.size < b.size) [a, b] = [b, a];
      b.parent = a;
      a.size += b.size;
    }
  }

  const all = new Array(vertexCount);
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const incidences = all[vertex] = [];
    const byPort = ports[vertex];
    if (!byPort) continue;
    for (const [port, endpoint] of byPort) {
      const groupRoot = root(endpoint);
      const group = groupRoot.group ??= {
        vertex: groupRoot.vertex, size: 0, lastVertex: -1, lastIncidence: null,
        firstLabel: -1, firstBuckets: null, byLabel: null,
      };
      if (group.lastVertex === vertex) {
        (group.lastIncidence.samePorts ??= []).push(port);
      } else {
        const incidence = { group, port, samePorts: null };
        group.lastVertex = vertex;
        group.lastIncidence = incidence;
        group.size++;
        incidences.push(incidence);
      }
    }
  }
  return all;
}

// A search trail is independent of those for disconnected parts of the graph.
function collectComponents(incidences) {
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
  return parent.map((_, vertex) => root(vertex));
}

function checkWeight(value) {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError('State weights must be finite and positive');
  }
  return value;
}

function checkLinks(result, links, labels) {
  for (let vertex = 0; vertex < result.length; vertex++) {
    const outgoing = links[vertex];
    if (!outgoing) continue;
    const row = labels[result[vertex]];
    for (const [port, other, otherPort] of outgoing) {
      if (row[port] !== labels[result[other]][otherPort]) return null;
    }
  }
  return result;
}

function intern(map, value) {
  let id = map.get(value);
  if (id === undefined) map.set(value, id = map.size);
  return id;
}

function matchesSelf(row, incidences) {
  for (const { port, samePorts } of incidences) {
    if (!samePorts) continue;
    for (const otherPort of samePorts) {
      if (row[port] !== row[otherPort]) return false;
    }
  }
  return true;
}

// Only the linked ports matter to propagation. Keep original state positions
// in each class for weighted decoration, but index supports by class alone.
function makeProfile(states, incidences, labels, tagIds) {
  const classes = [];
  const bySignature = states.length > 4 && incidences.length ? new Map() : null;
  const eligible = [];
  for (let i = 0; i < states.length; i++) {
    const row = labels[states[i]];
    if (!matchesSelf(row, incidences)) continue;
    eligible.push(i);
    let socket;
    if (bySignature) {
      let key = '';
      for (const { port } of incidences) key += `${intern(tagIds, row[port])},`;
      socket = bySignature.get(key);
      if (!socket) {
        socket = { row, positions: [] };
        bySignature.set(key, socket);
        classes.push(socket);
      }
    } else {
      for (const candidate of classes) {
        if (incidences.every(({ port }) => row[port] === candidate.row[port])) {
          socket = candidate;
          break;
        }
      }
      if (!socket) classes.push(socket = { row, positions: [] });
    }
    socket.positions.push(i);
  }
  return { states, eligible, classes, portBuckets: new Map() };
}

function portBuckets(profile, port) {
  let buckets = profile.portBuckets.get(port);
  if (!buckets) {
    const classes = profile.classes;
    if (classes.length === 1) {
      buckets = [[classes[0].row[port], [0]]];
    } else {
      const byTag = new Map();
      for (let i = 0; i < classes.length; i++) {
        const tag = classes[i].row[port];
        let positions = byTag.get(tag);
        if (!positions) byTag.set(tag, positions = []);
        positions.push(i);
      }
      buckets = [...byTag];
    }
    profile.portBuckets.set(port, buckets);
  }
  return buckets;
}

/**
 * Solve a finite graph of port-label equalities. State IDs must be nonnegative
 * signed 32-bit integers. Weights must be finite and positive. Replaying the
 * same random stream gives the same result; entropy ties use vertex order.
 * Returns one state ID per vertex, or null if no assignment exists.
 * Optional counters (initialized to zero by the caller) accumulate socket
 * choices, undone choices, and failed consistency checks, not decoration draws.
 */
export function collapse({ domains, links, labels, weight, random }, counts) {
  function contradiction() {
    if (counts) counts.contradictions++;
    return null;
  }
  const vertexCount = domains.length;
  let allSingleton = true;
  for (const domain of domains) {
    if (domain.length === 0) return contradiction();
    if (domain.length !== 1) allSingleton = false;
  }
  const result = new Int32Array(vertexCount);
  if (allSingleton) {
    for (let vertex = 0; vertex < vertexCount; vertex++) {
      const state = domains[vertex][0];
      checkWeight(weight(vertex, state));
      result[vertex] = state;
    }
    return checkLinks(result, links, labels) ?? contradiction();
  }

  const incidences = collectIncidences(links, vertexCount);
  const starts = new Int32Array(vertexCount + 1);
  const weightStarts = new Int32Array(vertexCount + 1);
  const remaining = new Int32Array(vertexCount);
  const profiles = new Array(vertexCount);
  const singletons = new Map();
  const byDomain = new WeakMap();
  const byStateList = new Map();
  const portIds = new Map();
  const tagIds = new Map();
  const undecided = [];

  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const incident = incidences[vertex];
    const domain = domains[vertex];
    let profile;
    if (domain.length === 1) {
      const state = domain[0];
      if (!matchesSelf(labels[state], incident)) return contradiction();
      profile = singletons.get(state);
      if (!profile) singletons.set(state, profile = makeProfile(domain, [], labels, tagIds));
    } else {
      let source = byDomain.get(domain);
      if (!source) {
        const states = domain.length === 2 && domain[0] !== domain[1] ? domain : [...new Set(domain)];
        const key = states.join(',');
        source = byStateList.get(key);
        if (!source) byStateList.set(key, source = { states, byPorts: new Map() });
        byDomain.set(domain, source);
      }
      let key = '';
      for (const { port, samePorts } of incident) {
        key += `${intern(portIds, port)}:`;
        if (samePorts) {
          for (const otherPort of samePorts) key += `${intern(portIds, otherPort)},`;
        }
        key += ';';
      }
      profile = source.byPorts.get(key);
      if (!profile) {
        profile = makeProfile(source.states, incident, labels, tagIds);
        source.byPorts.set(key, profile);
      }
    }
    const count = profile.classes.length;
    if (count === 0) return contradiction();
    profiles[vertex] = profile;
    starts[vertex + 1] = starts[vertex] + count;
    const decorated = profile.eligible.length !== count;
    weightStarts[vertex + 1] = weightStarts[vertex] + (decorated ? profile.states.length : 0);
    remaining[vertex] = count;
    if (count > 1) undecided.push(vertex);
  }

  const candidateCount = starts[vertexCount];
  const decorationCount = weightStarts[vertexCount];
  const weights = new Float64Array(decorationCount);
  const peak = new Float64Array(candidateCount);
  const sum = decorationCount ? new Float64Array(candidateCount).fill(1) : null;
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const { states, eligible, classes } = profiles[vertex];
    const offset = weightStarts[vertex];
    if (offset === weightStarts[vertex + 1]) {
      for (let i = 0; i < eligible.length; i++) {
        peak[starts[vertex] + i] = checkWeight(weight(vertex, states[eligible[i]]));
      }
      continue;
    }
    for (const i of eligible) weights[offset + i] = checkWeight(weight(vertex, states[i]));
    for (let i = 0; i < classes.length; i++) {
      const positions = classes[i].positions;
      let max = 0;
      for (const position of positions) max = Math.max(max, weights[offset + position]);
      let total = 0;
      for (const position of positions) total += weights[offset + position] / max;
      peak[starts[vertex] + i] = max;
      sum[starts[vertex] + i] = total;
    }
  }

  function decorate(vertex, socket) {
    const { states, classes } = profiles[vertex];
    const positions = classes[socket - starts[vertex]].positions;
    if (positions.length === 1) return states[positions[0]];
    const draw = random();
    let target = draw * sum[socket];
    let last = positions[0];
    for (const position of positions) {
      const scaled = weights[weightStarts[vertex] + position] / peak[socket];
      if (draw === 0 || target < scaled) return states[position];
      if (scaled > 0) last = position;
      target -= scaled;
    }
    return states[last];
  }

  // When every vertex has just one signature, only decoration remains.
  if (undecided.length === 0) {
    for (let vertex = 0; vertex < vertexCount; vertex++) {
      const { row } = profiles[vertex].classes[0];
      for (const { group, port } of incidences[vertex]) {
        const tag = row[port];
        if (Number.isNaN(tag)) return contradiction();
        if (!group.firstBuckets) group.firstBuckets = portBuckets(profiles[vertex], port);
        else if (group.firstBuckets[0][0] !== tag) return contradiction();
      }
    }
    for (let vertex = 0; vertex < vertexCount; vertex++) result[vertex] = decorate(vertex, starts[vertex]);
    return result;
  }

  const referenceStarts = new Int32Array(vertexCount + 1);
  let bucketCount = 0;
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const incident = incidences[vertex];
    referenceStarts[vertex + 1] = referenceStarts[vertex] + remaining[vertex] * incident.length;
    for (const { port } of incident) bucketCount += portBuckets(profiles[vertex], port).length;
  }

  // A label is viable only while every vertex in its group has a supporter.
  const supportFor = new Int32Array(referenceStarts[vertexCount]);
  const supportStarts = new Int32Array(bucketCount);
  const supportCounts = new Int32Array(bucketCount);
  const supportPositions = new Array(bucketCount);
  const nextSupport = new Int32Array(bucketCount);
  const labelForSupport = new Int32Array(bucketCount);
  const labelHeads = [];
  const labelBlocked = [];
  const owners = new Int32Array(candidateCount);
  let nextBucket = 0;

  function newLabel(group, tag) {
    const label = labelHeads.length;
    labelHeads.push(-1);
    // NaN never compares equal, even to itself.
    labelBlocked.push(group.size + (Number.isNaN(tag) ? 1 : 0));
    return label;
  }

  function labelAt(group, buckets, index) {
    const tag = buckets[index][0];
    const first = group.firstBuckets;
    if (buckets === first || (index < first.length && tag === first[index][0])) {
      return group.firstLabel + index;
    }
    let byLabel = group.byLabel;
    if (!byLabel) {
      byLabel = group.byLabel = new Map();
      for (let i = 0; i < first.length; i++) byLabel.set(first[i][0], group.firstLabel + i);
    }
    let label = byLabel.get(tag);
    if (label === undefined) byLabel.set(tag, label = newLabel(group, tag));
    return label;
  }

  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const incident = incidences[vertex];
    const start = starts[vertex];
    owners.fill(vertex, start, starts[vertex + 1]);
    for (let index = 0; index < incident.length; index++) {
      const { group, port } = incident[index];
      const buckets = portBuckets(profiles[vertex], port);
      if (!group.firstBuckets) {
        group.firstBuckets = buckets;
        group.firstLabel = labelHeads.length;
        for (const [tag] of buckets) newLabel(group, tag);
      }
      for (let i = 0; i < buckets.length; i++) {
        const positions = buckets[i][1];
        const label = labelAt(group, buckets, i);
        labelBlocked[label]--;
        const support = nextBucket++;
        labelForSupport[support] = label;
        nextSupport[support] = labelHeads[label];
        labelHeads[label] = support;
        supportStarts[support] = start;
        supportCounts[support] = positions.length;
        supportPositions[support] = positions;
        for (const position of positions) {
          supportFor[referenceStarts[vertex] + position * incident.length + index] = support;
        }
      }
    }
  }

  const live = new Uint8Array(candidateCount).fill(1);
  const entropy = new Float64Array(vertexCount).fill(-1);
  const maxWeight = new Float64Array(vertexCount);
  const scaledTotal = new Float64Array(vertexCount);
  const queue = [];
  let trail;

  function remove(candidate) {
    if (!live[candidate]) return true;
    const vertex = owners[candidate];
    live[candidate] = 0;
    entropy[vertex] = -1;
    remaining[vertex]--;
    if (trail) trail.push(candidate);
    const stride = incidences[vertex].length;
    const start = referenceStarts[vertex] + (candidate - starts[vertex]) * stride;
    for (let i = start; i < start + stride; i++) {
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

  function undo(mark) {
    queue.length = 0;
    while (trail.length > mark) {
      const candidate = trail.pop();
      const vertex = owners[candidate];
      live[candidate] = 1;
      remaining[vertex]++;
      entropy[vertex] = -1;
      const stride = incidences[vertex].length;
      const start = referenceStarts[vertex] + (candidate - starts[vertex]) * stride;
      for (let i = start; i < start + stride; i++) {
        const support = supportFor[i];
        if (supportCounts[support]++ === 0) labelBlocked[labelForSupport[support]]--;
      }
    }
  }

  function scaledMass(candidate, max) {
    return (peak[candidate] / max) * (sum ? sum[candidate] : 1);
  }

  function updateEntropy(vertex) {
    const start = starts[vertex];
    const end = starts[vertex + 1];
    let max = 0;
    for (let i = start; i < end; i++) if (live[i]) max = Math.max(max, peak[i]);

    let largest = -1;
    let largestMass = 0;
    for (let i = start; i < end; i++) {
      if (!live[i]) continue;
      const mass = scaledMass(i, max);
      if (mass > largestMass) {
        largest = i;
        largestMass = mass;
      }
    }

    // Normalize before summing weights; log1p preserves tiny entropies.
    let rest = 0;
    let weightedLog = 0;
    for (let i = start; i < end; i++) {
      if (!live[i] || i === largest) continue;
      const scaled = scaledMass(i, max) / largestMass;
      rest += scaled;
      if (scaled > 0 && scaled < 1) weightedLog -= scaled * Math.log(scaled);
    }
    maxWeight[vertex] = max;
    scaledTotal[vertex] = largestMass * (1 + rest);
    entropy[vertex] = Math.log1p(rest) + weightedLog / (1 + rest);
  }

  function chooseSocket(vertex) {
    const draw = random();
    let target = draw * scaledTotal[vertex];
    let last = -1;
    for (let i = starts[vertex]; i < starts[vertex + 1]; i++) {
      if (!live[i]) continue;
      const scaled = scaledMass(i, maxWeight[vertex]);
      if (draw === 0 || target < scaled) return i;
      if (scaled > 0) last = i;
      target -= scaled;
    }
    return last; // A rounded target can land on the upper boundary.
  }

  for (let label = 0; label < labelBlocked.length; label++) {
    if (labelBlocked[label] > 0) queue.push(label);
  }
  if (!propagate()) return contradiction();

  let components;
  const searches = new Map();
  for (;;) {
    let vertex = -1;
    let best = Infinity;
    for (const i of undecided) {
      if (remaining[i] <= 1) continue;
      if (entropy[i] < 0) updateEntropy(i);
      if (entropy[i] < best) {
        vertex = i;
        best = entropy[i];
      }
    }
    if (vertex === -1) break;

    components ??= collectComponents(incidences);
    const component = components[vertex];
    let search = searches.get(component);
    if (!search) searches.set(component, search = { trail: [], decisions: [] });
    trail = search.trail;
    const { decisions } = search;
    const chosen = chooseSocket(vertex);
    if (counts) counts.decisions++;
    decisions.push({ chosen, mark: trail.length });
    for (let i = starts[vertex]; i < starts[vertex + 1]; i++) {
      if (i !== chosen) remove(i);
    }
    let consistent = propagate();
    while (!consistent) {
      if (counts) counts.contradictions++;
      const decision = decisions.pop();
      if (!decision) return null;
      // A failed signature cannot work under the earlier decisions. If its
      // exclusion also contradicts them, keep unwinding this component.
      if (counts) counts.backtracks++;
      undo(decision.mark);
      consistent = remove(decision.chosen) && propagate();
    }
  }

  for (let vertex = 0; vertex < vertexCount; vertex++) {
    for (let i = starts[vertex]; i < starts[vertex + 1]; i++) {
      if (live[i]) {
        result[vertex] = decorate(vertex, i);
        break;
      }
    }
  }
  return checkLinks(result, links, labels) ?? contradiction();
}
