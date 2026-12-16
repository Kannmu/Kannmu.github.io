import { graphLighting } from './topology.mjs';

export const RADIANCE_SIZE = 32;
export function bakeRadiancePage(graph) {
  const values = graphLighting(graph);
  const data = new Float32Array(RADIANCE_SIZE * RADIANCE_SIZE * 4);
  for (let z = 0; z < RADIANCE_SIZE; z++) {
    for (let x = 0; x < RADIANCE_SIZE; x++) {
      const node = graph.nodes[(x * 7 + z * 13) % graph.nodes.length];
      const value = values.get(node.id) ?? 0.18;
      const i = 4 * (x + RADIANCE_SIZE * z);
      data[i] = value;
      data[i + 1] = value * (0.98 + 0.02 * Math.sin(x));
      data[i + 2] = value * (0.96 + 0.04 * Math.cos(z));
      data[i + 3] = node.water ? 1 : 0;
    }
  }
  return data;
}
