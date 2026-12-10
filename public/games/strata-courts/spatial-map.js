import { SIZE, cellIndex } from './world-native-grid.js';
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
    if (word) (slots ??= []).push(decodeTile(word, x, y, z));
  }
  return layers[y] = slots;
}

const plans = new WeakMap();
