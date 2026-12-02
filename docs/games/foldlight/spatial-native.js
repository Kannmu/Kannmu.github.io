import * as grid from './world-native-grid.js';
import { decodeTile } from './world-native-codec.js';
import { kitNavigation } from './kit-navigation.js';
import { createSpatial } from './spatial.js';
export { EYE } from './spatial.js';
const native=createSpatial(grid);
export const NativeExplorer=native.Explorer;

// Only the little-endian tile words cross the worker boundary. Collision and
// map cells are derived from exactly the id/rotation consumed by the renderer.
export function prepareNativeChunk(data) {
  const {tiles,detail,cx,cy=0,cz,skyline}=data;
  if (!(tiles instanceof Uint16Array) || tiles.length!==grid.SIZE**3) throw new RangeError('Expected 512 native tile words');
  if(skyline && !detail) return {...data,cx,cz,cy,map:new Map()};
  const cells=[],floors=[],boxes=[];
  for(let i=0;i<tiles.length;i++) {
    if(!tiles[i]) continue;
    const x=i%8,z=Math.floor(i/8)%8,y=Math.floor(i/64),cell=decodeTile(tiles[i],x,y,z);
    cells.push(cell);
    if(!detail) continue;
    const f=kitNavigation(cell.id,cell.turn),ox=x*4,oy=y*4,oz=z*4;
    for(let n=0;n<f.floors.length;n+=7) {
      const a=f.floors;
      floors.push(ox+a[n],oz+a[n+1],ox+a[n+2],oz+a[n+3],oy+a[n+4],oy+a[n+5],a[n+6]);
    }
    for(let n=0;n<f.boxes.length;n+=6) {
      const a=f.boxes;
      boxes.push(ox+a[n],oy+a[n+1],oz+a[n+2],ox+a[n+3],oy+a[n+4],oz+a[n+5]);
    }
  }
  const geometry={floors:new Float32Array(floors),boxes:new Float32Array(boxes)};
  const steps=native.prepareChunkSteps({...data,cx,cz,cy,cells,geometry});
  for(let r=steps.next();;r=steps.next()) if(r.done) return {...data,...r.value};
}
export class NativeLand extends native.Land {
  install(chunk) {
    const needsDecode=chunk.tiles && (!chunk.map || (chunk.detail && !chunk.floorBins));
    return super.install(needsDecode ? prepareNativeChunk(chunk) : chunk);
  }
  put(chunk) { return chunk.tiles ? this.install(chunk) : super.put(chunk); }
}
