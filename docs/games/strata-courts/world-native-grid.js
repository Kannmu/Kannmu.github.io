// Lattice coordinates denote cell centres. Half-open intervals assign every
// signed world point to one bay, including the −2 m face of the origin page.
export const SIZE=8, TILE=4, LEVEL=TILE, WIDTH=SIZE*TILE, BAND_HEIGHT=WIDTH;
export const DIRECTIONS=[[0,-1],[1,0],[0,1],[-1,0]];
export const FACE=[[0,0,-1],[1,0,0],[0,0,1],[-1,0,0],[0,1,0],[0,-1,0]];
export const OPPOSITE=[2,3,0,1,5,4];
export const cellAt=p=>Math.floor(p/TILE+.5), cellBase=i=>(i-.5)*TILE;
export const FOUNDATION=-4,ROOF=5,SKY_BOUNDARY_Y=cellBase(ROOF+1);
export const bandBase=cy=>cy*WIDTH-TILE/2, bandAt=p=>Math.floor(cellAt(p)/SIZE);
export const coord=(cx,cz,cy=0)=>cy?`${cx},${cz},${cy}`:`${cx},${cz}`;
export const cellIndex=(x,y,z)=>x+SIZE*(z+SIZE*y);
export const rotateMask=(mask,r)=>((mask<<r)|(mask>>>(4-r)))&15;
// In D4, reflect X first, then rotate clockwise. Zero is the unique emitted air word.
export const TILE_ID_MASK=1023,TILE_TURN_SHIFT=10,TILE_MIRROR_SHIFT=12,TILE_MICRO_SHIFT=13;
export const packTile=(id,turn=0,micro=0,mirror=0)=>id===0?0:(id+1)|(turn<<TILE_TURN_SHIFT)|(+mirror<<TILE_MIRROR_SHIFT)|((micro&7)<<TILE_MICRO_SHIFT);
export const tileId=w=>w===0?0:(w&TILE_ID_MASK)-1, tileTurn=w=>(w>>>TILE_TURN_SHIFT)&3, tileMirror=w=>(w>>>TILE_MIRROR_SHIFT)&1, tileMicro=w=>w>>>TILE_MICRO_SHIFT;
export const isOccupied=w=>w>0 && (w&TILE_ID_MASK)>1;
