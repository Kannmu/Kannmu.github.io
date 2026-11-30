import { MarchingFeature, } from "./types.js";
/** Corner order is stable across the catalog, solver, boundary field and renderer. */
export const CUBE_CORNERS = Object.freeze([
    [0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1],
    [0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1],
]);
export const FACE_CORNERS = Object.freeze({
    N: [0, 1, 5, 4],
    E: [1, 2, 6, 5],
    S: [3, 2, 6, 7],
    W: [0, 3, 7, 4],
    U: [4, 5, 6, 7],
    D: [0, 1, 2, 3],
});
export const CUBE_EDGES = Object.freeze([
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
]);
const TETRAHEDRA = Object.freeze([
    [0, 1, 2, 6], [0, 2, 3, 6], [0, 3, 7, 6],
    [0, 7, 4, 6], [0, 4, 5, 6], [0, 5, 1, 6],
]);
const CASE_FEATURES = Object.freeze({
    0: MarchingFeature.Void,
    1: MarchingFeature.Finial,
    3: MarchingFeature.Beam,
    5: MarchingFeature.Arcade,
    7: MarchingFeature.Buttress,
    15: MarchingFeature.Terrace,
    20: MarchingFeature.Bridge,
    21: MarchingFeature.Cloister,
    23: MarchingFeature.Vault,
    26: MarchingFeature.Stair,
    27: MarchingFeature.Gallery,
    29: MarchingFeature.Rotunda,
    30: MarchingFeature.Ridge,
    60: MarchingFeature.Saddle,
    90: MarchingFeature.Lattice,
});
const FEATURE_RECIPES = Object.freeze({
    [MarchingFeature.Void]: Object.freeze({ surfaceMaterial: "plaster" }),
    [MarchingFeature.Finial]: Object.freeze({ surfaceMaterial: "stone" }),
    [MarchingFeature.Beam]: Object.freeze({ surfaceMaterial: "stone" }),
    [MarchingFeature.Arcade]: Object.freeze({ surfaceMaterial: "plaster" }),
    [MarchingFeature.Buttress]: Object.freeze({ surfaceMaterial: "stone" }),
    [MarchingFeature.Terrace]: Object.freeze({ surfaceMaterial: "plaster" }),
    [MarchingFeature.Bridge]: Object.freeze({ surfaceMaterial: "stone" }),
    [MarchingFeature.Cloister]: Object.freeze({ surfaceMaterial: "plaster" }),
    [MarchingFeature.Vault]: Object.freeze({ surfaceMaterial: "plaster" }),
    [MarchingFeature.Stair]: Object.freeze({ surfaceMaterial: "stone" }),
    [MarchingFeature.Gallery]: Object.freeze({ surfaceMaterial: "plaster" }),
    [MarchingFeature.Rotunda]: Object.freeze({ surfaceMaterial: "plaster" }),
    [MarchingFeature.Ridge]: Object.freeze({ surfaceMaterial: "stone" }),
    [MarchingFeature.Saddle]: Object.freeze({ surfaceMaterial: "plaster" }),
    [MarchingFeature.Lattice]: Object.freeze({ surfaceMaterial: "stone" }),
});
function permutationParity(permutation) {
    let inversions = 0;
    for (let i = 0; i < permutation.length; i += 1) {
        for (let j = i + 1; j < permutation.length; j += 1) {
            if ((permutation[i] ?? 0) > (permutation[j] ?? 0))
                inversions += 1;
        }
    }
    return inversions % 2 === 0 ? 1 : -1;
}
function createCubeRotations() {
    const permutations = [
        [0, 1, 2], [0, 2, 1], [1, 0, 2],
        [1, 2, 0], [2, 0, 1], [2, 1, 0],
    ];
    const rotations = [];
    for (const permutation of permutations) {
        for (const sx of [-1, 1])
            for (const sy of [-1, 1])
                for (const sz of [-1, 1]) {
                    const signs = [sx, sy, sz];
                    if (permutationParity(permutation) * sx * sy * sz !== 1)
                        continue;
                    rotations.push(CUBE_CORNERS.map((corner) => {
                        const centered = corner.map((value) => value * 2 - 1);
                        const rotated = permutation.map((axis, targetAxis) => (centered[axis] ?? 0) * (signs[targetAxis] ?? 1));
                        return CUBE_CORNERS.findIndex((candidate) => candidate.every((value, axis) => value === ((rotated[axis] ?? 0) + 1) / 2));
                    }));
                }
    }
    return Object.freeze(rotations.map((rotation) => Object.freeze(rotation)));
}
export const CUBE_ROTATIONS = createCubeRotations();
export function rotateCornerMask(mask, rotation) {
    let result = 0;
    for (let source = 0; source < 8; source += 1) {
        const target = rotation[source];
        if (target !== undefined && (mask & (1 << source)) !== 0)
            result |= 1 << target;
    }
    return result;
}
export function canonicalMarchingCase(mask) {
    let caseId = 255;
    let inverted = false;
    for (const rotation of CUBE_ROTATIONS) {
        const rotated = rotateCornerMask(mask, rotation);
        if (rotated < caseId) {
            caseId = rotated;
            inverted = false;
        }
        const complement = 255 ^ rotated;
        if (complement < caseId) {
            caseId = complement;
            inverted = true;
        }
    }
    return { caseId, inverted };
}
export function featureForMask(mask) {
    const { caseId } = canonicalMarchingCase(mask);
    const feature = CASE_FEATURES[caseId];
    if (feature === undefined)
        throw new Error(`Missing Marching Cubes case ${caseId}`);
    return feature;
}
export function recipeForFeature(feature) {
    return FEATURE_RECIPES[feature];
}
export function faceSignature(mask, direction) {
    const corners = FACE_CORNERS[direction];
    let signature = 0;
    for (let bit = 0; bit < corners.length; bit += 1) {
        if ((mask & (1 << (corners[bit] ?? 0))) !== 0)
            signature |= 1 << bit;
    }
    return signature;
}
export function faceMap(mask) {
    return Object.freeze({
        N: faceSignature(mask, "N"),
        E: faceSignature(mask, "E"),
        S: faceSignature(mask, "S"),
        W: faceSignature(mask, "W"),
        U: faceSignature(mask, "U"),
        D: faceSignature(mask, "D"),
    });
}
function midpoint(a, b) {
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
}
function average(points) {
    const sum = points.reduce((result, point) => [result[0] + point[0], result[1] + point[1], result[2] + point[2]], [0, 0, 0]);
    const divisor = Math.max(1, points.length);
    return [sum[0] / divisor, sum[1] / divisor, sum[2] / divisor];
}
function subtract(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function cross(a, b) {
    return [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ];
}
function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function normalize(point) {
    const length = Math.hypot(point[0], point[1], point[2]);
    return length > 1e-9
        ? [point[0] / length, point[1] / length, point[2] / length]
        : [0, 1, 0];
}
function orderPolygon(points, normal) {
    const center = average(points);
    const reference = Math.abs(normal[1]) < 0.85
        ? normalize(cross(normal, [0, 1, 0]))
        : normalize(cross(normal, [1, 0, 0]));
    const tangent = normalize(cross(normal, reference));
    return [...points].sort((a, b) => {
        const da = subtract(a, center);
        const db = subtract(b, center);
        return Math.atan2(dot(da, tangent), dot(da, reference)) -
            Math.atan2(dot(db, tangent), dot(db, reference));
    });
}
function createMarchingSurface(mask) {
    const positions = [];
    const normals = [];
    for (const tetrahedron of TETRAHEDRA) {
        const active = tetrahedron.filter((corner) => (mask & (1 << corner)) !== 0);
        if (active.length === 0 || active.length === 4)
            continue;
        const inactive = tetrahedron.filter((corner) => (mask & (1 << corner)) === 0);
        const crossings = [];
        for (const activeCorner of active)
            for (const inactiveCorner of inactive) {
                const point = midpoint(CUBE_CORNERS[activeCorner], CUBE_CORNERS[inactiveCorner]);
                if (!crossings.some((candidate) => candidate.every((value, axis) => value === point[axis]))) {
                    crossings.push(point);
                }
            }
        const outward = normalize(subtract(average(inactive.map((corner) => CUBE_CORNERS[corner])), average(active.map((corner) => CUBE_CORNERS[corner]))));
        const polygon = orderPolygon(crossings, outward);
        for (let index = 1; index < polygon.length - 1; index += 1) {
            let triangle = [polygon[0], polygon[index], polygon[index + 1]];
            let geometricNormal = cross(subtract(triangle[1], triangle[0]), subtract(triangle[2], triangle[0]));
            if (dot(geometricNormal, outward) < 0) {
                triangle = [triangle[0], triangle[2], triangle[1]];
                geometricNormal = [-geometricNormal[0], -geometricNormal[1], -geometricNormal[2]];
            }
            const triangleNormal = normalize(geometricNormal);
            for (const point of triangle) {
                positions.push(point[0], point[1], point[2]);
                normals.push(triangleNormal[0], triangleNormal[1], triangleNormal[2]);
            }
        }
    }
    return Object.freeze({
        positions: Object.freeze(positions),
        normals: Object.freeze(normals),
        triangleCount: positions.length / 9,
    });
}
export const MARCHING_SURFACES = Object.freeze(Array.from({ length: 256 }, (_, mask) => createMarchingSurface(mask)));
export function getMarchingSurface(mask) {
    const surface = MARCHING_SURFACES[mask];
    if (surface === undefined)
        throw new RangeError("Marching Cubes mask must be 0...255");
    return surface;
}
