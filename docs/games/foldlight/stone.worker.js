import { generate } from './generator.js';
self.onmessage = ({data}) => {
  try {
    const tile=generate(data);
    self.postMessage(tile,[tile.base.buffer,tile.masks.buffer,tile.position.buffer,tile.normal.buffer,tile.tint.buffer,tile.cells.buffer]);
  } catch (error) {
    self.postMessage({ cx:data.cx,cz:data.cz,error:String(error) });
  }
};
