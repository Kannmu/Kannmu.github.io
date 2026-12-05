import {KIT_MODULES,KIT_WATER,describe,transformSignature,transformDir,transformPorts} from './kit-catalog.js';
import {tileId,tileTurn,tileMirror,tileMicro} from './world-native-grid.js';
const kinds={loggia:'gallery',enfilade:'gallery',waterhall:'canal',passage:'street',hall:'street',arcade:'gallery',mass:'solid',corbel:'solid',vault:'gallery',lightwell:'court',water:'canal',skylight:'court',lantern:'gallery'};
const library=[];
// Geometry, maps and collision inspection never import the constraint tables.
export function decodeTile(word,x,y,z){
  const id=tileId(word),turn=tileTurn(word),mirror=tileMirror(word),key=id*8+turn+mirror*4;
  if(!Number.isInteger(word)||word<0||word>65535||!KIT_MODULES[id]||word!==0&&id===0)throw RangeError(`Unknown dual tile ${word}`);
  let s=library[key];if(!s){const a=KIT_MODULES[id];s=describe(transformSignature(a.signature,turn,mirror),a.role,transformDir(0,turn,mirror));s.anchorMask=transformPorts(a.anchorMask,turn,mirror);library[key]=s;}
  return {...s,x,y,z,id,turn,mirror,variant:tileMicro(word),waterLevel:s.wetMask?KIT_WATER:null,kind:kinds[s.role]??s.role};
}
