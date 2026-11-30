import { generateChunk } from './core/solver.js';
import { applyEdits, makeSurface } from './land.js';

export function generate({ seed,cx,cz,edits }) {
  const chunk=generateChunk(seed,cx,cz);
  const base=Uint8Array.from(chunk.cells,c=>c.module.cornerMask);
  const masks=applyEdits(base,cx,cz,edits);
  return { cx,cz,base,masks,...makeSurface(masks) };
}
