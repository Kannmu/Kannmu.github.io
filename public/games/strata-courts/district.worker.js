import {district} from './district.js';
self.onmessage=({data:{seed,i,j}})=>{
  const region=district(seed,i,j);
  self.postMessage(region,[region.charts.buffer,region.tree.buffer,region.owner.buffer,region.grid.buffer]);
};
