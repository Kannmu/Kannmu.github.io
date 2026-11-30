import { CUBE_EDGES, canonicalMarchingCase, faceMap, featureForMask, recipeForFeature, } from "./marchingCubes.js";
import { DIRS_3D, MarchingFeature, } from "./types.js";
const FEATURE_WEIGHTS = Object.freeze({
    [MarchingFeature.Void]: 1,
    [MarchingFeature.Finial]: 0.9,
    [MarchingFeature.Beam]: 1.15,
    [MarchingFeature.Arcade]: 1,
    [MarchingFeature.Buttress]: 1.15,
    [MarchingFeature.Terrace]: 1.3,
    [MarchingFeature.Bridge]: 1.45,
    [MarchingFeature.Cloister]: 0.95,
    [MarchingFeature.Vault]: 1,
    [MarchingFeature.Stair]: 24,
    [MarchingFeature.Gallery]: 1,
    [MarchingFeature.Rotunda]: 0.9,
    [MarchingFeature.Ridge]: 1.8,
    [MarchingFeature.Saddle]: 1.1,
    [MarchingFeature.Lattice]: 1,
});
const LOWER_CORNERS = 0x0f;
const UPPER_CORNERS = 0xf0;
const WEST_CORNERS = 0x99;
const EAST_CORNERS = 0x66;
const NORTH_CORNERS = 0x33;
const SOUTH_CORNERS = 0xcc;
function occupiedComponents(mask) {
    const occupied = mask & 0xff;
    let unseen = occupied;
    const components = [];
    while (unseen !== 0) {
        let component = unseen & -unseen;
        let previous = -1;
        while (component !== previous) {
            previous = component;
            for (const [a, b] of CUBE_EDGES) {
                const aBit = 1 << a;
                const bBit = 1 << b;
                if ((occupied & aBit) === 0 || (occupied & bBit) === 0)
                    continue;
                if ((component & aBit) !== 0)
                    component |= bBit;
                if ((component & bBit) !== 0)
                    component |= aBit;
            }
        }
        components.push(component);
        unseen &= ~component;
    }
    return components;
}
function spansOppositeHorizontalFaces(component) {
    const westEast = (component & WEST_CORNERS) !== 0 &&
        (component & EAST_CORNERS) !== 0;
    const northSouth = (component & NORTH_CORNERS) !== 0 &&
        (component & SOUTH_CORNERS) !== 0;
    return westEast || northSouth;
}
/**
 * Every occupied component that reaches the top face must either reach the
 * bottom or span opposite horizontal faces through cube edges. Exact face
 * matching then propagates the load path vertically or into adjacent Modules.
 */
export function isStructurallySupportedMask(mask) {
    return occupiedComponents(mask).every((component) => (component & UPPER_CORNERS) === 0 ||
        (component & LOWER_CORNERS) !== 0 ||
        spansOppositeHorizontalFaces(component));
}
/** Architectural validity is entirely expressed by the local load graph. */
export function isArchitecturalMask(mask) {
    return isStructurallySupportedMask(mask);
}
function bitCount(mask) {
    let value = mask & 0xff;
    let count = 0;
    while (value !== 0) {
        value &= value - 1;
        count += 1;
    }
    return count;
}
function crossingCount(mask) {
    return CUBE_EDGES.reduce((count, [a, b]) => count + Number(((mask >>> a) & 1) !== ((mask >>> b) & 1)), 0);
}
function moduleWeight(mask, feature) {
    const occupied = bitCount(mask);
    const lower = bitCount(mask & 0x0f);
    const upper = bitCount((mask >>> 4) & 0x0f);
    const complexity = crossingCount(mask);
    const lowerMask = mask & 0x0f;
    const upperMask = (mask >>> 4) & 0x0f;
    const verticalLinks = bitCount(lowerMask & upperMask);
    const horizontalSpan = occupiedComponents(mask).some((component) => (component & UPPER_CORNERS) !== 0 &&
        (component & LOWER_CORNERS) === 0 &&
        spansOppositeHorizontalFaces(component));
    // Smooth, vertically continuous masses remain the prior without suppressing
    // the partial MC modules that form arches, stairs, bridges and roof ridges.
    const coherence = Math.exp(-complexity * 0.4);
    const vertical = lowerMask === upperMask ? 1.8 : 1;
    const verticalContinuity = 1 + verticalLinks * 0.12;
    const flatRoof = lowerMask === 0x0f && upperMask === 0 ? 2.2 : 1;
    const flatCeiling = lowerMask === 0 && upperMask === 0x0f ? 8 : 1;
    const uniform = mask === 0 ? 2.2 : mask === 0xff ? 2.6 : 1;
    const span = horizontalSpan ? 6 : 1;
    const grounded = Math.exp((lower - upper) * 0.08);
    const density = occupied === 0 || occupied === 8
        ? 1
        : Math.exp(-Math.abs(occupied - 4) * 0.06);
    return FEATURE_WEIGHTS[feature] * coherence * vertical * flatRoof * flatCeiling *
        verticalContinuity * uniform * span * grounded * density;
}
export function createModuleCatalog() {
    return Object.freeze(Array.from({ length: 256 }, (_, cornerMask) => {
        const { caseId, inverted } = canonicalMarchingCase(cornerMask);
        const feature = featureForMask(cornerMask);
        return Object.freeze({
            id: `mc-${cornerMask.toString(16).padStart(2, "0")}`,
            index: cornerMask,
            cornerMask,
            caseId,
            inverted,
            feature,
            faces: faceMap(cornerMask),
            recipe: recipeForFeature(feature),
            weight: moduleWeight(cornerMask, feature),
        });
    }));
}
export const MODULE_CATALOG = createModuleCatalog();
/** Complete declarative Module domain satisfying the local load-path contract. */
export const STRUCTURAL_MODULES = Object.freeze(MODULE_CATALOG
    .filter((module) => isArchitecturalMask(module.cornerMask))
    .map((module) => module.index));
/** Every non-empty structural Module reaches its bottom face; empty is valid. */
export const FOUNDATION_MODULES = STRUCTURAL_MODULES;
function createFaceBuckets() {
    const result = {};
    for (const { key } of DIRS_3D) {
        const buckets = Array.from({ length: 16 }, () => []);
        for (const module of MODULE_CATALOG) {
            buckets[module.faces[key]]?.push(module.index);
        }
        result[key] = Object.freeze(buckets.map((bucket) => Object.freeze(bucket)));
    }
    return Object.freeze(result);
}
export const MODULES_BY_FACE = createFaceBuckets();
export function modulesWithFace(direction, signature) {
    return MODULES_BY_FACE[direction][signature] ?? Object.freeze([]);
}
