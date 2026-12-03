import { buildClusters, NX, NY, NZ, CELL, REACH } from './cluster-grid.js';
import { BAND_HEIGHT, WIDTH } from './legacy/grid.js';

const activePages = new Map();
function sourceFor({anchor, source, pages, x, y, z}) {
  for (const page of pages) {
    if (page.lamps) activePages.set(page.key, page);
    else activePages.delete(page.key);
  }
  const values = [...source];
  const dimensions = [WIDTH, BAND_HEIGHT, WIDTH], halfGrid = [NX, NY, NZ].map(n => n * CELL / 2 + REACH + CELL);
  const camera = [x,y,z];
  for (const {at, lamps} of activePages.values()) {
    const [dx,dy,dz] = at.map((v,k) => (v-anchor[k])*dimensions[k]);
    if ([dx,dy,dz].some((v,k) => v-dimensions[k] > camera[k]+halfGrid[k] || v+dimensions[k] < camera[k]-halfGrid[k])) continue;
    for (let i=0;i<lamps.length;i+=4) values.push(lamps[i]+dx,lamps[i+1]+dy,lamps[i+2]+dz,lamps[i+3]);
  }
  return values;
}

self.onmessage = ({ data }) => {
  try {
    const result = buildClusters(data.anchor ? { ...data, source: sourceFor(data) } : data);
    const transfers = [result.ids.buffer, result.edges.buffer, result.data.buffer, result.origin.buffer];
    self.postMessage({ id: data.id, anchor: data.anchor, ...result }, transfers);
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error) });
  }
};
