import { KIT_MODULES } from './kit-catalog.js';
import { tileId,tileTurn,tileMicro,rotateMask } from './world-native-grid.js';
const kinds={ hall:'street',arcade:'gallery',mass:'solid',support:'solid',water:'canal',air:'air' };
export function decodeTile(code,x,y,z) {
  if (!code) return;
  const id=tileId(code), turn=tileTurn(code), a=KIT_MODULES[id];
  if (!a || a.role==='air') throw new RangeError(`Unknown Foldlight tile ${code}`);
  return {x,y,z,id,turn,variant:tileMicro(code),style:a.style,role:a.role,kind:kinds[a.role]??a.role,
    ports:rotateMask(a.ports,turn),water:rotateMask(a.water,turn),dir:turn,
    up:a.up,down:a.down,support:a.support};
}
