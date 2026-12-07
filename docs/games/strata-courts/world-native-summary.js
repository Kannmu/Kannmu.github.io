// DDA bit order follows the uploaded volume (X,Z,Y), not JS/world (X,Y,Z).
// A zero mask certifies 32 metres of empty space; an unset bit certifies 16.
import {SIZE,isOccupied} from './world-native-grid.js';
export const octantBit=(x,y,z)=>1<<((x>>2&1)+2*(z>>2&1)+4*(y>>2&1));
const cells=SIZE**3,scratch=new Uint16Array(cells),bitFor=Uint8Array.from({length:cells},(_,i)=>octantBit(i,i>>6,i>>3));
export function summarizeDistrict(tiles){
  if(!(tiles instanceof Uint16Array)||tiles.length!==cells)throw RangeError('Expected an 8 × 8 × 8 tile volume');
  let count=0,octants=0;
  for(let i=0;i<cells;i++)if(isOccupied(tiles[i])){scratch[count++]=i;octants|=bitFor[i];}
  // Transfer ownership to the packet. Later generation cannot mutate this page.
  return {indices:scratch.slice(0,count),octants};
}
