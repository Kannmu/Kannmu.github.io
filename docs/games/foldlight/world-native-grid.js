// Native Foldlight units. The original grid remains the ABI of Infinite Castle.
export const SIZE = 8, TILE = 4, LEVEL = 4, WIDTH = 32;
export const BAND_LEVELS = SIZE, BAND_HEIGHT = WIDTH, BAND_BOTTOM = 0, LOWEST_LEVEL = 0;
export const VISTA_FAR = { desktop: 340, coarse: 270 };
export const DIRECTIONS = [[0,-1],[1,0],[0,1],[-1,0]];
export const FACE = [[0,0,-1],[1,0,0],[0,0,1],[-1,0,0],[0,1,0],[0,-1,0]];
export const OPPOSITE = [2,3,0,1,5,4];
export const bandBase = cy => cy * BAND_HEIGHT;
export const bandAt = y => Math.floor(y / BAND_HEIGHT);
export const coord = (cx, cz, cy = 0) => cy ? `${cx},${cz},${cy}` : `${cx},${cz}`;
export const cellIndex = (x,y,z) => x + SIZE * (z + SIZE * y);
export const rotateMask = (bits, turn) => ((bits << turn) | (bits >>> (4-turn))) & 15;
export const packTile = (id, turn, micro) => (id+1) | (turn<<8) | (micro<<10);
export const tileId = word => (word & 255)-1;
export const tileTurn = word => (word >>> 8) & 3;
export const tileMicro = word => word >>> 10;
