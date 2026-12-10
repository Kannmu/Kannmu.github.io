import { SIZE, cellIndex } from './world-native-grid.js';
import { primitiveHit } from './spatial-native.js';
import { decodeTile } from './world-native-codec.js';

// The map and soundscape share the worker's packed array with physics and GPU
// upload. Decode just a requested cell or a single visible floor for the map.
export function cellAtLevel(chunk, x, level, z) {
  const y = level - chunk.cy * SIZE;
  if (x < 0 || x >= SIZE || z < 0 || z >= SIZE || y < 0 || y >= SIZE) return;
  return decodeTile(chunk.tiles[cellIndex(x, y, z)], x, y, z);
}

export function mapLayer(chunk, level) {
  const y = level - chunk.cy * SIZE;
  if (y < 0 || y >= SIZE || (chunk.skyline && !chunk.detail)) return;
  let layers = plans.get(chunk.tiles);
  if (!layers) plans.set(chunk.tiles, layers = []);
  if (y in layers) return layers[y];
  let slots;
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const word = chunk.tiles[cellIndex(x, y, z)];
    if(word && chunk.heads){
      const i=4*cellIndex(x,y,z),start=chunk.heads[i],end=start+chunk.heads[i+1],p=chunk.rows;
      let floorMask=0,wetMask=0;
      for(let q=0;q<4;q++){
        let best=Infinity,wet=false;
        for(let op=start;op<end;op++){
          const a=op*8,t=primitiveHit(op,[1+2*(q&1)-p[a],3.999-p[a+1],1+2*(q>>1)-p[a+2]],[0,-1,0],4,p);
          if(t<best){best=t;wet=p[a+3]===7;}
        }
        if(Number.isFinite(best)){floorMask|=1<<q;if(wet)wetMask|=1<<q;}
      }
      (slots??=[]).push({x,z,floorMask,wetMask,kind:'court',faces:[]});continue;
    }
    if (word) (slots ??= []).push(decodeTile(word, x, y, z));
  }
  return layers[y] = slots;
}

const plans = new WeakMap();
