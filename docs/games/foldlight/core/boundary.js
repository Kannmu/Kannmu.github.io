import { hashString } from "./random.js";
import { CHUNK_HEIGHT, DIRS, } from "./types.js";
function validateCoordinate(coordinate) {
    if (!Number.isSafeInteger(coordinate.cx) || !Number.isSafeInteger(coordinate.cz)) {
        throw new RangeError("Chunk coordinates must be safe integers");
    }
}
/**
 * A shared global lattice supplies only chunk boundary conditions. Interior
 * vertices remain unknown until WFC collapses their surrounding modules.
 */
export function boundaryVertexState(worldSeed, x, y, z, height) {
    if (y >= height)
        return false;
    if (y < 0)
        return true;
    // A single deterministic height is sampled for the whole vertical column.
    // This preserves independent chunk generation while preventing boundary
    // conditions from ever injecting an unsupported floating corner.
    const broad = hashString(`${worldSeed}|mass-broad|${Math.floor(x / 4)}|${Math.floor(z / 4)}`) / 0x1_0000_0000;
    const local = hashString(`${worldSeed}|mass-local|${x}|${z}`) /
        0x1_0000_0000;
    const field = broad * 0.72 + local * 0.28;
    const columnHeight = field < 0.43
        ? 0
        : Math.min(height, 2 + Math.floor((field - 0.43) * (height + 1.8)));
    return y < columnHeight;
}
function signature(a, b, c, d) {
    return Number(a) | (Number(b) << 1) | (Number(c) << 2) | (Number(d) << 3);
}
export function getSharedBoundary(worldSeed, a, b, size, height = CHUNK_HEIGHT) {
    if (!Number.isInteger(size) || size < 1 || size > 32) {
        throw new RangeError("Chunk size must be an integer between 1 and 32");
    }
    if (!Number.isInteger(height) || height < 1 || height > 8) {
        throw new RangeError("Chunk height must be an integer between 1 and 8");
    }
    validateCoordinate(a);
    validateCoordinate(b);
    const dx = b.cx - a.cx;
    const dz = b.cz - a.cz;
    if (Math.abs(dx) + Math.abs(dz) !== 1) {
        throw new RangeError("Shared boundaries require adjacent chunks");
    }
    const xBoundary = dx === 0 ? undefined : Math.max(a.cx, b.cx) * size;
    const zBoundary = dz === 0 ? undefined : Math.max(a.cz, b.cz) * size;
    const startX = Math.min(a.cx, b.cx) * size;
    const startZ = Math.min(a.cz, b.cz) * size;
    const result = [];
    for (let y = 0; y < height; y += 1) {
        for (let offset = 0; offset < size; offset += 1) {
            if (xBoundary !== undefined) {
                const z = startZ + offset;
                result.push(signature(boundaryVertexState(worldSeed, xBoundary, y, z, height), boundaryVertexState(worldSeed, xBoundary, y, z + 1, height), boundaryVertexState(worldSeed, xBoundary, y + 1, z + 1, height), boundaryVertexState(worldSeed, xBoundary, y + 1, z, height)));
            }
            else if (zBoundary !== undefined) {
                const x = startX + offset;
                result.push(signature(boundaryVertexState(worldSeed, x, y, zBoundary, height), boundaryVertexState(worldSeed, x + 1, y, zBoundary, height), boundaryVertexState(worldSeed, x + 1, y + 1, zBoundary, height), boundaryVertexState(worldSeed, x, y + 1, zBoundary, height)));
            }
        }
    }
    return Object.freeze(result);
}
export function getChunkBoundaries(worldSeed, cx, cz, size, height = CHUNK_HEIGHT) {
    const current = { cx, cz };
    validateCoordinate(current);
    const result = {};
    for (const direction of DIRS) {
        result[direction.key] = getSharedBoundary(worldSeed, current, { cx: cx + direction.dx, cz: cz + direction.dz }, size, height);
    }
    return Object.freeze(result);
}
