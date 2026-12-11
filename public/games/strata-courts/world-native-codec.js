import {KIT_MODULES,KIT_WATER,orient} from './kit-catalog.js';
import {tileId,tileTurn,tileMirror,tileMicro} from './world-native-grid.js';
const library=[];
export function decodeTile(word,x,y,z){
  const id=tileId(word),turn=tileTurn(word),mirror=tileMirror(word),key=id*8+turn+mirror*4;
  if(!Number.isInteger(word)||word<0||word>65535||!KIT_MODULES[id]||word!==0&&id===0)throw RangeError(`Unknown tile ${word}`);
  let s=library[key];if(!s){const a=orient(KIT_MODULES[id],turn,mirror),r=a.role;
    const kind=a.flight?(a.flight<=2?'stair':a.flight===4?'landing':'headroom'):r==='solid'?'solid':a.wetMask?'canal':r==='court_floor'?'court':r==='bridge_straight'?'bridge':r==='terrace'?r:r==='room'?'room':'gallery';
    s=library[key]={...a,kind};}
  return {...s,x,y,z,id,turn,mirror,variant:tileMicro(word),waterLevel:s.wetMask?KIT_WATER:null};
}
