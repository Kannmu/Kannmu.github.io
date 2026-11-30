import { getChunkBoundaries } from "./boundary.js";
import { FOUNDATION_MODULES, MODULE_CATALOG, MODULES_BY_FACE, STRUCTURAL_MODULES, } from "./catalog.js";
import { DeterministicRandom } from "./random.js";
import { CHUNK_HEIGHT, CHUNK_SIZE, DIRS_3D, } from "./types.js";
const WORD_COUNT = 8;
const DEFAULT_MAX_BACKTRACKS = 128;
function directionIndex(direction) {
    const index = DIRS_3D.findIndex(({ key }) => key === direction);
    if (index < 0)
        throw new Error(`Unknown direction ${direction}`);
    return index;
}
function bitsetFromModules(modules) {
    const result = new Uint32Array(WORD_COUNT);
    for (const moduleIndex of modules) {
        result[moduleIndex >>> 5] |= 1 << (moduleIndex & 31);
    }
    return result;
}
const FACE_DOMAINS = Object.freeze(DIRS_3D.map(({ key }) => Object.freeze(MODULES_BY_FACE[key].map((modules) => bitsetFromModules(modules)))));
const STRUCTURAL_DOMAIN = bitsetFromModules(STRUCTURAL_MODULES);
const FOUNDATION_DOMAIN = bitsetFromModules(FOUNDATION_MODULES);
function fullDomain() {
    return STRUCTURAL_DOMAIN.slice();
}
function singletonDomain(moduleIndex) {
    const result = new Uint32Array(WORD_COUNT);
    result[moduleIndex >>> 5] = 1 << (moduleIndex & 31);
    return result;
}
function cloneDomains(domains) {
    return domains.map((domain) => domain.slice());
}
function popcount32(value) {
    let remaining = value >>> 0;
    remaining -= (remaining >>> 1) & 0x5555_5555;
    remaining = (remaining & 0x3333_3333) + ((remaining >>> 2) & 0x3333_3333);
    return (((remaining + (remaining >>> 4)) & 0x0f0f_0f0f) * 0x0101_0101) >>> 24;
}
function domainSize(domain) {
    let count = 0;
    for (const word of domain)
        count += popcount32(word);
    return count;
}
function domainEmpty(domain) {
    for (const word of domain)
        if (word !== 0)
            return false;
    return true;
}
function forEachModule(domain, visit) {
    for (let wordIndex = 0; wordIndex < WORD_COUNT; wordIndex += 1) {
        let word = domain[wordIndex] ?? 0;
        while (word !== 0) {
            const bit = 31 - Math.clz32(word & -word);
            visit((wordIndex << 5) + bit);
            word = (word & (word - 1)) >>> 0;
        }
    }
}
function firstModule(domain) {
    let result;
    forEachModule(domain, (moduleIndex) => {
        if (result === undefined)
            result = moduleIndex;
    });
    return result;
}
function intersect(target, allowed) {
    let changed = false;
    for (let word = 0; word < WORD_COUNT; word += 1) {
        const next = ((target[word] ?? 0) & (allowed[word] ?? 0)) >>> 0;
        if (next !== target[word]) {
            target[word] = next;
            changed = true;
        }
    }
    return changed;
}
function removeModule(domain, moduleIndex) {
    const word = moduleIndex >>> 5;
    domain[word] = ((domain[word] ?? 0) & ~(1 << (moduleIndex & 31))) >>> 0;
}
function indexOf(x, y, z, size) {
    return (y * size + z) * size + x;
}
function coordinatesOf(index, size) {
    const layerArea = size * size;
    const y = Math.floor(index / layerArea);
    const local = index - y * layerArea;
    return { x: local % size, y, z: Math.floor(local / size) };
}
function neighborIndex(cellIndex, direction, size, height) {
    const { x, y, z } = coordinatesOf(cellIndex, size);
    const nx = x + direction.dx;
    const ny = y + direction.dy;
    const nz = z + direction.dz;
    if (nx < 0 || nx >= size || ny < 0 || ny >= height || nz < 0 || nz >= size) {
        return undefined;
    }
    return indexOf(nx, ny, nz, size);
}
function createConstraints(boundaries, size, height) {
    const constraints = Array.from({ length: size * size * height }, () => ({}));
    const constrained = new Set();
    const set = (cell, direction, value) => {
        constraints[cell][direction] = value;
        constrained.add(cell);
    };
    for (let y = 0; y < height; y += 1) {
        for (let z = 0; z < size; z += 1) {
            for (let x = 0; x < size; x += 1) {
                const cell = indexOf(x, y, z, size);
                if (y === height - 1)
                    set(cell, "U", 0);
                if (z === 0)
                    set(cell, "N", boundaries.N[y * size + x]);
                if (x === size - 1)
                    set(cell, "E", boundaries.E[y * size + z]);
                if (z === size - 1)
                    set(cell, "S", boundaries.S[y * size + x]);
                if (x === 0)
                    set(cell, "W", boundaries.W[y * size + z]);
            }
        }
    }
    return { constraints, constrainedCells: constrained.size };
}
function createInitialDomains(constraints, size, height) {
    return constraints.map((constraint, cellIndex) => {
        const domain = fullDomain();
        if (height > 1 && coordinatesOf(cellIndex, size).y === 0) {
            intersect(domain, FOUNDATION_DOMAIN);
        }
        for (const { key } of DIRS_3D) {
            const signature = constraint[key];
            if (signature === undefined)
                continue;
            intersect(domain, FACE_DOMAINS[directionIndex(key)][signature]);
        }
        if (domainEmpty(domain)) {
            throw new Error(`Boundary constraints have no Module at cell ${cellIndex}`);
        }
        return domain;
    });
}
function supportedSignatureMask(domain, direction) {
    let signatures = 0;
    forEachModule(domain, (moduleIndex) => {
        signatures |= 1 << MODULE_CATALOG[moduleIndex].faces[direction];
    });
    return signatures;
}
function compatibleTargetDomain(source, sourceDirection, targetDirection) {
    const signatures = supportedSignatureMask(source, sourceDirection);
    const result = new Uint32Array(WORD_COUNT);
    const targetFaceDomains = FACE_DOMAINS[directionIndex(targetDirection)];
    for (let signature = 0; signature < 16; signature += 1) {
        if ((signatures & (1 << signature)) === 0)
            continue;
        const faceDomain = targetFaceDomains[signature];
        for (let word = 0; word < WORD_COUNT; word += 1) {
            result[word] = ((result[word] ?? 0) | (faceDomain[word] ?? 0)) >>> 0;
        }
    }
    return result;
}
function propagate(domains, size, height, initialQueue, stats) {
    const queue = [...initialQueue];
    const queued = new Uint8Array(domains.length);
    for (const cell of queue)
        queued[cell] = 1;
    let cursor = 0;
    while (cursor < queue.length) {
        const sourceIndex = queue[cursor++];
        if (sourceIndex === undefined)
            continue;
        queued[sourceIndex] = 0;
        const source = domains[sourceIndex];
        if (domainEmpty(source))
            return false;
        for (const direction of DIRS_3D) {
            const targetIndex = neighborIndex(sourceIndex, direction, size, height);
            if (targetIndex === undefined)
                continue;
            stats.propagationSteps += 1;
            const target = domains[targetIndex];
            const allowed = compatibleTargetDomain(source, direction.key, direction.opposite);
            stats.compatibilityChecks += domainSize(source);
            if (!intersect(target, allowed))
                continue;
            stats.propagationCount += 1;
            if (domainEmpty(target))
                return false;
            if (queued[targetIndex] === 0) {
                queued[targetIndex] = 1;
                queue.push(targetIndex);
            }
        }
    }
    return true;
}
function entropy(domain) {
    let totalWeight = 0;
    let weightedLog = 0;
    forEachModule(domain, (moduleIndex) => {
        const weight = MODULE_CATALOG[moduleIndex].weight;
        totalWeight += weight;
        weightedLog += weight * Math.log(weight);
    });
    return totalWeight > 0 ? Math.log(totalWeight) - weightedLog / totalWeight : 0;
}
function chooseMinimumEntropyCell(domains, random) {
    let selected;
    let minimum = Number.POSITIVE_INFINITY;
    for (let cell = 0; cell < domains.length; cell += 1) {
        const domain = domains[cell];
        if (domainSize(domain) <= 1)
            continue;
        const value = entropy(domain) + random.next() * 1e-7;
        if (value < minimum) {
            minimum = value;
            selected = cell;
        }
    }
    return selected;
}
function chooseWeightedModule(domain, random) {
    let total = 0;
    forEachModule(domain, (moduleIndex) => { total += MODULE_CATALOG[moduleIndex].weight; });
    let threshold = random.next() * total;
    let selected = firstModule(domain) ?? 0;
    forEachModule(domain, (moduleIndex) => {
        if (threshold >= 0) {
            selected = moduleIndex;
            threshold -= MODULE_CATALOG[moduleIndex].weight;
        }
    });
    return selected;
}
function solve(initialDomains, size, height, random, maxBacktracks, stats) {
    let domains = cloneDomains(initialDomains);
    const allCells = Array.from({ length: domains.length }, (_, index) => index);
    if (!propagate(domains, size, height, allCells, stats)) {
        throw new Error("Coherent boundary field contradicted the complete MC dictionary");
    }
    const history = [];
    for (;;) {
        const cell = chooseMinimumEntropyCell(domains, random);
        if (cell === undefined)
            break;
        const before = domains[cell];
        const chosen = chooseWeightedModule(before, random);
        const remaining = before.slice();
        removeModule(remaining, chosen);
        history.push({ snapshot: cloneDomains(domains), cell, remaining });
        domains[cell] = singletonDomain(chosen);
        stats.collapseCount += 1;
        if (propagate(domains, size, height, [cell], stats))
            continue;
        stats.contradictions += 1;
        let recovered = false;
        while (history.length > 0 && stats.backtracks < maxBacktracks) {
            const decision = history.pop();
            if (domainEmpty(decision.remaining))
                continue;
            domains = cloneDomains(decision.snapshot);
            const alternative = chooseWeightedModule(decision.remaining, random);
            removeModule(decision.remaining, alternative);
            if (!domainEmpty(decision.remaining))
                history.push(decision);
            domains[decision.cell] = singletonDomain(alternative);
            stats.backtracks += 1;
            if (propagate(domains, size, height, [decision.cell], stats)) {
                recovered = true;
                break;
            }
            stats.contradictions += 1;
        }
        if (!recovered) {
            throw new Error(`WFC exhausted ${maxBacktracks} backtracks`);
        }
    }
    return domains.map((domain, cell) => {
        const moduleIndex = firstModule(domain);
        if (moduleIndex === undefined || domainSize(domain) !== 1) {
            throw new Error(`WFC left cell ${cell} uncollapsed`);
        }
        return MODULE_CATALOG[moduleIndex];
    });
}
export function generateChunk(seed, cx, cz, options = {}) {
    const size = options.size ?? CHUNK_SIZE;
    const height = options.height ?? CHUNK_HEIGHT;
    const maxBacktracks = options.maxBacktracks ?? DEFAULT_MAX_BACKTRACKS;
    if (!Number.isInteger(size) || size < 1 || size > 32) {
        throw new RangeError("Chunk size must be an integer between 1 and 32");
    }
    if (!Number.isInteger(height) || height < 1 || height > 8) {
        throw new RangeError("Chunk height must be an integer between 1 and 8");
    }
    if (!Number.isSafeInteger(cx) || !Number.isSafeInteger(cz)) {
        throw new RangeError("Chunk coordinates must be safe integers");
    }
    if (!Number.isInteger(maxBacktracks) || maxBacktracks < 0 || maxBacktracks > 4096) {
        throw new RangeError("maxBacktracks must be an integer between 0 and 4096");
    }
    const boundaries = getChunkBoundaries(seed, cx, cz, size, height);
    const { constraints, constrainedCells } = createConstraints(boundaries, size, height);
    const initialDomains = createInitialDomains(constraints, size, height);
    const mutableStats = {
        collapseCount: 0,
        propagationCount: 0,
        propagationSteps: 0,
        compatibilityChecks: 0,
        contradictions: 0,
        backtracks: 0,
    };
    const modules = solve(initialDomains, size, height, new DeterministicRandom(`${seed}|dictionary-mc-wfc-v1|${cx}|${cz}|${size}|${height}`), maxBacktracks, mutableStats);
    const cells = modules.map((module, index) => {
        const { x, y, z } = coordinatesOf(index, size);
        return Object.freeze({
            index,
            x,
            y,
            z,
            module,
            skeleton: false,
        });
    });
    return Object.freeze({
        seed,
        cx,
        cz,
        size,
        height,
        cells: Object.freeze(cells),
        boundaries,
        requiredPorts: Object.freeze([]),
        skeletonEdges: Object.freeze([]),
        stats: Object.freeze({
            ...mutableStats,
            restarts: 0,
            fallback: false,
            catalogSize: MODULE_CATALOG.length,
            constrainedCells,
            skeletonCells: 0,
        }),
    });
}
