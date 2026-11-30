export const CHUNK_SIZE = 7;
export const CHUNK_HEIGHT = 3;
export const DIRS = Object.freeze([
    { key: "N", dx: 0, dz: -1, opposite: "S" },
    { key: "E", dx: 1, dz: 0, opposite: "W" },
    { key: "S", dx: 0, dz: 1, opposite: "N" },
    { key: "W", dx: -1, dz: 0, opposite: "E" },
]);
export const DIRS_3D = Object.freeze([
    { key: "N", dx: 0, dy: 0, dz: -1, opposite: "S" },
    { key: "E", dx: 1, dy: 0, dz: 0, opposite: "W" },
    { key: "S", dx: 0, dy: 0, dz: 1, opposite: "N" },
    { key: "W", dx: -1, dy: 0, dz: 0, opposite: "E" },
    { key: "U", dx: 0, dy: 1, dz: 0, opposite: "D" },
    { key: "D", dx: 0, dy: -1, dz: 0, opposite: "U" },
]);
export const MarchingFeature = {
    Void: "void",
    Finial: "finial",
    Beam: "beam",
    Arcade: "arcade",
    Buttress: "buttress",
    Terrace: "terrace",
    Bridge: "bridge",
    Cloister: "cloister",
    Vault: "vault",
    Stair: "stair",
    Gallery: "gallery",
    Rotunda: "rotunda",
    Ridge: "ridge",
    Saddle: "saddle",
    Lattice: "lattice",
};
export function areFaceSignaturesCompatible(a, b) {
    return a === b;
}
/* Compatibility exports for the earlier room/socket API. They are not used by WFC. */
export const Socket = {
    Closed: "closed",
    Open: "open",
    Arch: "arch",
    Door: "door",
};
export const VerticalSocket = {
    Solid: "solid",
    Air: "air",
    StairN: "stair-n",
    StairE: "stair-e",
    StairS: "stair-s",
    StairW: "stair-w",
};
export function createSocketMap(north, east, south, west) {
    const sockets = [north, east, south, west];
    Object.defineProperties(sockets, {
        N: { value: north, enumerable: false },
        E: { value: east, enumerable: false },
        S: { value: south, enumerable: false },
        W: { value: west, enumerable: false },
    });
    return Object.freeze(sockets);
}
export function createVerticalSocketMap(up, down) {
    const sockets = [up, down];
    Object.defineProperties(sockets, {
        U: { value: up, enumerable: false },
        D: { value: down, enumerable: false },
    });
    return Object.freeze(sockets);
}
export function areSocketsCompatible(a, b) {
    return a === b;
}
export function areVerticalSocketsCompatible(a, b) {
    return a === b;
}
export function isStairSocket(socket) {
    return socket.startsWith("stair-");
}
export function stairDirection(socket) {
    const directions = {
        [VerticalSocket.StairN]: "N",
        [VerticalSocket.StairE]: "E",
        [VerticalSocket.StairS]: "S",
        [VerticalSocket.StairW]: "W",
    };
    return directions[socket];
}
